import Link from "next/link";
import { MonthPicker } from "@/components/month-picker";
import { monthLabel, monthParam } from "@/lib/month-param";
import { rollup } from "@/lib/reports";
import { requireActor } from "@/lib/session";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const actor = await requireActor();
  const month = monthParam((await searchParams).month);
  const data = await rollup(actor, month);
  const sum = (k: "people" | "assigned" | "completed" | "completed_in_month" | "overdue") => data.reduce((a, r) => a + r[k], 0);
  const assigned = sum("assigned");

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light tracking-[-0.02em]">Reports</h1>
          <p className="text-sm text-muted">Training across every customer beneath {actor.tenantName}, {monthLabel(month)}.</p>
        </div>
        <MonthPicker month={month} action="/partner/reports" />
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { label: "People in training", value: sum("people") },
          { label: "Overall completion", value: assigned ? `${Math.round((sum("completed") / assigned) * 100)}%` : "—" },
          { label: `Completed in ${monthLabel(month)}`, value: sum("completed_in_month") },
          { label: "Overdue now", value: sum("overdue") },
        ].map((t) => (
          <div key={t.label} className="rounded-xl border border-line bg-surface p-5">
            <div className="text-sm text-muted">{t.label}</div>
            <div className="mt-1 text-2xl font-bold">{t.value}</div>
          </div>
        ))}
      </div>
      <div className="flex justify-end">
        <a href={`/partner/reports.csv?month=${month}`} className="inline-flex h-10 items-center rounded-full border border-line px-5 text-sm font-semibold hover:bg-chip">
          Download CSV
        </a>
      </div>
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Customer</th>
              {actor.level !== "msp" ? <th className="whitespace-nowrap px-5 py-3 font-medium">Partner</th> : null}
              <th className="whitespace-nowrap px-5 py-3 font-medium">People</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Completion</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Done this month</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Overdue</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Avg score</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-b-0">
                <td className="px-5 py-3 font-semibold">{r.name}</td>
                {actor.level !== "msp" ? <td className="px-5 py-3 text-muted">{r.partner ?? "—"}</td> : null}
                <td className="px-5 py-3">{r.people}</td>
                <td className="px-5 py-3">{r.assigned ? `${Math.round((r.completed / r.assigned) * 100)}%` : "—"}</td>
                <td className="px-5 py-3">{r.completed_in_month}</td>
                <td className="px-5 py-3">{r.overdue}</td>
                <td className="px-5 py-3">{r.avg_score !== null ? `${r.avg_score}%` : "—"}</td>
                <td className="px-5 py-3">
                  <Link href={`/partner/customers/${r.id}/monthly?month=${month}`} className="text-accent hover:underline">
                    Monthly report
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
