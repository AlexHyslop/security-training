import Link from "next/link";
import { notFound } from "next/navigation";
import { applyProgrammeAction } from "@/app/partner/actions";
import { ActionForm, fieldClass, labelClass } from "@/components/action-form";
import { YearGrid } from "@/components/year-grid";
import { customersForProgramme, listProgrammes } from "@/lib/programmes";
import { requireActor } from "@/lib/session";

export default async function ApplyProgrammePage({ params }: { params: Promise<{ programmeId: string }> }) {
  const actor = await requireActor();
  const { programmeId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(programmeId)) notFound();
  const programme = (await listProgrammes(actor)).find((p) => p.id === programmeId);
  if (!programme) notFound();
  const customers = await customersForProgramme(actor, programmeId);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div>
        <Link href="/partner/programmes" className="text-sm text-muted hover:underline">
          ← Programmes
        </Link>
        <h1 className="mt-2 text-2xl font-light tracking-[-0.02em]">{programme.name}</h1>
        <p className="text-sm text-muted">{programme.description}</p>
      </div>
      <YearGrid items={programme.items} />
      <section className="rounded-xl border border-line bg-surface p-6">
        <h2 className="text-base font-bold">Apply to customers</h2>
        <p className="mt-1 text-sm text-muted">
          Courses due in month 1 are assigned at once; the rest arrive in their month. Customers without an active
          licence are skipped.
        </p>
        <div className="mt-4">
          <ActionForm action={applyProgrammeAction} submitLabel="Apply programme" pendingLabel="Applying…">
            <input type="hidden" name="programmeId" value={programme.id} />
            <label className={labelClass}>
              Start date
              <input type="date" name="startsOn" defaultValue={today} className={`${fieldClass} w-48`} />
            </label>
            <fieldset className="grid gap-2 md:grid-cols-2">
              <legend className="mb-2 text-sm font-medium">Customers</legend>
              {customers.length === 0 ? <p className="text-sm text-muted">No customers can run this programme.</p> : null}
              {customers.map((c) => (
                <label key={c.id} className={`flex items-center gap-2 text-sm ${c.running ? "text-muted" : ""}`}>
                  <input type="checkbox" name="customerId" value={c.id} disabled={c.running} />
                  {c.name}
                  {c.running ? " (already running)" : ""}
                </label>
              ))}
            </fieldset>
          </ActionForm>
        </div>
      </section>
    </div>
  );
}
