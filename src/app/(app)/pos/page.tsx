import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/auth/session";
import PosCheckout from "@/components/pos/pos-checkout";

const saleSchema = z.object({
  branchId: z.string().uuid(),
  terminalId: z.string().uuid().optional(),
  shiftId: z.string().uuid().optional(),
  items: z.string(),
  payments: z.string(),
  idempotencyKey: z.string().min(1).max(100),
  customerId: z.string().uuid().optional(),
  customerName: z.string().trim().max(120).optional(),
  customerPhone: z.string().trim().max(30).optional(),
});

export default async function PosPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();
  if (!publicEnv.NEXT_PUBLIC_SUPABASE_URL || !publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <section className="surface p-6">Supabase credentials are missing</section>;
  }
  const supabase = await createSupabaseServerClient();
  const { user, membership } = await requireMembership();

  const [{ data: branches }, { data: products }, { data: units }, { data: shift }, { data: prices }, { data: customers }] = await Promise.all([
    supabase.from("branches").select("id,name").eq("business_id", membership.business_id).eq("active", true).order("name"),
    supabase.from("products").select("id,name,sku").eq("business_id", membership.business_id).eq("active", true).order("name"),
    supabase.from("product_units").select("id,product_id,name,code,conversion_factor").eq("business_id", membership.business_id).eq("active", true),
    supabase.from("cashier_shifts").select("id,branch_id").eq("cashier_id", user.id).eq("status", "open").maybeSingle(),
    supabase.from("price_history").select("product_id,unit_id,selling_price,purchase_cost,effective_from").eq("business_id", membership.business_id).order("effective_from", { ascending: false }).limit(500),
    supabase.from("customers").select("id,name,phone,credit_limit").eq("business_id", membership.business_id).eq("active", true).order("name").limit(1000),
  ]);

  async function postSale(formData: FormData) {
    "use server";
    const parsed = saleSchema.safeParse({
      branchId: formData.get("branchId"),
      terminalId: formData.get("terminalId") || undefined,
      shiftId: formData.get("shiftId") || undefined,
      items: formData.get("items"),
      payments: formData.get("payments"),
      idempotencyKey: formData.get("idempotencyKey"),
      customerId: formData.get("customerId") || undefined,
      customerName: formData.get("customerName") || undefined,
      customerPhone: formData.get("customerPhone") || undefined,
    });
    if (!parsed.success) redirect("/pos?error=validation");
    const items = z.array(z.object({
      product_id: z.string().uuid(),
      unit_id: z.string().uuid(),
      quantity: z.number().positive(),
      unit_price: z.string(),
      discount: z.string(),
      tax: z.string(),
      cost_basis: z.string(),
    })).safeParse(JSON.parse(parsed.data.items));
    const payments = z.array(z.object({
      method_code: z.string(),
      amount: z.string(),
      reference: z.string().nullable(),
    })).safeParse(JSON.parse(parsed.data.payments));
    if (!items.success || !payments.success) redirect("/pos?error=validation");
    const server = await createSupabaseServerClient();
    const { data: saleId, error } = await server.rpc("post_customer_sale", {
      p_business_id: membership!.business_id,
      p_branch_id: parsed.data.branchId,
      p_terminal_id: parsed.data.terminalId ?? null,
      p_shift_id: parsed.data.shiftId ?? null,
      p_items: items.data,
      p_payments: payments.data,
      p_idempotency_key: parsed.data.idempotencyKey,
      p_customer_id: parsed.data.customerId ?? null,
      p_customer_name: parsed.data.customerName || null,
      p_customer_phone: parsed.data.customerPhone || null,
    });
    if (error || !saleId) {
      const message = error?.message ?? "";
      redirect(`/pos?error=${message.includes("Credit limit") ? "credit" : message.includes("khata") ? "khata" : "sale"}`);
    }
    redirect(`/receipt/${saleId}?new=1`);
  }

  const branchId = shift?.branch_id ?? branches?.[0]?.id ?? "";
  const productsWithPrices = (products ?? []).map((product) => ({
    ...product,
    selling_price: String(prices?.find((price) => price.product_id === product.id)?.selling_price ?? "0"),
    cost_price: String(prices?.find((price) => price.product_id === product.id)?.purchase_cost ?? "0"),
  }));
  const params = await searchParams;
  return (
    <div>
      {params.error ? (
        <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-error" role="alert">
          {{
            validation: "The sale details were invalid. Check the cart and try again.",
            credit: "This sale would take the customer over their khata credit limit. Take cash or raise their limit in Admin → Customers.",
            khata: "Choose a saved customer before selling on khata (credit).",
          }[params.error] ?? "The sale could not be saved. Check stock and your shift, then try again."}
        </p>
      ) : null}
      {branchId ? (
        <PosCheckout
          products={productsWithPrices}
          customers={(customers ?? []).map((customer) => ({ ...customer, credit_limit: String(customer.credit_limit) }))}
          units={(units ?? []).map((unit) => ({ ...unit, conversion_factor: String(unit.conversion_factor) }))}
          branchId={branchId}
          terminalId={null}
          shiftId={shift?.id ?? null}
          businessId={membership.business_id}
          postSale={postSale}
        />
      ) : <p className="surface p-5 text-muted">Create a branch before using POS.</p>}
    </div>
  );
}
