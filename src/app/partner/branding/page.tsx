import { inheritAccentAction, setAccentAction } from "@/app/partner/actions";
import { ActionForm, labelClass } from "@/components/action-form";
import { resolveAccent } from "@/lib/branding";
import { requireActor } from "@/lib/session";

export default async function BrandingPage() {
  const actor = await requireActor();
  const accent = await resolveAccent(actor);

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-light tracking-[-0.02em]">Branding</h1>
        <p className="text-sm text-muted">
          Set here, the colour applies to {actor.tenantName} and everything beneath it, unless
          a level below sets its own. Lock it to stop levels below changing it.
        </p>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6">
        <div className="flex items-center gap-3">
          <span className="h-10 w-10 rounded-lg border border-line" style={{ backgroundColor: accent.value }} />
          <div className="text-sm">
            <div className="font-semibold">{accent.value}</div>
            <div className="text-muted">
              {accent.sourceIsSelf
                ? accent.lockedHere
                  ? "Set here and locked for everything beneath"
                  : "Set here"
                : accent.sourceName
                  ? `Inherited from ${accent.sourceName}${accent.lockedAbove ? " (locked)" : ""}`
                  : "Default colour"}
            </div>
          </div>
        </div>

        {accent.lockedAbove ? (
          <p className="mt-4 text-sm text-muted">
            {accent.sourceName} has locked the brand colour, so it cannot be changed here.
          </p>
        ) : (
          <div className="mt-6 flex flex-col gap-4">
            <ActionForm action={setAccentAction} submitLabel="Save colour">
              <label className={labelClass}>
                Brand colour
                <input
                  type="color"
                  name="accent"
                  defaultValue={accent.value}
                  className="h-11 w-24 cursor-pointer rounded-lg border border-line bg-surface p-1"
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="lock" defaultChecked={accent.lockedHere} />
                Lock for everything beneath {actor.tenantName}
              </label>
            </ActionForm>
            {accent.sourceIsSelf ? (
              <ActionForm action={inheritAccentAction} submitLabel="Use the inherited colour instead" tone="secondary" />
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
