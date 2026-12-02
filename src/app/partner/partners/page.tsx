import { notFound } from "next/navigation";
import { createPartnerAction, startViewAsAction } from "@/app/partner/actions";
import { ActionForm, fieldClass, labelClass } from "@/components/action-form";
import { requireActor } from "@/lib/session";
import { levelLabel, listPartners, possibleParents } from "@/lib/tenants";

export default async function PartnersPage() {
  const actor = await requireActor();
  if (actor.level !== "provider" && actor.level !== "distributor" && actor.level !== "platform") {
    notFound();
  }

  const [partners, mspParents, distributorParents] = await Promise.all([
    listPartners(actor),
    possibleParents(actor, "msp"),
    possibleParents(actor, "distributor"),
  ]);
  const canAddDistributor = distributorParents.length > 0;
  const parentOptions = [...new Map([...distributorParents, ...mspParents].map((p) => [p.id, p])).values()];

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-light tracking-[-0.02em]">Partners</h1>
        <p className="text-sm text-muted">Distributors and MSPs beneath {actor.tenantName}.</p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Partner</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Type</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Under</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Customers</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {partners.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-muted">
                  No partners yet.
                </td>
              </tr>
            ) : null}
            {partners.map((p) => (
              <tr key={p.id} className="border-b border-line last:border-b-0">
                <td className="px-5 py-3 font-semibold">{p.name}</td>
                <td className="px-5 py-3">
                  <span className="rounded-full bg-chip px-3 py-1 text-xs font-semibold">{levelLabel[p.level]}</span>
                </td>
                <td className="px-5 py-3 text-muted">{p.parentName ?? "—"}</td>
                <td className="px-5 py-3">{p.customers}</td>
                <td className="px-5 py-3">
                  {!actor.viewedFrom ? (
                    <ActionForm action={startViewAsAction} submitLabel="View as" pendingLabel="Opening…" tone="secondary" className="flex flex-col items-end gap-2">
                      <input type="hidden" name="tenantId" value={p.id} />
                    </ActionForm>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="max-w-xl rounded-xl border border-line bg-surface p-6">
        <h2 className="text-base font-bold">Add a partner</h2>
        <div className="mt-4">
          <ActionForm action={createPartnerAction} submitLabel="Add partner" pendingLabel="Adding…">
            <label className={labelClass}>
              Name
              <input name="name" required minLength={2} maxLength={120} className={fieldClass} />
            </label>
            <label className={labelClass}>
              Type
              <select name="level" required className={fieldClass} defaultValue="msp">
                <option value="msp">MSP</option>
                {canAddDistributor ? <option value="distributor">Distributor</option> : null}
              </select>
            </label>
            <label className={labelClass}>
              Sits under
              <select name="parentId" required className={fieldClass} defaultValue={actor.tenantId}>
                {parentOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({levelLabel[p.level]})
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs text-muted">
              Distributors sit under the provider. MSPs sit under the provider or a distributor.
            </p>
          </ActionForm>
        </div>
      </section>
    </div>
  );
}
