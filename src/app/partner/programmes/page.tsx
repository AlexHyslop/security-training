import Link from "next/link";
import { createProgrammeAction } from "@/app/partner/actions";
import { ActionForm, fieldClass, labelClass } from "@/components/action-form";
import { YearGrid } from "@/components/year-grid";
import { coursesForOwner, listProgrammes } from "@/lib/programmes";
import { requireActor } from "@/lib/session";

export default async function ProgrammesPage() {
  const actor = await requireActor();
  const [list, available] = await Promise.all([listProgrammes(actor), coursesForOwner(actor)]);

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-light tracking-[-0.02em]">Programmes</h1>
        <p className="text-sm text-muted">
          A year of training. Apply one to many customers at once; each course is assigned when its month arrives.
        </p>
      </div>
      {list.map((p) => (
        <section key={p.id} className="rounded-xl border border-line bg-surface p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-bold">{p.name}</h2>
              <p className="text-sm text-muted">
                {p.description} From {p.ownerName}. Running at {p.customers} {p.customers === 1 ? "customer" : "customers"}.
              </p>
            </div>
            <Link
              href={`/partner/programmes/${p.id}`}
              className="inline-flex h-10 shrink-0 items-center chamfer-sm bg-accent px-5 text-sm font-semibold text-white"
            >
              Apply to customers
            </Link>
          </div>
          <div className="mt-4">
            <YearGrid items={p.items} />
          </div>
        </section>
      ))}

      <section className="rounded-xl border border-line bg-surface p-6">
        <h2 className="text-base font-bold">New programme</h2>
        <p className="mt-1 text-sm text-muted">Owned by {actor.tenantName}, and available to everything beneath it.</p>
        <div className="mt-4">
          <ActionForm action={createProgrammeAction} submitLabel="Create programme" pendingLabel="Creating…">
            <label className={labelClass}>
              Name
              <input name="name" required minLength={2} maxLength={120} className={fieldClass} />
            </label>
            <label className={labelClass}>
              Description
              <input name="description" maxLength={300} className={fieldClass} />
            </label>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium">Courses and the month each one starts</legend>
              {available.map((c) => (
                <label key={c.id} className="flex items-center justify-between gap-4 rounded-lg border border-line px-3 py-2 text-sm">
                  {c.title}
                  <select name={`month:${c.id}`} defaultValue="" className="h-9 rounded-lg border border-line bg-surface px-2">
                    <option value="">Not included</option>
                    {Array.from({ length: 12 }, (_, m) => (
                      <option key={m} value={m}>
                        Month {m + 1}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </fieldset>
          </ActionForm>
        </div>
      </section>
    </div>
  );
}
