import { notFound } from "next/navigation";
import { CustomerHeader } from "@/components/customer-tabs";
import { MonthPicker } from "@/components/month-picker";
import { loadCustomerPage } from "@/lib/customer-page";
import { monthLabel, monthParam } from "@/lib/month-param";
import { monthlyReport } from "@/lib/reports";

/** Branded monthly report for one customer: prints cleanly to PDF from the browser. */
export default async function MonthlyReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const { actor, customer } = await loadCustomerPage(params);
  const month = monthParam((await searchParams).month);
  const report = await monthlyReport(actor, customer.id, month);
  if (!report) notFound();
  const t = report.totals;

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div className="print:hidden">
        <CustomerHeader id={customer.id} name={customer.name} active="/report" />
      </div>
      <div className="flex items-center justify-between gap-4 print:hidden">
        <MonthPicker month={month} action={`/partner/customers/${customer.id}/monthly`} />
        <p className="text-sm text-muted">Use your browser&apos;s print option to save as PDF.</p>
      </div>

      <article className="rounded-2xl border border-line bg-surface p-5 sm:p-10">
        <header className="border-b-4 border-accent pb-6">
          <p className="text-sm font-semibold uppercase tracking-widest text-accent">Security training report</p>
          <h2 className="mt-2 text-3xl font-bold">{customer.name}</h2>
          <p className="mt-1 text-muted">
            {monthLabel(month)} · prepared by {customer.partnerName ?? actor.tenantName}
          </p>
        </header>

        <section className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { label: "People in training", value: t.people },
            { label: "Overall completion", value: t.assigned ? `${Math.round((t.completed / t.assigned) * 100)}%` : "—" },
            { label: "Completed this month", value: t.completed_in_month },
            { label: "Overdue", value: t.overdue },
          ].map((x) => (
            <div key={x.label} className="rounded-xl bg-chip p-4">
              <div className="text-xs text-muted">{x.label}</div>
              <div className="mt-1 text-2xl font-bold">{x.value}</div>
            </div>
          ))}
        </section>

        <section className="mt-10">
          <h3 className="text-lg font-bold">Courses</h3>
          <table className="mt-3 w-full text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="py-2 font-medium">Course</th>
                <th className="py-2 font-medium">Due</th>
                <th className="py-2 font-medium">Completed</th>
              </tr>
            </thead>
            <tbody>
              {report.courses.map((c) => (
                <tr key={c.course} className="border-t border-line">
                  <td className="py-2">{c.course}</td>
                  <td className="py-2">{c.due_on ?? "—"}</td>
                  <td className="py-2">
                    {c.completed} of {c.assigned}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="mt-10">
          <h3 className="text-lg font-bold">Still to complete</h3>
          {report.outstanding.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Everyone is up to date.</p>
          ) : (
            <table className="mt-3 w-full text-left text-sm">
              <tbody>
                {report.outstanding.map((o, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="py-2">{o.name}</td>
                    <td className="py-2 text-muted">{o.department}</td>
                    <td className="py-2">{o.course}</td>
                    <td className="py-2 text-muted">{o.due_on ? `due ${o.due_on}` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        {t.avg_score !== null ? <p className="mt-8 text-sm text-muted">Average quiz score on completed courses: {t.avg_score}%.</p> : null}
      </article>
    </div>
  );
}
