import { connection } from "next/server";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/auth/session";
import { formatPKR } from "@/lib/formatting/currency";
import SubmitButton from "@/components/ui/submit-button";

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ start?: string; end?: string }>;
}) {
  await connection();
  if (!publicEnv.NEXT_PUBLIC_SUPABASE_URL || !publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <section className="surface p-6">Supabase credentials are missing</section>;
  }
  const supabase = await createSupabaseServerClient();
  const { membership } = await requireMembership();
  const params = await searchParams;
  const start = params.start ? new Date(`${params.start}T00:00:00+05:00`).toISOString() : null;
  const end = params.end ? new Date(`${params.end}T23:59:59+05:00`).toISOString() : null;
  const { data: metrics } = await supabase.rpc("owner_dashboard", {
    p_business_id: membership.business_id,
    p_branch_id: null,
    p_start: start,
    p_end: end,
  });
  const value = (metrics ?? {}) as Record<string, number>;

  return (
    <section className="surface min-h-72 p-5 sm:p-6">
      <h2 className="text-2xl font-bold">Overview</h2>
      <p className="mt-1 text-sm text-muted">{params.start || params.end ? `${params.start ?? "…"} to ${params.end ?? "today"}` : "All time"}</p>
      <form className="mt-4 flex flex-wrap gap-3" action="/admin/overview" method="get">
        <label className="text-sm font-medium">Start
          <input className="mt-1 block min-h-11 rounded-lg border border-border px-3" type="date" name="start" defaultValue={params.start ?? ""} />
        </label>
        <label className="text-sm font-medium">End
          <input className="mt-1 block min-h-11 rounded-lg border border-border px-3" type="date" name="end" defaultValue={params.end ?? ""} />
        </label>
        <SubmitButton className="button-primary mt-auto" pendingText="Loading…">Apply</SubmitButton>
      </form>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[
          ["Sales", formatPKR(value.sales)],
          ["Cash received", formatPKR(value.cash)],
          ["Digital payments", formatPKR(value.digital)],
          ["Gross margin", formatPKR(value.gross_margin)],
          ["Khata outstanding", formatPKR(value.khata)],
          ["Cash variance", formatPKR(value.cash_variance)],
          ["Low-stock products", String(value.low_stock ?? 0)],
          ["Expired units", String(value.expired_quantity ?? 0)],
          ["Expiring in 30 days", String(value.near_expiry_quantity ?? 0)],
          ["Unsynced operations", String(value.pending_sync ?? 0)],
        ].map(([title, metric]) => (
          <article className="rounded-lg border border-border p-4" key={title}>
            <p className="text-sm text-muted">{title}</p>
            <p className="mt-1 text-xl font-bold">{metric}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
