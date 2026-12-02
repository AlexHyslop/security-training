import type { ReactNode } from "react";
import { type NavItem, SidebarNav } from "./sidebar-nav";

/**
 * Shared frame for the partner and customer consoles:
 * a slim top bar with the tenant breadcrumb, a sidebar, and the page.
 */
export function ConsoleShell({
  breadcrumb,
  nav,
  children,
}: {
  breadcrumb: string[];
  nav: NavItem[];
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-14 items-center gap-3 border-b border-line bg-surface px-5">
        <span className="text-sm font-bold">Security Training</span>
        <span className="text-line">|</span>
        <ol className="flex items-center gap-2 text-sm text-muted">
          {breadcrumb.map((part, i) => (
            <li key={part} className="flex items-center gap-2">
              {i > 0 ? <span aria-hidden="true">›</span> : null}
              <span
                className={
                  i === breadcrumb.length - 1 ? "font-semibold text-ink" : ""
                }
              >
                {part}
              </span>
            </li>
          ))}
        </ol>
      </header>
      <div className="flex flex-1">
        <aside className="w-56 shrink-0 border-r border-line bg-surface">
          <SidebarNav items={nav} />
        </aside>
        <main className="flex-1 p-8">{children}</main>
      </div>
    </div>
  );
}
