import { mustSetUpTwoFactor, requireActor, twoFactorRequiredLevels } from "@/lib/session";
import { TwoFactorPanel } from "./two-factor-panel";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ setup?: string; done?: string }>;
}) {
  // The one console page available before two-factor is set up.
  const actor = await requireActor({ allowWithoutTwoFactor: true });
  const { done } = await searchParams;
  const required = twoFactorRequiredLevels.includes(actor.level);

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-light tracking-[-0.02em]">Your account</h1>
        <p className="text-sm text-muted">
          {actor.name} · {actor.email} · {actor.tenantName}
        </p>
      </div>

      {mustSetUpTwoFactor(actor) ? (
        <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Two-factor sign-in is required for {actor.tenantName}. Set it up below to continue.
        </p>
      ) : null}
      {done === "two-factor" ? (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Two-factor is on. From now on you will be asked for a code when you sign in.
        </p>
      ) : null}

      <section className="rounded-xl border border-line bg-surface p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Two-factor sign-in</h2>
          <span
            className={
              actor.twoFactorEnabled
                ? "rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800"
                : "rounded-full bg-chip px-3 py-1 text-xs font-semibold"
            }
          >
            {actor.twoFactorEnabled ? "On" : "Off"}
          </span>
        </div>
        <div className="mt-4">
          <TwoFactorPanel enabled={actor.twoFactorEnabled} canDisable={!required} />
        </div>
      </section>
    </div>
  );
}
