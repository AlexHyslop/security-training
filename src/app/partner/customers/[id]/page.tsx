import { notFound } from "next/navigation";
import { setLicenceAction } from "@/app/partner/actions";
import { ActionForm, fieldClass, labelClass } from "@/components/action-form";
import { CustomerHeader } from "@/components/customer-tabs";
import { daysUntil } from "@/lib/customers";
import { requireActor } from "@/lib/session";
import { getCustomer, recentAudit } from "@/lib/tenants";
import { parseId, UserError } from "@/lib/validation";

const licenceLabel = { trial: "Trial", nfr: "NFR", paid: "Paid", suspended: "Suspended" } as const;

const actionLabel: Record<string, string> = {
  "tenant.created": "Customer created",
  "licence.changed": "Licence changed",
  "learner.added": "Person added",
  "learners.imported": "People imported",
  "learner.archived": "Person archived",
  "learner.restored": "Person restored",
  "learner.link_issued": "Personal link created",
  "assignment.created": "Course assigned",
  "assignment.emailed": "Course emailed",
  "training.completed": "Course completed",
};

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor();
  let id: string;
  try {
    id = parseId((await params).id, "customer");
  } catch (error) {
    if (error instanceof UserError) notFound();
    throw error;
  }

  const customer = await getCustomer(actor, id);
  if (!customer) notFound();
  const history = await recentAudit(actor, customer.id);

  const trialDays =
    customer.licence === "trial" && customer.licenceEndsOn ? daysUntil(customer.licenceEndsOn) : null;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <CustomerHeader id={customer.id} name={customer.name} active="" />
        <p className="mt-3 text-sm text-muted">
          {customer.partnerName ? `Managed by ${customer.partnerName}. ` : ""}
          Added {customer.createdAt.toLocaleDateString("en-GB")}.
        </p>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6">
        <h2 className="text-base font-bold">Training licence</h2>
        <p className="mt-1 text-sm text-muted">
          {customer.licence ? licenceLabel[customer.licence] : "No licence"}
          {trialDays !== null ? (trialDays >= 0 ? ` · ${trialDays} days left` : " · trial ended") : ""}
          {customer.licenceStartsOn ? ` · since ${customer.licenceStartsOn}` : ""}
        </p>
        {customer.id !== actor.tenantId ? (
          <div className="mt-4">
            <ActionForm action={setLicenceAction} submitLabel="Change licence" className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="customerId" value={customer.id} />
              <label className={labelClass}>
                New licence
                <select name="licence" required className={fieldClass} defaultValue="">
                  <option value="" disabled>
                    Choose
                  </option>
                  <option value="trial30">Trial, 30 days from today</option>
                  <option value="trial14">Trial, 14 days from today</option>
                  <option value="nfr">NFR</option>
                  <option value="paid">Paid</option>
                  <option value="suspended">Suspended</option>
                </select>
              </label>
            </ActionForm>
          </div>
        ) : null}
      </section>

      <section className="rounded-xl border border-line bg-surface p-6">
        <h2 className="text-base font-bold">History</h2>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No changes recorded yet.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex justify-between gap-4">
                <span>
                  {actionLabel[h.action] ?? h.action}
                  {h.action === "licence.changed" && h.detail && typeof h.detail === "object"
                    ? ` to ${String((h.detail as { to?: unknown }).to ?? "")}`
                    : ""}
                  {h.actorName ? <span className="text-muted"> by {h.actorName}</span> : null}
                </span>
                <span className="shrink-0 text-muted">
                  {h.createdAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
