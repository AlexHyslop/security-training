import Link from "next/link";
import { createAssignmentAction, emailAssignmentAction } from "@/app/partner/actions";
import { ActionForm, fieldClass, labelClass } from "@/components/action-form";
import { CustomerHeader } from "@/components/customer-tabs";
import { loadCustomerPage } from "@/lib/customer-page";
import { emailConfigured } from "@/lib/email";
import { assignmentProgress, coursesForCustomer, listAssignments } from "@/lib/training";

const statusLabel = { not_started: "Not started", in_progress: "In progress", completed: "Completed" } as const;

export default async function TrainingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ assignment?: string }>;
}) {
  const { actor, customer } = await loadCustomerPage(params);
  const [list, available] = await Promise.all([listAssignments(actor, customer.id), coursesForCustomer(actor, customer.id)]);
  const { assignment } = await searchParams;
  const selected = list.find((a) => a.id === assignment) ?? list[0];
  const progress = selected ? await assignmentProgress(actor, customer.id, selected.id) : [];
  const assigned = new Set(list.filter((a) => a.kind === "standard").map((a) => a.courseTitle));
  const unassigned = available.filter((c) => !assigned.has(c.title));

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <CustomerHeader id={customer.id} name={customer.name} active="/training" />

      {!emailConfigured() ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Email is not set up yet, so invitations and reminders cannot be sent. Use “Copy link” on the People page meanwhile.
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        {list.length === 0 ? <p className="text-sm text-muted">No courses assigned yet.</p> : null}
        {list.map((a) => {
          const pct = a.total ? Math.round((a.completed / a.total) * 100) : 0;
          return (
            <Link
              key={a.id}
              href={`/partner/customers/${customer.id}/training?assignment=${a.id}`}
              className={`rounded-xl border bg-surface p-5 ${selected?.id === a.id ? "border-accent" : "border-line"}`}
            >
              <div className="font-semibold">{a.courseTitle}</div>
              {a.kind === "follow_up" ? <div className="text-xs text-amber-800">Follow-up for people who clicked a simulation</div> : null}
              <div className="mt-1 text-sm text-muted">{a.dueOn ? `Due ${a.dueOn}` : "No due date"}</div>
              <div className="mt-3 h-2 rounded-full bg-chip">
                <div className="h-2 rounded-full bg-accent" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-2 text-sm">
                {a.completed} of {a.total} completed · {a.started} in progress
              </div>
            </Link>
          );
        })}
      </div>

      {selected ? (
        <section className="min-w-0 rounded-xl border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line p-5">
            <h2 className="text-base font-bold">{selected.courseTitle}</h2>
            <ActionForm action={emailAssignmentAction} submitLabel="Email everyone who hasn't finished" pendingLabel="Sending…" tone="secondary" className="flex flex-col items-end gap-2">
              <input type="hidden" name="customerId" value={customer.id} />
              <input type="hidden" name="assignmentId" value={selected.id} />
            </ActionForm>
          </div>
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="whitespace-nowrap px-5 py-3 font-medium">Name</th>
                <th className="whitespace-nowrap px-5 py-3 font-medium">Department</th>
                <th className="whitespace-nowrap px-5 py-3 font-medium">Status</th>
                <th className="whitespace-nowrap px-5 py-3 font-medium">Score</th>
                <th className="whitespace-nowrap px-5 py-3 font-medium">Last emailed</th>
                <th className="whitespace-nowrap px-5 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {progress.map((p) => (
                <tr key={p.enrolmentId} className="border-b border-line last:border-b-0">
                  <td className="px-5 py-3 font-semibold">{p.name}</td>
                  <td className="px-5 py-3 text-muted">{p.department || "—"}</td>
                  <td className="px-5 py-3">{statusLabel[p.status]}</td>
                  <td className="px-5 py-3">{p.bestScore !== null ? `${p.bestScore}%` : "—"}</td>
                  <td className="px-5 py-3 text-muted">{p.lastRemindedAt ? p.lastRemindedAt.toLocaleDateString("en-GB") : "—"}</td>
                  <td className="px-5 py-3">
                    {p.status === "completed" ? (
                      <Link href={`/partner/customers/${customer.id}/certificates/${p.enrolmentId}`} className="text-accent hover:underline">
                        Certificate
                      </Link>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
      ) : null}

      <section className="max-w-xl rounded-xl border border-line bg-surface p-6">
        <h2 className="text-base font-bold">Assign a course</h2>
        <p className="mt-1 text-sm text-muted">Everyone active at {customer.name} is enrolled, and so is anyone added later.</p>
        {unassigned.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Every available course is already assigned.</p>
        ) : (
          <div className="mt-4">
            <ActionForm action={createAssignmentAction} submitLabel="Assign" pendingLabel="Assigning…">
              <input type="hidden" name="customerId" value={customer.id} />
              <label className={labelClass}>
                Course
                <select name="courseId" required className={fieldClass} defaultValue="">
                  <option value="" disabled>
                    Choose a course
                  </option>
                  {unassigned.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Due date (optional)
                <input type="date" name="dueOn" className={fieldClass} />
              </label>
            </ActionForm>
          </div>
        )}
      </section>
    </div>
  );
}
