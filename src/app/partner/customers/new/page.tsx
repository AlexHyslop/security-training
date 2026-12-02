import Link from "next/link";
import { createCustomerAction } from "@/app/partner/actions";
import { ActionForm, fieldClass, labelClass } from "@/components/action-form";
import { requireActor } from "@/lib/session";
import { listProgrammes } from "@/lib/programmes";
import { possibleParents } from "@/lib/tenants";

export default async function NewCustomerPage() {
  const actor = await requireActor();
  const [parents, programmes] = await Promise.all([possibleParents(actor, "customer"), listProgrammes(actor)]);

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <div>
        <Link href="/partner/customers" className="text-sm text-muted hover:underline">
          ← Customers
        </Link>
        <h1 className="mt-2 text-2xl font-light tracking-[-0.02em]">Add customer</h1>
      </div>

      {parents.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-5 text-sm text-muted">
          Customers sit under an MSP. Add an MSP on the Partners page first.
        </p>
      ) : (
        <div className="rounded-xl border border-line bg-surface p-6">
          <ActionForm action={createCustomerAction} submitLabel="Add customer" pendingLabel="Adding…">
            <label className={labelClass}>
              Customer name
              <input name="name" required minLength={2} maxLength={120} className={fieldClass} />
            </label>
            {parents.length === 1 ? (
              <input type="hidden" name="parentId" value={parents[0]!.id} />
            ) : (
              <label className={labelClass}>
                MSP
                <select name="parentId" required className={fieldClass} defaultValue="">
                  <option value="" disabled>
                    Choose an MSP
                  </option>
                  {parents.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className={labelClass}>
              Licence
              <select name="licence" required className={fieldClass} defaultValue="trial30">
                <option value="trial30">Trial, 30 days</option>
                <option value="trial14">Trial, 14 days</option>
                <option value="nfr">NFR (not for resale)</option>
                <option value="paid">Paid</option>
              </select>
            </label>
            <label className={labelClass}>
              Programme
              <select name="programmeId" className={fieldClass} defaultValue={programmes[0]?.id ?? ""}>
                <option value="">None for now</option>
                {programmes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <span className="text-xs font-normal text-muted">
                Starts today. Next: import their people on the People tab; they are enrolled automatically.
              </span>
            </label>
          </ActionForm>
        </div>
      )}
    </div>
  );
}
