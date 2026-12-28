import Link from "next/link";
import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/auth/session";
import { formatPKR } from "@/lib/formatting/currency";
import { publicEnv } from "@/lib/env";

function startOfTodayKarachi(): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());
  return new Date(`${today}T00:00:00+05:00`).toISOString();
}

export default async function AppDashboardPage() {
  await connection();
  if (!publicEnv.NEXT_PUBLIC_SUPABASE_URL || !publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  const supabase = await createSupabaseServerClient();
  const { user, membership } = await requireMembership();

  const since = startOfTodayKarachi();
  const [{ data: sales }, { data: shift }] = await Promise.all([
    supabase
      .from("sales")
      .select("id,invoice_number,grand_total,status,created_at")
      .eq("business_id", membership.business_id)
      .gte("created_at", since)
      .order("created_at", { ascending: false }),
    supabase
      .from("cashier_shifts")
      .select("id,opening_cash,opened_at")
      .eq("cashier_id", user.id)
      .eq("status", "open")
      .maybeSingle(),
  ]);

  const completed = (sales ?? []).filter((sale) => sale.status === "completed");
  const revenue = completed.reduce((sum, sale) => sum + Number(sale.grand_total), 0);
  const average = completed.length ? revenue / completed.length : 0;
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-PK", { timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="grid gap-4">
      {!shift ? (
        <div className="surface flex flex-wrap items-center justify-between gap-3 p-4" role="status">
          <p>You don&apos;t have an open shift. Open one before taking cash sales.</p>
          <Link className="button-primary" href="/shifts">Open shift</Link>
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="surface p-4">
          <p className="text-sm text-muted">Sales today</p>
          <p className="mt-1 text-2xl font-bold">{formatPKR(revenue)}</p>
        </div>
        <div className="surface p-4">
          <p className="text-sm text-muted">Receipts</p>
          <p className="mt-1 text-2xl font-bold">{completed.length}</p>
        </div>
        <div className="surface p-4">
          <p className="text-sm text-muted">Average sale</p>
          <p className="mt-1 text-2xl font-bold">{formatPKR(average)}</p>
        </div>
      </section>

      <section className="surface p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Today&apos;s receipts</h2>
          <Link className="button-primary" href="/pos">New sale</Link>
        </div>
        {sales?.length ? (
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-muted">
              <tr><th className="py-2 font-medium">Invoice</th><th className="font-medium">Time</th><th className="font-medium">Status</th><th className="text-right font-medium">Total</th></tr>
            </thead>
            <tbody>
              {sales.slice(0, 15).map((sale) => (
                <tr className="border-t border-border" key={sale.id}>
                  <td className="py-2 font-medium"><Link className="text-brand hover:underline" href={`/receipt/${sale.id}`}>{sale.invoice_number}</Link></td>
                  <td>{time(sale.created_at)}</td>
                  <td className="capitalize">{sale.status}</td>
                  <td className="text-right">{formatPKR(sale.grand_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="mt-4 text-muted">No sales yet today.</p>}
      </section>
    </div>
  );
}
