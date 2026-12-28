import Link from "next/link";
import { connection } from "next/server";
import { requireMembership } from "@/lib/auth/session";
import { publicEnv } from "@/lib/env";
import OfflineStatus from "@/components/offline/offline-status";
import NavLinks from "@/components/nav/nav-links";

export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await connection();
  if (
    !publicEnv.NEXT_PUBLIC_SUPABASE_URL ||
    !publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return (
      <main className="grid min-h-dvh place-items-center bg-app px-4">
        <div className="surface max-w-md p-6" role="alert">
          <p className="text-sm font-medium text-warning">Configuration required</p>
          <h1 className="mt-2 text-2xl font-bold">Supabase credentials are missing</h1>
          <p className="mt-3 text-muted">Add the values from .env.example to .env.local before signing in.</p>
          <Link className="button-secondary mt-6" href="/health">Check system health</Link>
        </div>
      </main>
    );
  }
  const { user, membership } = await requireMembership();
  const canAdmin = ["business_owner", "branch_manager", "accountant"].includes(membership.role);
  const businessName = membership.business_name;
  const links = [
    { href: "/app", label: "Dashboard" },
    { href: "/pos", label: "POS" },
    { href: "/shifts", label: "Shifts" },
    ...(canAdmin ? [{ href: "/admin/overview", label: "Admin" }] : []),
  ];

  return (
    <main className="min-h-dvh bg-app">
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between gap-4 border-b border-border pb-4">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold">{businessName}</h1>
            <p className="truncate text-sm text-muted">{user.email}</p>
          </div>
          <form action="/auth/signout" method="post">
            <button className="button-secondary" type="submit">Sign out</button>
          </form>
        </header>
        <section className="grid flex-1 gap-4 py-6 md:grid-cols-[200px_1fr]">
          <aside className="surface h-fit p-2 md:p-3">
            <NavLinks label="Primary navigation" links={links} />
          </aside>
          <div className="min-w-0 flex-1 pb-20">{children}</div>
        </section>
        <OfflineStatus />
      </div>
    </main>
  );
}
