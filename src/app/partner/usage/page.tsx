import { MonthPicker } from "@/components/month-picker";
import { monthLabel, monthParam } from "@/lib/month-param";
import { usageStatement } from "@/lib/reports";
import { requireActor } from "@/lib/session";

const stateLabel: Record<string, string> = { trial: "Trial", nfr: "NFR", paid: "Paid", suspended: "Suspended" };

export default async function UsagePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const actor = await requireActor();
  const month = monthParam((await searchParams).month);
  const { rows, byMsp } = await usageStatement(actor, month);
  const total = rows.reduce((a, r) => a + r.active_users, 0);
  const billable = rows.filter((r) => r.licence_state === "paid").reduce((a, r) => a + r.active_users, 0);

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light tracking-[-0.02em]">Usage statement</h1>
          <p className="text-sm text-muted">
            Active people in training, counted at the start of {monthLabel(month)}. Trials and NFR are not billable.
          </p>
        </div>
        <MonthPicker month={month} action="/partner/usage" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="text-sm text-muted">Active people</div>
          <div className="mt-1 text-2xl font-bold">{total}</div>
        </div>
        {!byMsp ? (
          <div className="rounded-xl border border-line bg-surface p-5">
            <div className="text-sm text-muted">Billable (paid licences)</div>
            <div className="mt-1 text-2xl font-bold">{billable}</div>
          </div>
        ) : null}
      </div>
      <div className="flex justify-end">
        <a href={`/partner/usage.csv?month=${month}`} className="inline-flex h-10 items-center rounded-full border border-line px-5 text-sm font-semibold hover:bg-chip">
          Download CSV
        </a>
      </div>
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              {!byMsp ? <th className="whitespace-nowrap px-5 py-3 font-medium">Customer</th> : null}
              <th className="whitespace-nowrap px-5 py-3 font-medium">MSP</th>
              {!byMsp ? <th className="whitespace-nowrap px-5 py-3 font-medium">Licence</th> : null}
              <th className="whitespace-nowrap px-5 py-3 font-medium">Active people</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-5 py-8 text-center text-muted">
                  No usage counted for {monthLabel(month)} yet. The count runs daily and records each month once.
                </td>
              </tr>
            ) : null}
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-line last:border-b-0">
                {!byMsp ? <td className="px-5 py-3 font-semibold">{r.customer}</td> : null}
                <td className="px-5 py-3">{r.msp}</td>
                {!byMsp ? <td className="px-5 py-3">{r.licence_state ? stateLabel[r.licence_state] ?? r.licence_state : "—"}</td> : null}
                <td className="px-5 py-3">{r.active_users}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
