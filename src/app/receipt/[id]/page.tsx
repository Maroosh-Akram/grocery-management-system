import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/auth/session";
import { formatPKR } from "@/lib/formatting/currency";
import PrintButton from "@/components/ui/print-button";

const METHOD_LABELS: Record<string, string> = {
  cash: "Cash", card: "Card", jazzcash: "JazzCash", easypaisa: "Easypaisa", bank: "Bank transfer", khata: "Khata (credit)",
};

export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ new?: string; print?: string }>;
}) {
  await connection();
  const { membership } = await requireMembership();
  const { id } = await params;
  const query = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createSupabaseServerClient();
  const [{ data: sale }, { data: items }, { data: payments }, { data: business }] = await Promise.all([
    supabase.from("sales")
      .select("id,invoice_number,status,subtotal,discount_total,tax_total,grand_total,paid_total,change_total,created_at,customer_name,customer_phone,branches(name,address,phone)")
      .eq("id", id).eq("business_id", membership.business_id).maybeSingle(),
    supabase.from("sale_items").select("id,product_name,unit_name,quantity,unit_price,discount,line_total").eq("sale_id", id),
    supabase.from("sale_payments").select("id,method_code,amount,reference").eq("sale_id", id),
    supabase.from("businesses").select("name,phone,address").eq("id", membership.business_id).maybeSingle(),
  ]);
  if (!sale) notFound();

  const branch = (Array.isArray(sale.branches) ? sale.branches[0] : sale.branches) as
    { name?: string; address?: string | null; phone?: string | null } | null;
  const date = new Date(sale.created_at).toLocaleString("en-PK", {
    timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short",
  });
  const qty = (value: number) => Number(value).toLocaleString("en-PK", { maximumFractionDigits: 3 });

  return (
    <main className="min-h-dvh bg-app px-4 py-6 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-[340px] flex-wrap items-center gap-2 print:hidden">
        {query.new ? <p className="w-full rounded-lg bg-green-50 p-3 text-sm font-medium text-success" role="status">Sale completed.</p> : null}
        <PrintButton autoPrint={query.print === "1"} />
        <Link className="button-secondary" href="/pos">New sale</Link>
        {!query.new ? <Link className="button-secondary" href="/admin/sales">All sales</Link> : null}
      </div>

      <article className="receipt mx-auto max-w-[340px] bg-white p-5 font-mono text-[13px] leading-snug text-black shadow-sm print:max-w-none print:p-0 print:shadow-none">
        <header className="text-center">
          <h1 className="text-base font-bold">{business?.name ?? membership.business_name}</h1>
          {branch?.name ? <p>{branch.name}</p> : null}
          {branch?.address || business?.address ? <p>{branch?.address || business?.address}</p> : null}
          {branch?.phone || business?.phone ? <p>Tel: {branch?.phone || business?.phone}</p> : null}
        </header>

        <div className="my-3 border-t border-dashed border-black" />
        <div className="flex justify-between"><span>Invoice</span><span>{sale.invoice_number}</span></div>
        <div className="flex justify-between"><span>Date</span><span>{date}</span></div>
        {sale.customer_name || sale.customer_phone ? (
          <div className="flex justify-between gap-3"><span>Customer</span><span className="text-right">{[sale.customer_name, sale.customer_phone].filter(Boolean).join(" · ")}</span></div>
        ) : null}
        {sale.status !== "completed" ? <p className="mt-1 text-center font-bold uppercase">{sale.status.replace("_", " ")}</p> : null}
        <div className="my-3 border-t border-dashed border-black" />

        <table className="w-full">
          <thead>
            <tr className="text-left"><th className="font-bold">Item</th><th className="text-right font-bold">Amount</th></tr>
          </thead>
          <tbody>
            {items?.map((item) => (
              <tr key={item.id} className="align-top">
                <td className="py-1 pr-2">
                  {item.product_name}
                  <div className="text-[12px]">{qty(item.quantity)} {item.unit_name} × {formatPKR(item.unit_price)}</div>
                </td>
                <td className="py-1 text-right">{formatPKR(item.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="my-3 border-t border-dashed border-black" />
        {Number(sale.discount_total) > 0 ? (
          <>
            <div className="flex justify-between"><span>Subtotal</span><span>{formatPKR(sale.subtotal)}</span></div>
            <div className="flex justify-between"><span>Discount</span><span>-{formatPKR(sale.discount_total)}</span></div>
          </>
        ) : null}
        {Number(sale.tax_total) > 0 ? <div className="flex justify-between"><span>Tax</span><span>{formatPKR(sale.tax_total)}</span></div> : null}
        <div className="flex justify-between text-base font-bold"><span>TOTAL</span><span>{formatPKR(sale.grand_total)}</span></div>
        {payments?.map((payment) => (
          <div className="flex justify-between" key={payment.id}>
            <span>{METHOD_LABELS[payment.method_code] ?? payment.method_code}{payment.reference ? ` (${payment.reference})` : ""}</span>
            <span>{formatPKR(payment.amount)}</span>
          </div>
        ))}
        {Number(sale.change_total) > 0 ? <div className="flex justify-between"><span>Change</span><span>{formatPKR(sale.change_total)}</span></div> : null}

        <div className="my-3 border-t border-dashed border-black" />
        <p className="text-center">Items: {items?.reduce((sum, item) => sum + Number(item.quantity), 0) ?? 0}</p>
        <p className="mt-2 text-center">Thank you for shopping with us!</p>
      </article>
    </main>
  );
}
