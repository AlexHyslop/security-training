"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string };

export function SidebarNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-0.5 py-3 pr-3">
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
              // The tenant's accent marks the current page; text stays light on the dark frame
              // whatever colour a tenant picks.
              active
                ? "border-l-2 border-accent bg-panel px-3 py-2 text-sm font-semibold text-paper"
                : "border-l-2 border-transparent px-3 py-2 text-sm font-medium text-fog hover:bg-panel hover:text-paper focus-visible:outline-2 focus-visible:outline-signal"
            }
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
