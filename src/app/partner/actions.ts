"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { inheritAccent, setAccent } from "@/lib/branding";
import {
  createInvitation,
  type MemberRole,
  memberRoles,
  parseEmail,
  revokeInvitation,
} from "@/lib/invitations";
import { requireActor } from "@/lib/session";
import { assertCanAccessTenant, type TenantLevel } from "@/lib/tenancy";
import { createTenant, type LicenceChoice, licenceChoices, setLicence } from "@/lib/tenants";
import {
  type FormState,
  parseChoice,
  parseId,
  parseName,
  text,
  toFormError,
  UserError,
} from "@/lib/validation";

/*
 * Every action: requireActor() first, validate all input, check the target is inside
 * the actor's subtree, then call src/lib (which re-checks and writes the audit entry).
 */

export async function createCustomerAction(_state: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  let id: string;
  try {
    const parentId = parseId(text(form, "parentId"), "partner");
    await assertCanAccessTenant(actor, parentId);
    id = await createTenant(actor, {
      parentId,
      level: "customer",
      name: parseName(text(form, "name")),
      licence: parseChoice<LicenceChoice>(
        text(form, "licence"),
        licenceChoices.filter((c) => c !== "suspended"),
        "licence",
      ),
    });
  } catch (error) {
    return toFormError(error);
  }
  revalidatePath("/partner", "layout");
  redirect(`/partner/customers/${id}`);
}

export async function createPartnerAction(_state: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  try {
    const parentId = parseId(text(form, "parentId"), "parent organisation");
    await assertCanAccessTenant(actor, parentId);
    const level = parseChoice<TenantLevel>(text(form, "level"), ["distributor", "msp"], "partner type");
    await createTenant(actor, { parentId, level, name: parseName(text(form, "name")) });
  } catch (error) {
    return toFormError(error);
  }
  revalidatePath("/partner", "layout");
  return { ok: "Partner added." };
}

export async function setLicenceAction(_state: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  try {
    const customerId = parseId(text(form, "customerId"), "customer");
    await assertCanAccessTenant(actor, customerId);
    await setLicence(
      actor,
      customerId,
      parseChoice<LicenceChoice>(text(form, "licence"), licenceChoices, "licence"),
    );
  } catch (error) {
    return toFormError(error);
  }
  revalidatePath("/partner", "layout");
  return { ok: "Licence updated." };
}

export async function setAccentAction(_state: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  try {
    if (actor.level === "customer") throw new UserError("Branding is managed by your provider.");
    await setAccent(actor, text(form, "accent"), text(form, "lock") === "on");
  } catch (error) {
    return toFormError(error);
  }
  revalidatePath("/partner", "layout");
  return { ok: "Brand colour saved." };
}

export async function inheritAccentAction(_state: FormState): Promise<FormState> {
  const actor = await requireActor();
  try {
    await inheritAccent(actor);
  } catch (error) {
    return toFormError(error);
  }
  revalidatePath("/partner", "layout");
  return { ok: "Now using the inherited colour." };
}

/* ---------- Team and invitations ---------- */

export async function inviteAction(_state: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  try {
    const tenantId = parseId(text(form, "tenantId"), "organisation");
    await assertCanAccessTenant(actor, tenantId);
    const { link, expiresAt } = await createInvitation(actor, {
      tenantId,
      email: parseEmail(text(form, "email")),
      role: parseChoice<MemberRole>(text(form, "role"), memberRoles, "role"),
    });
    revalidatePath("/partner/team");
    return {
      ok: `Invitation created. Send this link to them yourself; it works once and expires on ${expiresAt.toLocaleDateString("en-GB")}. It will not be shown again.`,
      link,
    };
  } catch (error) {
    return toFormError(error);
  }
}

export async function revokeInvitationAction(_state: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  try {
    await revokeInvitation(actor, parseId(text(form, "invitationId"), "invitation"));
  } catch (error) {
    return toFormError(error);
  }
  revalidatePath("/partner/team");
  return { ok: "Invitation withdrawn." };
}
