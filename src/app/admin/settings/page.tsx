import { redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/auth/session";
import SubmitButton from "@/components/ui/submit-button";

const settingsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(300).optional(),
  locale: z.enum(["en", "ur"]),
});

export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await connection();
  const supabase = await createSupabaseServerClient();
  const { membership } = await requireMembership();
  const { data: business } = await supabase
    .from("businesses")
    .select("name,phone,address,locale")
    .eq("id", membership.business_id)
    .maybeSingle();

  async function updateSettings(formData: FormData) {
    "use server";
    const parsed = settingsSchema.safeParse({
      name: formData.get("name"),
      phone: formData.get("phone") || undefined,
      address: formData.get("address") || undefined,
      locale: formData.get("locale"),
    });
    if (!parsed.success) redirect("/admin/settings?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.rpc("update_business_settings", {
      p_business_id: membership!.business_id,
      p_name: parsed.data.name,
      p_phone: parsed.data.phone ?? null,
      p_address: parsed.data.address ?? null,
      p_locale: parsed.data.locale,
    });
    if (error) redirect("/admin/settings?error=permission");
    redirect("/admin/settings?saved=1");
  }

  const params = await searchParams;
  return (
    <section className="surface min-h-72 p-5 sm:p-6">
      <h2 className="text-2xl font-bold">Business settings</h2>
      {params.saved ? <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-success" role="status">Settings saved.</p> : null}
      {params.error ? (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-error" role="alert">
          {params.error === "validation" ? "Business name must be 2–120 characters." : "You don't have permission to change these settings."}
        </p>
      ) : null}
      <form action={updateSettings} className="mt-5 max-w-xl">
        <label className="block text-sm font-medium" htmlFor="name">Business name</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="name" name="name" defaultValue={business?.name ?? ""} required />
        <label className="mt-4 block text-sm font-medium" htmlFor="phone">Phone</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="phone" name="phone" defaultValue={business?.phone ?? ""} />
        <label className="mt-4 block text-sm font-medium" htmlFor="address">Address</label>
        <textarea className="mt-2 min-h-24 w-full rounded-lg border border-border px-3 py-2" id="address" name="address" defaultValue={business?.address ?? ""} />
        <label className="mt-4 block text-sm font-medium" htmlFor="locale">Language</label>
        <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="locale" name="locale" defaultValue={business?.locale ?? "en"}>
          <option value="en">English</option>
          <option value="ur">Urdu / اردو</option>
        </select>
        <SubmitButton className="button-primary mt-6" pendingText="Saving…">Save settings</SubmitButton>
      </form>
    </section>
  );
}
