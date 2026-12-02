"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string };

export function SidebarNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1 p-3">
      {items.map((item) => {
        const active =
          item.href === "/partner"
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            // Closes the phone menu after choosing a page.
            onClick={(e) => e.currentTarget.closest("details")?.removeAttribute("open")}
            className={
              active
                ? "rounded-lg bg-accent/10 px-3 py-2 text-sm font-semibold text-accent"
                : "rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-chip"
            }
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
