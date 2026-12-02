import { addLearnerAction, importLearnersAction, learnerLinkAction, setLearnerStatusAction } from "@/app/partner/actions";
import { ActionForm, fieldClass, labelClass } from "@/components/action-form";
import { CustomerHeader } from "@/components/customer-tabs";
import { loadCustomerPage } from "@/lib/customer-page";
import { listLearners } from "@/lib/training";

export default async function PeoplePage({ params }: { params: Promise<{ id: string }> }) {
  const { actor, customer } = await loadCustomerPage(params);
  const people = await listLearners(actor, customer.id);
  const active = people.filter((p) => p.status === "active");

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <CustomerHeader id={customer.id} name={customer.name} active="/people" />
      <p className="text-sm text-muted">
        {active.length} active {active.length === 1 ? "person" : "people"}. People take training through a personal
        link; they do not need an account.
      </p>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Name</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Email</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Department</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Courses done</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {people.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-muted">No people yet. Import a CSV below.</td>
              </tr>
            ) : null}
            {people.map((p) => (
              <tr key={p.id} className={`border-b border-line align-top last:border-b-0 ${p.status === "archived" ? "text-muted" : ""}`}>
                <td className="px-5 py-3 font-semibold">
                  {p.name}
                  {p.status === "archived" ? <span className="ml-2 rounded-full bg-chip px-2 py-0.5 text-xs">Archived</span> : null}
                </td>
                <td className="px-5 py-3">{p.email}</td>
                <td className="px-5 py-3">{p.department || "—"}</td>
                <td className="px-5 py-3">
                  {p.completed} of {p.assigned}
                </td>
                <td className="px-5 py-3">
                  <div className="flex flex-col items-end gap-2">
                    {p.status === "active" ? (
                      <ActionForm action={learnerLinkAction} submitLabel="Copy link" pendingLabel="Creating…" tone="secondary" className="flex w-56 flex-col items-end gap-2 sm:w-80">
                        <input type="hidden" name="customerId" value={customer.id} />
                        <input type="hidden" name="learnerId" value={p.id} />
                      </ActionForm>
                    ) : null}
                    <ActionForm action={setLearnerStatusAction} submitLabel={p.status === "active" ? "Archive" : "Restore"} pendingLabel="Saving…" tone="secondary" className="flex flex-col items-end gap-2">
                      <input type="hidden" name="customerId" value={customer.id} />
                      <input type="hidden" name="learnerId" value={p.id} />
                      <input type="hidden" name="status" value={p.status === "active" ? "archived" : "active"} />
                    </ActionForm>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-6">
          <h2 className="text-base font-bold">Import from CSV</h2>
          <p className="mt-1 text-sm text-muted">
            A header row with an <code>email</code> column; <code>name</code> (or first and last name) and{" "}
            <code>department</code> are optional. Existing people are updated. Up to 2,000 rows.
          </p>
          <div className="mt-4">
            <ActionForm action={importLearnersAction} submitLabel="Import" pendingLabel="Importing…">
              <input type="hidden" name="customerId" value={customer.id} />
              <label className={labelClass}>
                CSV file
                <input type="file" name="file" accept=".csv,text/csv" className="text-sm" />
              </label>
              <label className={labelClass}>
                Or paste rows
                <textarea name="csv" rows={4} maxLength={1_000_000} placeholder={"email,name,department\njo@example.com,Jo Bloggs,Sales"} className="rounded-lg border border-line bg-surface p-3 font-mono text-xs" />
              </label>
            </ActionForm>
          </div>
        </section>
        <section className="rounded-xl border border-line bg-surface p-6">
          <h2 className="text-base font-bold">Add one person</h2>
          <div className="mt-4">
            <ActionForm action={addLearnerAction} submitLabel="Add person" pendingLabel="Adding…">
              <input type="hidden" name="customerId" value={customer.id} />
              <label className={labelClass}>
                Email address
                <input name="email" type="email" required maxLength={254} className={fieldClass} />
              </label>
              <label className={labelClass}>
                Name
                <input name="name" maxLength={120} className={fieldClass} />
              </label>
              <label className={labelClass}>
                Department
                <input name="department" maxLength={80} className={fieldClass} />
              </label>
            </ActionForm>
          </div>
        </section>
      </div>
      <p className="text-xs text-muted">Signed in as {actor.email}.</p>
    </div>
  );
}
