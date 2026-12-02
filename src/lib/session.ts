import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getAuth } from "@/lib/auth";
import { type Actor, resolveActor, type TenantLevel } from "@/lib/tenancy";

export type SignedInActor = Actor & {
  email: string;
  name: string;
  twoFactorEnabled: boolean;
};

/** Levels whose admins must use two-factor before they can do anything (also enforced in src/lib/auth.ts). */
export const twoFactorRequiredLevels: readonly TenantLevel[] = ["platform", "provider", "distributor"];

const getSession = cache(async () =>
  getAuth().api.getSession({ headers: await headers() }),
);

/** The signed-in admin, or null. Cached for the length of one request. */
export const getActor = cache(async (): Promise<SignedInActor | null> => {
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

export function mustSetUpTwoFactor(actor: SignedInActor): boolean {
  return twoFactorRequiredLevels.includes(actor.level) && !actor.twoFactorEnabled;
}

/**
 * Call at the top of every console layout AND every page and server action.
 * Layouts alone are not enough: Next.js can render a page without re-running its
 * layout, and server actions are separate endpoints.
 *
 * Admins at levels that require two-factor are sent to set it up before anything
 * else; only the account page (and the shell around it) passes allowWithoutTwoFactor.
 */
export async function requireActor(
  options: { allowWithoutTwoFactor?: boolean } = {},
): Promise<SignedInActor> {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const actor = await getActor();
  if (!actor) redirect("/sign-in?error=no-access");
  if (!options.allowWithoutTwoFactor && mustSetUpTwoFactor(actor)) {
    redirect("/partner/account?setup=two-factor");
  }
  return actor;
}
