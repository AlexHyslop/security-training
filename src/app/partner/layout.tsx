import type { CSSProperties, ReactNode } from "react";
import { stopViewAsAction } from "@/app/partner/actions";
import { signOut } from "@/app/sign-in/actions";
import { ConsoleShell } from "@/components/console-shell";
import { resolveAccent } from "@/lib/branding";
import { requireActor } from "@/lib/session";
import { tenantPath } from "@/lib/tenancy";

export default async function PartnerLayout({ children }: { children: ReactNode }) {
  // The shell itself is allowed before two-factor is set up, so the account page can
  // render; every page and action enforces it with requireActor().
  const actor = await requireActor({ allowWithoutTwoFactor: true });
  const [breadcrumb, accent] = await Promise.all([tenantPath(actor), resolveAccent(actor)]);

  const nav = [
    { href: "/partner", label: "Home" },
    { href: "/partner/customers", label: "Customers" },
    { href: "/partner/programmes", label: "Programmes" },
    { href: "/partner/library", label: "Library" },
    { href: "/partner/reports", label: "Reports" },
    { href: "/partner/usage", label: "Usage" },
    ...(actor.level === "provider" || actor.level === "distributor" || actor.level === "platform"
      ? [{ href: "/partner/partners", label: "Partners" }]
      : []),
    { href: "/partner/team", label: "Team" },
    { href: "/partner/branding", label: "Branding" },
    { href: "/partner/account", label: "Your account" },
  ];

  // accent.value is validated as #rrggbb before it gets here.
  const style = { "--tenant-accent": accent.value } as CSSProperties;

  return (
    <div style={style}>
      {actor.viewedFrom ? (
        <form action={stopViewAsAction} className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-amber-100 px-4 py-2 text-center text-sm text-amber-950">
          <span>
            Viewing as <strong>{actor.tenantName}</strong> from {actor.viewedFrom.tenantName}. Everything you do here is
            recorded.
          </span>
          <button type="submit" className="rounded-full border border-amber-400 px-3 py-0.5 font-semibold hover:bg-amber-200">
            Stop viewing as
          </button>
        </form>
      ) : null}
      <ConsoleShell
        breadcrumb={breadcrumb}
        nav={nav}
        account={
          <form action={signOut} className="flex items-center gap-3 text-sm">
            <span className="hidden text-fog sm:inline">{actor.email}</span>
            <button
              type="submit"
              className="rounded-md border border-rim px-3 py-1 font-medium text-paper hover:bg-panel focus-visible:outline-2 focus-visible:outline-signal"
            >
              Sign out
            </button>
          </form>
        }
      >
        {children}
      </ConsoleShell>
    </div>
  );
}
