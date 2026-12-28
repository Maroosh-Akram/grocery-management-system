import { connection } from "next/server";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/auth/session";

type ExpiryBatch = {
  batch_id: string;
  batch_number: string;
  quantity: number;
  expiry_date: string | null;
  state: string;
};

export default async function ExpiryPage() {
  await connection();
  if (!publicEnv.NEXT_PUBLIC_SUPABASE_URL || !publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <section className="surface p-6">Supabase credentials are missing</section>;
  }
  const supabase = await createSupabaseServerClient();
  const { membership } = await requireMembership();
  const { data: batches } = await supabase.rpc("expiry_report", {
    p_business_id: membership.business_id,
    p_branch_id: null,
  });

  return (
    <section className="surface p-5 sm:p-6">
      <h2 className="text-2xl font-bold">Batch expiry report</h2>
      {batches?.length ? (
        <ul className="mt-5 grid gap-2">
          {(batches as ExpiryBatch[]).map((batch) => (
            <li className="rounded-lg border border-border p-3" key={batch.batch_id}>
              <div className="flex flex-wrap justify-between gap-2">
                <p className="font-medium">{batch.batch_number}</p>
                <p className="font-bold">{batch.state}</p>
              </div>
              <p className="mt-1 text-sm text-muted">
                Quantity {batch.quantity} · Expiry {batch.expiry_date ?? "Not set"}
              </p>
            </li>
          ))}
        </ul>
      ) : <p className="mt-5 text-muted">No batches found.</p>}
    </section>
  );
}
