import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatPKR } from "@/lib/formatting/currency";
import SubmitButton from "@/components/ui/submit-button";

const amount = z.string().trim().regex(/^\d+(?:\.\d{1,4})?$/);

const productSchema = z.object({
  name: z.string().trim().min(2).max(160),
  sku: z.string().trim().min(1).max(80),
  brand: z.string().trim().max(120).optional(),
  unitName: z.string().trim().min(1).max(40),
  unitCode: z.string().trim().min(1).max(20),
  costPrice: amount,
  sellingPrice: amount,
  openingStock: amount,
  reorderPoint: amount,
});

const priceSchema = z.object({
  productId: z.string().uuid(),
  costPrice: amount,
  sellingPrice: amount,
});

async function requireOwnerContext() {
  const server = await createSupabaseServerClient();
  const { data: { user } } = await server.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await server
    .from("business_members")
    .select("business_id")
    .eq("user_id", user.id)
    .eq("active", true)
    .maybeSingle();
  if (!membership) redirect("/onboarding");
  return { server, userId: user.id, businessId: membership.business_id as string };
}

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await connection();
  if (!publicEnv.NEXT_PUBLIC_SUPABASE_URL || !publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <section className="surface p-6" role="alert">Supabase credentials are missing</section>;
  }
  const { server: supabase, businessId } = await requireOwnerContext();

  const [{ data: products }, { data: categories }, { data: prices }, { data: units }] = await Promise.all([
    supabase.from("products").select("id,name,sku,brand,active").eq("business_id", businessId).order("name").limit(500),
    supabase.from("categories").select("id,name").eq("business_id", businessId).eq("active", true).order("name"),
    supabase.from("price_history").select("product_id,selling_price,purchase_cost,effective_from").eq("business_id", businessId).order("effective_from", { ascending: false }).limit(2000),
    supabase.from("product_units").select("product_id,name,is_base_unit").eq("business_id", businessId).eq("active", true),
  ]);

  async function createProduct(formData: FormData) {
    "use server";
    const parsed = productSchema.safeParse({
      name: formData.get("name"),
      sku: formData.get("sku"),
      brand: formData.get("brand") || undefined,
      unitName: formData.get("unitName"),
      unitCode: formData.get("unitCode"),
      costPrice: formData.get("costPrice"),
      sellingPrice: formData.get("sellingPrice"),
      openingStock: formData.get("openingStock") || "0",
      reorderPoint: formData.get("reorderPoint") || "0",
    });
    if (!parsed.success) redirect("/admin/products?error=validation");
    const { server, userId, businessId } = await requireOwnerContext();
    const data = parsed.data;
    const categoryId = formData.get("categoryId");

    const { data: productId, error } = await server.rpc("create_product", {
      p_business_id: businessId,
      p_category_id: typeof categoryId === "string" && categoryId ? categoryId : null,
      p_name: data.name,
      p_sku: data.sku,
      p_brand: data.brand ?? null,
      p_description: null,
      p_reorder_point: data.reorderPoint,
    });
    if (error || !productId) redirect("/admin/products?error=duplicate");

    const { data: unitId, error: unitError } = await server.rpc("add_product_unit", {
      p_business_id: businessId,
      p_product_id: productId,
      p_name: data.unitName,
      p_code: data.unitCode.toUpperCase(),
      p_conversion_factor: 1,
      p_is_base_unit: true,
    });
    if (unitError || !unitId) redirect("/admin/products?error=database");

    const { error: priceError } = await server.from("price_history").insert({
      business_id: businessId,
      product_id: productId,
      unit_id: unitId,
      purchase_cost: data.costPrice,
      selling_price: data.sellingPrice,
      reason: "Initial price",
      actor_id: userId,
    });
    if (priceError) redirect("/admin/products?error=database");

    if (Number(data.openingStock) > 0) {
      const { data: branch } = await server
        .from("branches")
        .select("id")
        .eq("business_id", businessId)
        .eq("active", true)
        .order("created_at")
        .limit(1)
        .maybeSingle();
      if (branch) {
        await server.rpc("post_inventory_movement", {
          p_business_id: businessId,
          p_branch_id: branch.id,
          p_product_id: productId,
          p_unit_id: unitId,
          p_quantity_delta: data.openingStock,
          p_movement_type: "receipt",
          p_reason: "Opening stock",
        });
      }
    }
    redirect("/admin/products?saved=1");
  }

  async function updatePrice(formData: FormData) {
    "use server";
    const parsed = priceSchema.safeParse({
      productId: formData.get("productId"),
      costPrice: formData.get("costPrice"),
      sellingPrice: formData.get("sellingPrice"),
    });
    if (!parsed.success) redirect("/admin/products?error=validation");
    const { server, userId, businessId } = await requireOwnerContext();
    const { data: unit } = await server
      .from("product_units")
      .select("id")
      .eq("business_id", businessId)
      .eq("product_id", parsed.data.productId)
      .eq("is_base_unit", true)
      .maybeSingle();
    if (!unit) redirect("/admin/products?error=unit");
    const { error } = await server.from("price_history").insert({
      business_id: businessId,
      product_id: parsed.data.productId,
      unit_id: unit.id,
      purchase_cost: parsed.data.costPrice,
      selling_price: parsed.data.sellingPrice,
      reason: "Price update",
      actor_id: userId,
    });
    if (error) redirect("/admin/products?error=permission");
    redirect("/admin/products?saved=1");
  }

  const latestPrice = new Map<string, { selling_price: number; purchase_cost: number }>();
  for (const price of prices ?? []) {
    if (!latestPrice.has(price.product_id)) latestPrice.set(price.product_id, price);
  }
  const baseUnit = new Map((units ?? []).filter((u) => u.is_base_unit).map((u) => [u.product_id, u.name]));

  const params = await searchParams;
  const errors: Record<string, string> = {
    validation: "Check the fields. Prices and stock must be numbers.",
    duplicate: "That SKU is already used by another product.",
    unit: "This product has no unit yet, so a price can't be set.",
    permission: "Only owners and branch managers can change prices.",
    database: "The product could not be saved. Try again.",
  };
  const input = "mt-1 min-h-11 w-full rounded-lg border border-border px-3";

  return (
    <section className="surface min-h-72 p-5 sm:p-6">
      <h2 className="text-2xl font-bold">Products</h2>
      {params.saved ? <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-success" role="status">Saved.</p> : null}
      {params.error ? <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-error" role="alert">{errors[params.error] ?? errors.database}</p> : null}

      <div className="mt-5 grid gap-6 lg:grid-cols-[3fr_2fr]">
        <form action={createProduct} className="rounded-lg border border-border p-4">
          <h3 className="font-bold">Add product</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium sm:col-span-2">Name<input className={input} name="name" required placeholder="e.g. Basmati Rice 1kg" /></label>
            <label className="text-sm font-medium">SKU / barcode<input className={input} name="sku" required /></label>
            <label className="text-sm font-medium">Brand<input className={input} name="brand" /></label>
            <label className="text-sm font-medium">Category
              <select className={input} name="categoryId" defaultValue="">
                <option value="">Uncategorized</option>
                {categories?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm font-medium">Unit<input className={input} name="unitName" defaultValue="Piece" required /></label>
              <label className="text-sm font-medium">Code<input className={input} name="unitCode" defaultValue="PCS" required /></label>
            </div>
            <label className="text-sm font-medium">Cost price (Rs)<input className={input} name="costPrice" inputMode="decimal" required placeholder="0" /></label>
            <label className="text-sm font-medium">Selling price (Rs)<input className={input} name="sellingPrice" inputMode="decimal" required placeholder="0" /></label>
            <label className="text-sm font-medium">Opening stock<input className={input} name="openingStock" inputMode="decimal" placeholder="0" /></label>
            <label className="text-sm font-medium">Reorder at<input className={input} name="reorderPoint" inputMode="decimal" placeholder="0" /></label>
          </div>
          <SubmitButton className="button-primary mt-4" pendingText="Saving…">Add product</SubmitButton>
        </form>

        <form action={updatePrice} className="h-fit rounded-lg border border-border p-4">
          <h3 className="font-bold">Change price</h3>
          <div className="mt-3 grid gap-3">
            <label className="text-sm font-medium">Product
              <select className={input} name="productId" required defaultValue="">
                <option value="" disabled>Select product</option>
                {products?.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">Cost price (Rs)<input className={input} name="costPrice" inputMode="decimal" required /></label>
            <label className="text-sm font-medium">Selling price (Rs)<input className={input} name="sellingPrice" inputMode="decimal" required /></label>
          </div>
          <SubmitButton className="button-primary mt-4" pendingText="Saving…">Save price</SubmitButton>
        </form>
      </div>

      <h3 className="mt-6 font-bold">All products ({products?.length ?? 0})</h3>
      {products?.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-muted">
              <tr><th className="py-2 font-medium">Name</th><th className="font-medium">SKU</th><th className="font-medium">Unit</th><th className="text-right font-medium">Cost</th><th className="text-right font-medium">Price</th></tr>
            </thead>
            <tbody>
              {products.map((product) => {
                const price = latestPrice.get(product.id);
                return (
                  <tr className="border-t border-border" key={product.id}>
                    <td className="py-2 font-medium">{product.name}{product.brand ? <span className="text-muted"> · {product.brand}</span> : null}</td>
                    <td>{product.sku}</td>
                    <td>{baseUnit.get(product.id) ?? <span className="text-warning">None</span>}</td>
                    <td className="text-right">{price ? formatPKR(price.purchase_cost) : "—"}</td>
                    <td className="text-right font-medium">{price ? formatPKR(price.selling_price) : <span className="text-warning">Not set</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="mt-3 text-muted">No products yet. Add your first one above.</p>}
    </section>
  );
}
