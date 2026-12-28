import Link from "next/link";
import { connection } from "next/server";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/auth/session";
import { formatPKR } from "@/lib/formatting/currency";

export default async function AdminSalesPage() {
  await connection();
  if (!publicEnv.NEXT_PUBLIC_SUPABASE_URL || !publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <section className="surface p-6">Supabase credentials are missing</section>;
  }
  const supabase = await createSupabaseServerClient();
  const { membership } = await requireMembership();
  const { data: sales } = await supabase
    .from("sales")
    .select("id,invoice_number,status,grand_total,paid_total,change_total,created_at,customer_name")
    .eq("business_id", membership.business_id)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <section className="surface p-5 sm:p-6">
      <h2 className="text-2xl font-bold">Recent receipts</h2>
      {sales?.length ? (
        <ul className="mt-5 grid gap-2">
          {sales.map((sale) => (
            <li className="rounded-lg border border-border p-3" key={sale.id}>
              <div className="flex flex-wrap justify-between gap-2">
                <Link className="font-bold text-brand hover:underline" href={`/receipt/${sale.id}`}>{sale.invoice_number}</Link>
                <p className="font-bold">{formatPKR(sale.grand_total)}</p>
              </div>
              <p className="mt-1 text-sm text-muted">
                {sale.customer_name ? `${sale.customer_name} · ` : ""}{new Date(sale.created_at).toLocaleString("en-PK", { timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short" })} · {sale.status} · Paid {formatPKR(sale.paid_total)} · Change {formatPKR(sale.change_total)}
              </p>
            </li>
          ))}
        </ul>
      ) : <p className="mt-5 text-muted">No sales found.</p>}
    </section>
  );
}
