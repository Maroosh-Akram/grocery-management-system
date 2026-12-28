import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type Membership = {
  business_id: string;
  role: string;
  business_name: string;
};

/**
 * Signed-in user for this request. `getClaims` verifies the JWT locally with the
 * project's public signing key, so it avoids a round trip to Supabase Auth.
 * `cache` makes the layout and page share one lookup per request.
 */
export const getCurrentUser = cache(async () => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: (claims.email as string | undefined) ?? "" };
});

export const getMembership = cache(async (userId: string): Promise<Membership | null> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("business_members")
    .select("business_id, role, businesses(name)")
    .eq("user_id", userId)
    .eq("active", true)
    .maybeSingle();
  if (!data) return null;
  const business = data.businesses as { name?: string } | { name?: string }[] | null;
  return {
    business_id: data.business_id,
    role: data.role,
    business_name: (Array.isArray(business) ? business[0]?.name : business?.name) ?? "My store",
  };
});

/** Redirects to /login or /onboarding when the user can't use the app yet. */
export async function requireMembership() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const membership = await getMembership(user.id);
  if (!membership) redirect("/onboarding");
  return { user, membership };
}
