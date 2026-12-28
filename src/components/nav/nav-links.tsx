"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavLink = { href: string; label: string };
export type NavGroup = { title?: string; links: NavLink[] };

export default function NavLinks({
  links,
  groups,
  label,
}: {
  links?: NavLink[];
  groups?: NavGroup[];
  label: string;
}) {
  const pathname = usePathname();
  const sections: NavGroup[] = groups ?? [{ links: links ?? [] }];
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto text-sm md:block md:overflow-visible">
      {sections.map((section, index) => (
        <div className="contents md:mb-3 md:block md:last:mb-0" key={section.title ?? index}>
          {section.title ? (
            <p className="hidden px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted md:block">
              {section.title}
            </p>
          ) : null}
          {section.links.map((link) => {
            const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`${active ? "nav-item-active" : "nav-item"} shrink-0 whitespace-nowrap`}
                aria-current={active ? "page" : undefined}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
