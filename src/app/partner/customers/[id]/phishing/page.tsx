import Link from "next/link";
import { cancelCampaignAction, createCampaignAction, sendCampaignAction } from "@/app/partner/actions";
import { ActionForm, fieldClass, labelClass } from "@/components/action-form";
import { CustomerHeader } from "@/components/customer-tabs";
import { loadCustomerPage } from "@/lib/customer-page";
import { campaignRecipientsFor, departmentsFor, followUpCourses, listCampaigns, listTemplates } from "@/lib/phishing";
import { simulationDomain, simulationMailConfigured } from "@/lib/simulation-mail";

const statusLabel = { draft: "Draft", scheduled: "Scheduled", sending: "Sending", completed: "Sent", cancelled: "Cancelled" } as const;
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

export default async function PhishingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ campaign?: string }>;
}) {
  const { actor, customer } = await loadCustomerPage(params);
  const [list, templates, departments, courses] = await Promise.all([
    listCampaigns(actor, customer.id),
    listTemplates(actor),
    departmentsFor(actor, customer.id),
    followUpCourses(actor, customer.id),
  ]);
  const { campaign } = await searchParams;
  const selected = list.find((c) => c.id === campaign) ?? list[0];
  const recipients = selected ? await campaignRecipientsFor(actor, customer.id, selected.id) : [];
  const connected = simulationMailConfigured();
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <CustomerHeader id={customer.id} name={customer.name} active="/phishing" />

      <section className="rounded-xl border border-line bg-surface p-5 text-sm">
        <h2 className="font-bold">Delivery checklist</h2>
        <ul className="mt-2 flex flex-col gap-1">
          <li>
            {connected ? "✓" : "✗"} Simulation mail server {connected ? `connected (sending domain ${simulationDomain()})` : "not connected yet: campaigns can be scheduled but not sent"}
          </li>
          <li>
            ☐ Allow the simulation server&apos;s IP addresses and sending domain in {customer.name}&apos;s email filtering (see
            below), so simulations are not blocked, quarantined or have their links rewritten and pre-clicked.
          </li>
          <li>☐ Send a test campaign to one person first and check it arrives in the inbox.</li>
        </ul>
        <details className="mt-3">
          <summary className="cursor-pointer font-semibold text-accent">How to allow simulations</summary>
          <div className="mt-2 flex flex-col gap-2 text-muted">
            <p>
              These are the usual steps. Confirm the exact menus against each vendor&apos;s current documentation, as
              they change.
            </p>
            <p>
              <strong className="text-ink">Proofpoint Essentials:</strong> add the sending IPs and domain to the
              organisation&apos;s safe sender list, and exclude the simulation domain from URL Defense rewriting.
            </p>
            <p>
              <strong className="text-ink">Check Point Harmony Email:</strong> add an allow rule for the sending IPs and
              domain so phishing and link checks skip simulations.
            </p>
            <p>
              <strong className="text-ink">Microsoft 365:</strong> in Microsoft Defender, use the Advanced delivery
              policy for third-party phishing simulations: add the sending domain, sending IPs and the simulation URL
              domain, so Safe Links does not pre-click them.
            </p>
            <p>Even with these in place, scanner visits are filtered out: only a real person&apos;s interaction counts as a click.</p>
          </div>
        </details>
      </section>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Campaign</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Send on</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Status</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Sent</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Clicked</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Used the form</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Scanner only</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-muted">No campaigns yet.</td>
              </tr>
            ) : null}
            {list.map((c) => (
              <tr key={c.id} className={`border-b border-line last:border-b-0 ${selected?.id === c.id ? "bg-chip" : ""}`}>
                <td className="px-5 py-3">
                  <Link href={`/partner/customers/${customer.id}/phishing?campaign=${c.id}`} className="font-semibold hover:text-accent hover:underline">
                    {c.name}
                  </Link>
                  <div className="text-xs text-muted">
                    {c.template}
                    {c.department ? ` · ${c.department} only` : ""}
                  </div>
                </td>
                <td className="px-5 py-3">{c.sendOn}</td>
                <td className="px-5 py-3">{statusLabel[c.status]}</td>
                <td className="px-5 py-3">{c.sent}</td>
                <td className="px-5 py-3">
                  {c.clicked} ({pct(c.clicked, c.sent)})
                </td>
                <td className="px-5 py-3">{c.submitted}</td>
                <td className="px-5 py-3 text-muted">{c.scannerOnly}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected ? (
        <section className="rounded-xl border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line p-5">
            <h2 className="text-base font-bold">{selected.name}</h2>
            <div className="flex gap-2">
              {(selected.status === "scheduled" || selected.status === "sending") && connected ? (
                <ActionForm action={sendCampaignAction} submitLabel="Send now" pendingLabel="Sending…" className="flex flex-col items-end gap-2">
                  <input type="hidden" name="customerId" value={customer.id} />
                  <input type="hidden" name="campaignId" value={selected.id} />
                </ActionForm>
              ) : null}
              {selected.status === "scheduled" || selected.status === "sending" || selected.status === "draft" ? (
                <ActionForm action={cancelCampaignAction} submitLabel="Cancel" pendingLabel="Cancelling…" tone="secondary" className="flex flex-col items-end gap-2">
                  <input type="hidden" name="customerId" value={customer.id} />
                  <input type="hidden" name="campaignId" value={selected.id} />
                </ActionForm>
              ) : null}
            </div>
          </div>
          {recipients.length === 0 ? (
            <p className="p-5 text-sm text-muted">Not sent yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className="whitespace-nowrap px-5 py-3 font-medium">Name</th>
                  <th className="whitespace-nowrap px-5 py-3 font-medium">Department</th>
                  <th className="whitespace-nowrap px-5 py-3 font-medium">Result</th>
                </tr>
              </thead>
              <tbody>
                {recipients.map((r, i) => (
                  <tr key={i} className="border-b border-line last:border-b-0">
                    <td className="px-5 py-3 font-semibold">{r.name}</td>
                    <td className="px-5 py-3 text-muted">{r.department || "—"}</td>
                    <td className="px-5 py-3">
                      {r.submittedAt
                        ? "Clicked and used the form"
                        : r.clickedAt
                          ? "Clicked"
                          : r.sentAt
                            ? r.scannerVisits > 0
                              ? "Not clicked (link checked by a mail scanner)"
                              : "Not clicked"
                            : "Not sent"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : null}

      <section className="max-w-xl rounded-xl border border-line bg-surface p-6">
        <h2 className="text-base font-bold">New campaign</h2>
        <p className="mt-1 text-sm text-muted">
          Goes to everyone active at {customer.name} (or one department) on the chosen day. People who click can be
          put on a follow-up course automatically.
        </p>
        <div className="mt-4">
          <ActionForm action={createCampaignAction} submitLabel="Schedule campaign" pendingLabel="Scheduling…">
            <input type="hidden" name="customerId" value={customer.id} />
            <label className={labelClass}>
              Name
              <input name="name" required minLength={2} maxLength={120} defaultValue={`${new Date().toLocaleDateString("en-GB", { month: "long" })} simulation`} className={fieldClass} />
            </label>
            <label className={labelClass}>
              Template
              <select name="templateId" required className={fieldClass} defaultValue="">
                <option value="" disabled>
                  Choose a template
                </option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} (level {t.difficulty})
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Who
              <select name="department" className={fieldClass} defaultValue="">
                <option value="">Everyone</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d} only
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Send on
              <input type="date" name="sendOn" defaultValue={today} className={`${fieldClass} w-48`} />
            </label>
            <label className={labelClass}>
              Follow-up course for people who click
              <select name="followUpCourseId" className={fieldClass} defaultValue={courses[0]?.id ?? ""}>
                <option value="">None</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </label>
          </ActionForm>
        </div>
      </section>
    </div>
  );
}
