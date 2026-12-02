"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { inheritAccent, setAccent } from "@/lib/branding";
import {
  createInvitation,
  type MemberRole,
  memberRoles,
  parseEmail,
  removeMember,
  revokeInvitation,
} from "@/lib/invitations";
import { recordAudit } from "@/lib/audit";
import { cancelCampaign, createCampaign, sendCampaignNow } from "@/lib/phishing";
import { applyProgramme, createProgramme, parseStartDate } from "@/lib/programmes";
import { requireActor, VIEW_AS_COOKIE } from "@/lib/session";
import {
  addLearner,
  createAssignment,
  emailAssignment,
  importLearners,
  issueLearnerLink,
  parseDueDate,
  setLearnerStatus,
} from "@/lib/training";
import { assertCanAccessTenant, type TenantLevel, viewAsActor, withTenant } from "@/lib/tenancy";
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
    const programmeId = text(form, "programmeId");
    if (programmeId) {
      await applyProgramme(actor, parseId(programmeId, "programme"), [id], new Date().toISOString().slice(0, 10));
    }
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
    const { link, expiresAt, emailed } = await createInvitation(actor, {
      tenantId,
      email: parseEmail(text(form, "email")),
      role: parseChoice<MemberRole>(text(form, "role"), memberRoles, "role"),
    });
    revalidatePath("/partner/team");
    return {
      ok: emailed
        ? `Invitation emailed. The link below is a copy; it works once and expires on ${expiresAt.toLocaleDateString("en-GB")}.`
        : `Invitation created. Send this link to them yourself; it works once and expires on ${expiresAt.toLocaleDateString("en-GB")}. It will not be shown again.`,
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

/* ---------- Training ---------- */

async function customerFrom(form: FormData) {
  const actor = await requireActor();
  const customerId = parseId(text(form, "customerId"), "customer");
  await assertCanAccessTenant(actor, customerId);
  return { actor, customerId };
}

export async function addLearnerAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const { actor, customerId } = await customerFrom(form);
    await addLearner(actor, customerId, {
      email: text(form, "email"),
      name: text(form, "name"),
      department: text(form, "department"),
    });
    revalidatePath(`/partner/customers/${customerId}`, "layout");
    return { ok: "Person added." };
  } catch (error) {
    return toFormError(error);
  }
}

export async function importLearnersAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const { actor, customerId } = await customerFrom(form);
    const file = form.get("file");
    let csv = text(form, "csv");
    if (file instanceof File && file.size > 0) {
      if (file.size > 1_000_000) throw new UserError("That file is too large (1 MB at most).");
      csv = await file.text();
    }
    if (!csv.trim()) throw new UserError("Choose a CSV file or paste the rows.");
    const result = await importLearners(actor, customerId, csv);
    revalidatePath(`/partner/customers/${customerId}`, "layout");
    const problems = result.problems.length ? ` Skipped: ${result.problems.join("; ")}.` : "";
    return { ok: `${result.added} added, ${result.updated} updated.${problems}` };
  } catch (error) {
    return toFormError(error);
  }
}

export async function setLearnerStatusAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const { actor, customerId } = await customerFrom(form);
    const status = parseChoice(text(form, "status"), ["active", "archived"] as const, "status");
    await setLearnerStatus(actor, customerId, parseId(text(form, "learnerId"), "person"), status);
    revalidatePath(`/partner/customers/${customerId}`, "layout");
    return { ok: status === "archived" ? "Archived; their links no longer work." : "Restored." };
  } catch (error) {
    return toFormError(error);
  }
}

export async function learnerLinkAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const { actor, customerId } = await customerFrom(form);
    const link = await issueLearnerLink(actor, customerId, parseId(text(form, "learnerId"), "person"));
    return { ok: "Personal link, valid for 30 days. Send it only to this person.", link };
  } catch (error) {
    return toFormError(error);
  }
}

export async function createAssignmentAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const { actor, customerId } = await customerFrom(form);
    await createAssignment(
      actor,
      customerId,
      parseId(text(form, "courseId"), "course"),
      parseDueDate(text(form, "dueOn")),
    );
    revalidatePath(`/partner/customers/${customerId}`, "layout");
    return { ok: "Course assigned to everyone at this customer." };
  } catch (error) {
    return toFormError(error);
  }
}

export async function emailAssignmentAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const { actor, customerId } = await customerFrom(form);
    const { sent, skipped } = await emailAssignment(actor, customerId, parseId(text(form, "assignmentId"), "assignment"));
    revalidatePath(`/partner/customers/${customerId}`, "layout");
    if (skipped) {
      return { error: "Email is not set up yet. Until it is, use “Copy link” on the People page." };
    }
    return { ok: sent === 0 ? "Everyone has finished; nobody to email." : `Emailed ${sent} ${sent === 1 ? "person" : "people"}.` };
  } catch (error) {
    return toFormError(error);
  }
}

/* ---------- View as ---------- */

export async function startViewAsAction(_state: FormState, form: FormData): Promise<FormState> {
  const real = await requireActor({ real: true });
  let tenantId: string;
  try {
    tenantId = parseId(text(form, "tenantId"), "partner");
    const viewed = await viewAsActor(real, tenantId);
    if (!viewed) throw new UserError("You can only view as a distributor or MSP beneath you.");
    await withTenant(real.tenantId, (tx) => recordAudit(tx, real, tenantId, "view_as.started", { as: viewed.tenantName }));
  } catch (error) {
    return toFormError(error);
  }
  (await cookies()).set(VIEW_AS_COOKIE, tenantId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/partner",
    maxAge: 60 * 60 * 4,
  });
  revalidatePath("/partner", "layout");
  redirect("/partner");
}

export async function stopViewAsAction(): Promise<void> {
  const actor = await requireActor({ allowWithoutTwoFactor: true });
  const real = await requireActor({ real: true, allowWithoutTwoFactor: true });
  if (actor.viewedFrom) {
    await withTenant(real.tenantId, (tx) =>
      recordAudit(tx, real, actor.tenantId, "view_as.ended", { as: actor.tenantName }),
    );
  }
  (await cookies()).delete({ name: VIEW_AS_COOKIE, path: "/partner" });
  revalidatePath("/partner", "layout");
  redirect("/partner/partners");
}

/* ---------- Programmes ---------- */

export async function applyProgrammeAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const actor = await requireActor();
    const programmeId = parseId(text(form, "programmeId"), "programme");
    const ids = [...new Set(form.getAll("customerId").map((v) => parseId(String(v), "customer")))];
    for (const id of ids) await assertCanAccessTenant(actor, id);
    const { applied, skipped, assigned } = await applyProgramme(actor, programmeId, ids, parseStartDate(text(form, "startsOn")));
    revalidatePath("/partner", "layout");
    const extra = skipped.length ? ` Skipped: ${skipped.join(", ")}.` : "";
    return { ok: `Applied to ${applied} ${applied === 1 ? "customer" : "customers"}; ${assigned} courses assigned now.${extra}` };
  } catch (error) {
    return toFormError(error);
  }
}

export async function createProgrammeAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const actor = await requireActor();
    const items: { courseId: string; monthOffset: number }[] = [];
    for (const [key, value] of form.entries()) {
      if (key.startsWith("month:") && typeof value === "string" && value !== "") {
        items.push({ courseId: parseId(key.slice(6), "course"), monthOffset: Number.parseInt(value, 10) });
      }
    }
    const description = text(form, "description").replace(/\s+/g, " ").trim().slice(0, 300);
    await createProgramme(actor, { name: parseName(text(form, "name")), description, items });
    revalidatePath("/partner/programmes");
    return { ok: "Programme created." };
  } catch (error) {
    return toFormError(error);
  }
}

/* ---------- Phishing simulation ---------- */

export async function createCampaignAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const { actor, customerId } = await customerFrom(form);
    const followUp = text(form, "followUpCourseId");
    const department = text(form, "department").trim();
    await createCampaign(actor, customerId, {
      name: parseName(text(form, "name")),
      templateId: parseId(text(form, "templateId"), "template"),
      sendOn: parseStartDate(text(form, "sendOn")),
      department: department ? department.slice(0, 80) : null,
      followUpCourseId: followUp ? parseId(followUp, "course") : null,
    });
    revalidatePath(`/partner/customers/${customerId}`, "layout");
    return { ok: "Campaign scheduled." };
  } catch (error) {
    return toFormError(error);
  }
}

export async function sendCampaignAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const { actor, customerId } = await customerFrom(form);
    const { sent, remaining } = await sendCampaignNow(actor, customerId, parseId(text(form, "campaignId"), "campaign"));
    revalidatePath(`/partner/customers/${customerId}`, "layout");
    return { ok: `Sent ${sent}.${remaining ? ` ${remaining} more to go: press again, or the daily job will finish it.` : ""}` };
  } catch (error) {
    return toFormError(error);
  }
}

export async function cancelCampaignAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const { actor, customerId } = await customerFrom(form);
    await cancelCampaign(actor, customerId, parseId(text(form, "campaignId"), "campaign"));
    revalidatePath(`/partner/customers/${customerId}`, "layout");
    return { ok: "Campaign cancelled." };
  } catch (error) {
    return toFormError(error);
  }
}

export async function removeMemberAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const actor = await requireActor();
    const tenantId = parseId(text(form, "tenantId"), "organisation");
    await assertCanAccessTenant(actor, tenantId);
    const userId = text(form, "userId").trim();
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) throw new UserError("That person was not found.");
    await removeMember(actor, tenantId, userId);
    revalidatePath("/partner/team");
    return { ok: "Removed. They have been signed out everywhere." };
  } catch (error) {
    return toFormError(error);
  }
}
