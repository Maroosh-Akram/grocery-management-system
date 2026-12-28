import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import SubmitButton from "@/components/ui/submit-button";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; registered?: string }>;
}) {
  async function login(formData: FormData) {
    "use server";

    const parsed = loginSchema.safeParse({
      email: formData.get("email"),
      password: formData.get("password"),
    });
    const nextPath = String(formData.get("next") ?? "");
    const destination = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/app";
    if (!parsed.success) {
      redirect("/login?error=invalid");
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) {
      redirect("/login?error=credentials");
    }
    redirect(destination);
  }

  return (
    <LoginForm login={login} searchParams={searchParams} />
  );
}

async function LoginForm({
  login,
  searchParams,
}: {
  login: (formData: FormData) => Promise<void>;
  searchParams: Promise<{ error?: string; next?: string; registered?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center bg-app px-4 py-8">
      <form action={login} className="surface w-full max-w-md p-6">
        <h1 className="text-2xl font-bold">Sign in</h1>
        <input type="hidden" name="next" value={params.next ?? ""} />
        {params.registered ? (
          <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-success" role="status">
            Account created. Check your email to confirm it, then sign in.
          </p>
        ) : null}
        {params.error ? (
          <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-error" role="alert">
            {params.error === "credentials"
              ? "Email or password is incorrect."
              : "Enter a valid email and password."}
          </p>
        ) : null}
        <label className="mt-6 block text-sm font-medium" htmlFor="email">Email</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="email" name="email" type="email" required autoComplete="email" />
        <label className="mt-4 block text-sm font-medium" htmlFor="password">Password</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="password" name="password" type="password" required autoComplete="current-password" />
        <SubmitButton className="button-primary mt-6 w-full" pendingText="Signing in…">Sign in</SubmitButton>
        <a className="mt-4 block text-center text-sm font-medium text-brand" href="/reset-password">Forgot password?</a>
        <p className="mt-6 border-t border-border pt-4 text-center text-sm text-muted">
          New store? <a className="font-medium text-brand" href="/signup">Create an account</a>
        </p>
      </form>
    </main>
  );
}
