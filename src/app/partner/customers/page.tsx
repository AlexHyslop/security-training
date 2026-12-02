import Link from "next/link";
import { type CustomerRow, daysUntil, listCustomers } from "@/lib/customers";
import { clickRates } from "@/lib/phishing";
import { requireActor } from "@/lib/session";

const licenceLabel: Record<NonNullable<CustomerRow["licence"]>, string> = {
  trial: "Trial",
  nfr: "NFR",
  paid: "Paid",
  suspended: "Suspended",
};

function licenceText(c: CustomerRow): string {
  if (!c.licence) return "None";
  const label = licenceLabel[c.licence];
  if (c.licence === "trial" && c.licenceEndsOn) {
    const days = daysUntil(c.licenceEndsOn);
    return days >= 0 ? `${label} · ${days} days left` : `${label} · ended`;
  }
  return label;
}

export default async function CustomersPage() {
  const actor = await requireActor();
  const [customers, rates] = await Promise.all([listCustomers(actor), clickRates(actor)]);
  const showPartner = actor.level !== "msp";

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
        <h1 className="text-2xl font-light tracking-[-0.02em]">Customers</h1>
        <p className="text-sm text-muted">
          {customers.length} {customers.length === 1 ? "customer" : "customers"}{" "}
          beneath {actor.tenantName}. Click rate covers simulations sent in the last 90 days.
        </p>
        </div>
        <Link
          href="/partner/customers/new"
          className="inline-flex h-10 shrink-0 items-center chamfer-sm bg-accent px-5 text-sm font-semibold text-white"
        >
          Add customer
        </Link>
      </div>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Customer</th>
              {showPartner ? <th className="whitespace-nowrap px-5 py-3 font-medium">Partner</th> : null}
              <th className="whitespace-nowrap px-5 py-3 font-medium">Licence</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Users</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Completion</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Click rate</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Last activity</th>
            </tr>
          </thead>
          <tbody>
            {customers.length === 0 ? (
              <tr>
                <td colSpan={showPartner ? 7 : 6} className="px-5 py-8 text-center text-muted">
                  No customers yet.
                </td>
              </tr>
            ) : null}
            {customers.map((c) => (
              <tr key={c.id} className="border-b border-line last:border-b-0">
                <td className="px-5 py-3 font-semibold">
                  <Link href={`/partner/customers/${c.id}`} className="hover:text-accent hover:underline">
                    {c.name}
                  </Link>
                </td>
                {showPartner ? (
                  <td className="px-5 py-3 text-muted">{c.partnerName ?? "—"}</td>
                ) : null}
                <td className="px-5 py-3">
                  <span
                    className={
                      c.licence === "suspended"
                        ? "rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-800"
                        : "rounded-full bg-chip px-3 py-1 text-xs font-semibold"
                    }
                  >
                    {licenceText(c)}
                  </span>
                </td>
                <td className="px-5 py-3">{c.users}</td>
                <td className="px-5 py-3">{c.completion !== null ? `${c.completion}%` : "—"}</td>
                <td className="px-5 py-3">{rates.has(c.id) ? `${rates.get(c.id)}%` : "—"}</td>
                <td className="px-5 py-3 text-muted">
                  {c.lastActivity ? new Date(c.lastActivity).toLocaleDateString("en-GB") : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
