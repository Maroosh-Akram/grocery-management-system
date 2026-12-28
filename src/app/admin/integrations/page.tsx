import { connection } from "next/server";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/auth/session";

export default async function IntegrationsPage() {
  await connection();
  if (!publicEnv.NEXT_PUBLIC_SUPABASE_URL || !publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <section className="surface p-6">Supabase credentials are missing</section>;
  }
  const supabase = await createSupabaseServerClient();
  const { membership } = await requireMembership();
  const [{ data: paymentEvents }, { data: taxEvents }] = await Promise.all([
    supabase.from("payment_provider_events").select("id,provider,environment,status,event_key,error_message,attempt_count,created_at").eq("business_id", membership.business_id).order("created_at", { ascending: false }).limit(100),
    supabase.from("tax_provider_events").select("id,provider,environment,status,event_key,error_message,attempt_count,created_at").eq("business_id", membership.business_id).order("created_at", { ascending: false }).limit(100),
  ]);

  return (
    <section className="surface p-5 sm:p-6">
      <h2 className="text-2xl font-bold">Integrations</h2>
      <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm">
        Payment and tax providers are running in test mode. No real payments are settled and nothing is reported to FBR.
      </p>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="font-bold">Payment events</h3>
          {paymentEvents?.length ? (
            <ul className="mt-3 grid gap-2">
              {paymentEvents.map((event) => (
                <li className="rounded-lg border border-border p-3" key={event.id}>
                  <p className="font-medium">{event.provider} · {event.environment} · {event.status}</p>
                  <p className="text-sm text-muted">{event.event_key} · Attempts {event.attempt_count}</p>
                  {event.error_message ? <p className="mt-1 text-sm text-error">{event.error_message}</p> : null}
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">No payment events found.</p>}
        </div>
        <div>
          <h3 className="font-bold">Tax events</h3>
          {taxEvents?.length ? (
            <ul className="mt-3 grid gap-2">
              {taxEvents.map((event) => (
                <li className="rounded-lg border border-border p-3" key={event.id}>
                  <p className="font-medium">{event.provider} · {event.environment} · {event.status}</p>
                  <p className="text-sm text-muted">{event.event_key} · Attempts {event.attempt_count}</p>
                  {event.error_message ? <p className="mt-1 text-sm text-error">{event.error_message}</p> : null}
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">No tax events found.</p>}
        </div>
      </div>
    </section>
  );
}
