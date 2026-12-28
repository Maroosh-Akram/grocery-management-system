import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireMembership } from "@/lib/auth/session";
import { publicEnv } from "@/lib/env";
import NavLinks from "@/components/nav/nav-links";

const adminGroups = [
  { title: "Business", links: [
    { href: "/admin/overview", label: "Overview" },
    { href: "/admin/sales", label: "Sales" },
    { href: "/admin/returns", label: "Returns" },
    { href: "/admin/reports", label: "Reports" },
  ] },
  { title: "Stock", links: [
    { href: "/admin/products", label: "Products" },
    { href: "/admin/inventory", label: "Inventory" },
    { href: "/admin/expiry", label: "Expiry" },
    { href: "/admin/purchases", label: "Purchases" },
    { href: "/admin/suppliers", label: "Suppliers" },
    { href: "/admin/transfers", label: "Transfers" },
  ] },
  { title: "Customers", links: [
    { href: "/admin/customers", label: "Customers & Khata" },
    { href: "/admin/promotions", label: "Promotions" },
  ] },
  { title: "Setup", links: [
    { href: "/admin/branches", label: "Branches" },
    { href: "/admin/users", label: "Staff & roles" },
    { href: "/admin/terminals", label: "Terminals" },
    { href: "/admin/integrations", label: "Integrations" },
    { href: "/admin/settings", label: "Settings" },
    { href: "/admin/audit-log", label: "Audit log" },
  ] },
];

export default async function AdminLayout({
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
          <Link className="button-secondary mt-6" href="/health">Check system health</Link>
        </div>
      </main>
    );
  }
  const { membership } = await requireMembership();
  if (
    !["business_owner", "branch_manager", "accountant"].includes(membership.role)
  ) {
    redirect("/app");
  }

  return (
    <main className="min-h-dvh bg-app">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <h1 className="text-xl font-bold">Admin</h1>
          </div>
          <Link className="button-secondary" href="/pos">Open POS</Link>
        </header>
        <section className="grid gap-4 py-6 md:grid-cols-[220px_1fr]">
          <aside className="surface h-fit p-2 md:p-3">
            <NavLinks label="Admin navigation" groups={adminGroups} />
          </aside>
          <div className="min-w-0">{children}</div>
        </section>
      </div>
    </main>
  );
}
