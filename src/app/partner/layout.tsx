import type { ReactNode } from "react";
import { signOut } from "@/app/sign-in/actions";
import { ConsoleShell } from "@/components/console-shell";
import { requireActor } from "@/lib/session";
import { tenantPath } from "@/lib/tenancy";

const nav = [
  { href: "/partner", label: "Home" },
  { href: "/partner/customers", label: "Customers" },
];

export default async function PartnerLayout({ children }: { children: ReactNode }) {
  const actor = await requireActor();
  const breadcrumb = await tenantPath(actor);

  return (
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
  );
}
