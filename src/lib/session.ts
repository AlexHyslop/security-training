import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getAuth } from "@/lib/auth";
import { type Actor, resolveActor, type TenantLevel, viewAsActor } from "@/lib/tenancy";

export type SignedInActor = Actor & {
  email: string;
  name: string;
  twoFactorEnabled: boolean;
};

export const VIEW_AS_COOKIE = "view_as";

/** Levels whose admins must use two-factor before they can do anything (also enforced in src/lib/auth.ts). */
export const twoFactorRequiredLevels: readonly TenantLevel[] = ["platform", "provider", "distributor"];

const getSession = cache(async () =>
  getAuth().api.getSession({ headers: await headers() }),
);

/** The signed-in admin as themselves, ignoring "view as". Cached for one request. */
export const getRealActor = cache(async (): Promise<SignedInActor | null> => {
  const session = await getSession();
  if (!session) return null;
  const actor = await resolveActor(session.user.id);
  if (!actor) return null;
  return {
    ...actor,
    email: session.user.email,
    name: session.user.name,
    twoFactorEnabled: Boolean(session.user.twoFactorEnabled),
  };
});

/**
 * The signed-in admin, or null. While "view as" is on, this is the viewed tenant, with
 * viewedFrom set. The cookie is only honoured for a distributor or MSP strictly beneath
 * the real tenant and is re-checked on every request, so a stale or edited cookie is
 * simply ignored.
 */
export const getActor = cache(async (): Promise<SignedInActor | null> => {
  const real = await getRealActor();
  if (!real) return null;
  const viewAs = (await cookies()).get(VIEW_AS_COOKIE)?.value;
  if (!viewAs || !/^[0-9a-f-]{36}$/.test(viewAs)) return real;
  const viewed = await viewAsActor(real, viewAs);
  return viewed ? { ...real, ...viewed } : real;
});

export function mustSetUpTwoFactor(actor: SignedInActor): boolean {
  if (actor.twoFactorEnabled) return false;
  // Only higher levels can view as, so viewing as always counts as a required level.
  return Boolean(actor.viewedFrom) || twoFactorRequiredLevels.includes(actor.level);
}

/**
 * Call at the top of every console layout AND every page and server action.
 * Layouts alone are not enough: Next.js can render a page without re-running its
 * layout, and server actions are separate endpoints.
 *
 * Admins at levels that require two-factor are sent to set it up before anything
 * else; only the account page (and the shell around it) passes allowWithoutTwoFactor.
 * `real: true` ignores "view as" (for starting and stopping it).
 */
export async function requireActor(
  options: { allowWithoutTwoFactor?: boolean; real?: boolean } = {},
): Promise<SignedInActor> {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const actor = options.real ? await getRealActor() : await getActor();
  if (!actor) redirect("/sign-in?error=no-access");
  if (!options.allowWithoutTwoFactor && mustSetUpTwoFactor(actor)) {
    redirect("/partner/account?setup=two-factor");
  }
  return actor;
}
