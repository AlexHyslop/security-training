import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getAuth } from "@/lib/auth";
import { type Actor, resolveActor } from "@/lib/tenancy";

export type SignedInActor = Actor & { email: string; name: string };

const getSession = cache(async () =>
  getAuth().api.getSession({ headers: await headers() }),
);

/** The signed-in admin, or null. Cached for the length of one request. */
export const getActor = cache(async (): Promise<SignedInActor | null> => {
  const session = await getSession();
  if (!session) return null;
  const actor = await resolveActor(session.user.id);
  if (!actor) return null;
  return { ...actor, email: session.user.email, name: session.user.name };
});

/**
 * Call at the top of every console layout AND every page and server action.
 * Layouts alone are not enough: Next.js can render a page without re-running its
 * layout, and server actions are separate endpoints.
 */
export async function requireActor(): Promise<SignedInActor> {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const actor = await getActor();
  if (!actor) redirect("/sign-in?error=no-access");
  return actor;
}
