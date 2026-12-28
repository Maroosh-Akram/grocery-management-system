import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import SubmitButton from "@/components/ui/submit-button";

const resetSchema = z.object({ email: z.string().email() });

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string }>;
}) {
  async function reset(formData: FormData) {
    "use server";

    const parsed = resetSchema.safeParse({ email: formData.get("email") });
    if (!parsed.success) redirect("/reset-password?sent=0");

    const supabase = await createSupabaseServerClient();
    await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/auth/callback`,
    });
    redirect("/reset-password?sent=1");
  }

  const params = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center bg-app px-4 py-8">
      <form action={reset} className="surface w-full max-w-md p-6">
        <h1 className="text-2xl font-bold">Reset password</h1>
        {params.sent === "1" ? (
          <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-success" role="status">
            If an account exists for that email, a reset link is on its way.
          </p>
        ) : params.sent === "0" ? (
          <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-error" role="alert">Enter a valid email address.</p>
        ) : (
          <p className="mt-2 text-sm text-muted">We&apos;ll email you a link to set a new password.</p>
        )}
        <label className="mt-6 block text-sm font-medium" htmlFor="email">Email</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="email" name="email" type="email" required autoComplete="email" />
        <SubmitButton className="button-primary mt-6 w-full" pendingText="Saving…">Send reset link</SubmitButton>
        <a className="mt-4 block text-center text-sm font-medium text-brand" href="/login">Back to sign in</a>
      </form>
    </main>
  );
}
