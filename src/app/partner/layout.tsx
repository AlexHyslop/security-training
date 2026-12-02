import type { CSSProperties, ReactNode } from "react";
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
    { href: "/partner/library", label: "Library" },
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
      <ConsoleShell
        breadcrumb={breadcrumb}
        nav={nav}
        account={
          <form action={signOut} className="flex items-center gap-3 text-sm">
            <span className="text-muted">{actor.email}</span>
            <button
              type="submit"
              className="rounded-full border border-line px-3 py-1 font-medium hover:bg-chip"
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
