import type { ReactNode } from "react";
import { type NavItem, SidebarNav } from "./sidebar-nav";

/**
 * Shared frame for the consoles: a slim top bar with the tenant breadcrumb, a sidebar
 * on wider screens and a menu button on phones, and the page.
 */
export function ConsoleShell({
  breadcrumb,
  nav,
  account,
  children,
}: {
  breadcrumb: string[];
  nav: NavItem[];
  /** Right-hand side of the top bar: signed-in user and sign-out. */
  account?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-surface px-4 md:px-5">
        <details className="group relative md:hidden">
          <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            <span aria-hidden="true" className="text-base leading-none">≡</span>
            Menu
          </summary>
          <div className="absolute left-0 top-11 z-30 w-64 rounded-xl border border-line bg-surface shadow-lg">
            <SidebarNav items={nav} />
          </div>
        </details>
        <span className="hidden text-sm font-bold sm:inline">Security Training</span>
        <span className="hidden text-line sm:inline">|</span>
        <ol className="flex min-w-0 items-center gap-2 text-sm text-muted">
          {breadcrumb.map((part, i) => (
            <li
              key={`${i}-${part}`}
              className={`items-center gap-2 ${i === breadcrumb.length - 1 ? "flex min-w-0" : "hidden lg:flex"}`}
            >
              {i > 0 ? <span aria-hidden="true">›</span> : null}
              <span className={i === breadcrumb.length - 1 ? "truncate font-semibold text-ink" : ""}>{part}</span>
            </li>
          ))}
        </ol>
        {account ? <div className="ml-auto shrink-0">{account}</div> : null}
      </header>
      <div className="flex flex-1">
        <aside className="hidden w-56 shrink-0 border-r border-line bg-surface md:block">
          <SidebarNav items={nav} />
        </aside>
        <main className="min-w-0 flex-1 p-4 sm:p-6 md:p-8">{children}</main>
      </div>
    </div>
  );
}
