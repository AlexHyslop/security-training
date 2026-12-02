import Link from "next/link";
import { CustomerHeader } from "@/components/customer-tabs";
import { loadCustomerPage } from "@/lib/customer-page";
import { customerReport } from "@/lib/training";

const statusLabel = { not_started: "Not started", in_progress: "In progress", completed: "Completed" } as const;

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { actor, customer } = await loadCustomerPage(params);
  const rows = await customerReport(actor, customer.id);
  const done = rows.filter((r) => r.status === "completed");
  const overdue = rows.filter((r) => r.status !== "completed" && r.dueOn && r.dueOn < new Date().toISOString().slice(0, 10));
  const scores = done.map((r) => r.bestScore ?? 0);
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;

  const tiles = [
    { label: "Completion", value: rows.length ? `${Math.round((done.length / rows.length) * 100)}%` : "—" },
    { label: "Courses completed", value: `${done.length} of ${rows.length}` },
    { label: "Overdue", value: overdue.length },
    { label: "Average score", value: avg !== null ? `${avg}%` : "—" },
  ];

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <CustomerHeader id={customer.id} name={customer.name} active="/report" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl border border-line bg-surface p-5">
            <div className="text-sm text-muted">{t.label}</div>
            <div className="mt-1 text-2xl font-bold">{t.value}</div>
          </div>
        ))}
      </div>
      <div className="flex justify-end">
        <a
          href={`/partner/customers/${customer.id}/report.csv`}
          className="inline-flex h-10 items-center rounded-full border border-line px-5 text-sm font-semibold hover:bg-chip"
        >
          Download CSV
        </a>
      </div>
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Name</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Course</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Status</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Score</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Completed</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-muted">No training assigned yet.</td>
              </tr>
            ) : null}
            {rows.map((r) => (
              <tr key={r.enrolmentId} className="border-b border-line last:border-b-0">
                <td className="px-5 py-3">
                  <div className="font-semibold">{r.name}</div>
                  <div className="text-xs text-muted">{r.department || r.email}</div>
                </td>
                <td className="px-5 py-3">{r.course}</td>
                <td className="px-5 py-3">{statusLabel[r.status]}</td>
                <td className="px-5 py-3">{r.bestScore !== null ? `${r.bestScore}%` : "—"}</td>
                <td className="px-5 py-3 text-muted">{r.completedAt ? r.completedAt.toLocaleDateString("en-GB") : "—"}</td>
                <td className="px-5 py-3">
                  {r.status === "completed" ? (
                    <Link href={`/partner/customers/${customer.id}/certificates/${r.enrolmentId}`} className="text-accent hover:underline">
                      Certificate
                    </Link>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
