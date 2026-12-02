import type { ReactNode } from "react";
import { ConsoleShell } from "@/components/console-shell";
import { sampleBreadcrumb } from "@/lib/sample-data";

const nav = [
  { href: "/partner", label: "Home" },
  { href: "/partner/customers", label: "Customers" },
];

export default function PartnerLayout({ children }: { children: ReactNode }) {
  return (
    <ConsoleShell breadcrumb={sampleBreadcrumb} nav={nav}>
      {children}
    </ConsoleShell>
  );
}
