import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import SubmitButton from "@/components/ui/submit-button";

const signupSchema = z
  .object({
    email: z.string().email(),
    password: z.string().min(8),
    confirm: z.string(),
  })
  .refine((data) => data.password === data.confirm, { path: ["confirm"] });

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  async function signup(formData: FormData) {
    "use server";
    const parsed = signupSchema.safeParse({
      email: formData.get("email"),
      password: formData.get("password"),
      confirm: formData.get("confirm"),
    });
    if (!parsed.success) redirect("/signup?error=invalid");

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/auth/callback`,
      },
    });
    if (error) redirect("/signup?error=failed");
    // With email confirmation disabled Supabase returns a session immediately.
    if (data.session) redirect("/onboarding");
    redirect("/login?registered=1");
  }

  const params = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center bg-app px-4 py-8">
      <form action={signup} className="surface w-full max-w-md p-6">
        <h1 className="text-2xl font-bold">Create an account</h1>
        <p className="mt-2 text-sm text-muted">You&apos;ll set up your store after signing up.</p>
        {params.error ? (
          <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-error" role="alert">
            {params.error === "failed"
              ? "We couldn't create the account. The email may already be registered."
              : "Use a valid email and a password of at least 8 characters, entered twice."}
          </p>
        ) : null}
        <label className="mt-6 block text-sm font-medium" htmlFor="email">Email</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="email" name="email" type="email" required autoComplete="email" />
        <label className="mt-4 block text-sm font-medium" htmlFor="password">Password</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="password" name="password" type="password" minLength={8} required autoComplete="new-password" />
        <label className="mt-4 block text-sm font-medium" htmlFor="confirm">Confirm password</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="confirm" name="confirm" type="password" minLength={8} required autoComplete="new-password" />
        <SubmitButton className="button-primary mt-6 w-full" pendingText="Creating…">Create account</SubmitButton>
        <p className="mt-4 text-center text-sm text-muted">
          Already have an account? <a className="font-medium text-brand" href="/login">Sign in</a>
        </p>
      </form>
    </main>
  );
}
