import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, asc, desc, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  accounts,
  auditLog,
  invitations,
  memberships,
  tenants,
  users,
} from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import { recordAuthEvent } from "@/lib/auth-events";
import { appBaseURL } from "@/lib/base-url";
import { emailConfigured, sendEmails, simpleEmail } from "@/lib/email";
import { type Actor, inSubtree, type TenantLevel, withTenant } from "@/lib/tenancy";
import { UserError } from "@/lib/validation";

/**
 * Invitations for admin accounts.
 *
 * - The link holds 32 random bytes; only their SHA-256 hash is stored, so a copy of
 *   the database cannot be used to accept an invitation.
 * - Single use, expires after 7 days, can be revoked.
 * - Sending, listing and revoking run as the inviter through withTenant().
 * - Accepting happens before the person has an account, so it cannot be tenant-scoped:
 *   the token itself is the credential. Those functions read by token hash only and
 *   do everything in one locked transaction.
 */

const LIFETIME_DAYS = 7;
const INVITABLE_LEVELS: TenantLevel[] = ["platform", "provider", "distributor", "msp"];
export type MemberRole = (typeof memberships.$inferSelect)["role"];
export const memberRoles: readonly MemberRole[] = ["admin", "technician"];

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function parseEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new UserError("Enter a valid email address.");
  }
  return email;
}

export function parseToken(raw: string): string | null {
  return /^[A-Za-z0-9_-]{43}$/.test(raw) ? raw : null;
}

/** Creates an invitation and returns the link. The link is only ever shown this once. */
export async function createInvitation(
  actor: Actor,
  input: { tenantId: string; email: string; role: MemberRole },
): Promise<{ link: string; expiresAt: Date; emailed: boolean }> {
  if (actor.role !== "admin") throw new UserError("Only admins can invite people.");

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + LIFETIME_DAYS * 86_400_000);

  const targetName = await withTenant(actor.tenantId, async (tx) => {
    const [target] = await tx
      .select({ id: tenants.id, name: tenants.name, level: tenants.level, status: tenants.status })
      .from(tenants)
      .where(and(eq(tenants.id, input.tenantId), inSubtree(tenants.id, actor.tenantId)))
      .limit(1);
    if (!target || target.status !== "active") throw new UserError("That organisation was not found.");
    if (!INVITABLE_LEVELS.includes(target.level)) {
      throw new UserError("Customer admin accounts are not available yet; the MSP manages customers.");
    }

    // A fresh invitation replaces any earlier pending one for the same person.
    await tx
      .update(invitations)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(invitations.tenantId, target.id),
          eq(invitations.email, input.email),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
        ),
      );

    await tx.insert(invitations).values({
      tenantId: target.id,
      email: input.email,
      role: input.role,
      tokenHash: hashToken(token),
      invitedBy: actor.userId,
      expiresAt,
    });
    await recordAudit(tx, actor, target.id, "invitation.created", {
      email: input.email,
      role: input.role,
      expiresAt: expiresAt.toISOString(),
    });
    return target.name;
  });

  const link = `${appBaseURL()}/invite/${token}`;
  let emailed = false;
  if (emailConfigured()) {
    const body = simpleEmail({
      heading: `You have been invited to ${targetName}`,
      paragraphs: [
        `You have been invited to manage security training for ${targetName}.`,
        `The link below works once and expires on ${expiresAt.toLocaleDateString("en-GB")}. If you were not expecting this, ignore it.`,
      ],
      buttonLabel: "Accept invitation",
      url: link,
      accent: "#0f766e",
    });
    emailed = (await sendEmails([{ to: input.email, subject: `Invitation to ${targetName}`, ...body }])) === 1;
  }
  return { link, expiresAt, emailed };
}

export async function revokeInvitation(actor: Actor, invitationId: string): Promise<void> {
  await withTenant(actor.tenantId, async (tx) => {
    const [row] = await tx
      .update(invitations)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(invitations.id, invitationId),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
          inSubtree(invitations.tenantId, actor.tenantId),
        ),
      )
      .returning({ tenantId: invitations.tenantId, email: invitations.email });
    if (!row) throw new UserError("That invitation was not found or is no longer pending.");
    await recordAudit(tx, actor, row.tenantId, "invitation.revoked", { email: row.email });
  });
}

export type PendingInvitation = {
  id: string;
  email: string;
  role: MemberRole;
  tenantName: string;
  expiresAt: Date;
};

export async function listPendingInvitations(actor: Actor): Promise<PendingInvitation[]> {
  return withTenant(actor.tenantId, (tx) =>
    tx
      .select({
        id: invitations.id,
        email: invitations.email,
        role: invitations.role,
        tenantName: tenants.name,
        expiresAt: invitations.expiresAt,
      })
      .from(invitations)
      .innerJoin(tenants, eq(tenants.id, invitations.tenantId))
      .where(
        and(
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
          gt(invitations.expiresAt, sql`now()`),
          inSubtree(invitations.tenantId, actor.tenantId),
        ),
      )
      .orderBy(desc(invitations.createdAt)),
  );
}

export type Member = {
  userId: string;
  tenantId: string;
  name: string;
  email: string;
  role: MemberRole;
  tenantName: string;
  tenantLevel: TenantLevel;
  twoFactorEnabled: boolean;
};

/** Admins of the actor's tenant and of partner tenants beneath it (not customers). */
export async function listMembers(actor: Actor): Promise<Member[]> {
  return withTenant(actor.tenantId, (tx) =>
    tx
      .select({
        userId: users.id,
        tenantId: memberships.tenantId,
        name: users.name,
        email: users.email,
        role: memberships.role,
        tenantName: tenants.name,
        tenantLevel: tenants.level,
        twoFactorEnabled: users.twoFactorEnabled,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .where(and(ne(tenants.level, "customer"), inSubtree(memberships.tenantId, actor.tenantId)))
      .orderBy(asc(tenants.name), asc(users.name)),
  );
}

/** Organisations the actor may invite people to. */
export async function invitableTenants(actor: Actor) {
  return withTenant(actor.tenantId, (tx) =>
    tx
      .select({ id: tenants.id, name: tenants.name, level: tenants.level })
      .from(tenants)
      .where(
        and(
          inArray(tenants.level, INVITABLE_LEVELS),
          eq(tenants.status, "active"),
          inSubtree(tenants.id, actor.tenantId),
        ),
      )
      .orderBy(asc(tenants.name)),
  );
}

/* ---------- Accepting (no account yet: the token is the credential) ---------- */

export type InvitationPreview = { email: string; tenantName: string; expiresAt: Date };

function validInvitation(tokenHash: string) {
  return and(
    eq(invitations.tokenHash, tokenHash),
    isNull(invitations.acceptedAt),
    isNull(invitations.revokedAt),
    gt(invitations.expiresAt, sql`now()`),
  );
}

/** What the invitation page shows. Null for unknown, used, revoked or expired links. */
export async function previewInvitation(rawToken: string): Promise<InvitationPreview | null> {
  const token = parseToken(rawToken);
  if (!token) return null;
  const [row] = await getDb()
    .select({ email: invitations.email, tenantName: tenants.name, expiresAt: invitations.expiresAt })
    .from(invitations)
    .innerJoin(tenants, eq(tenants.id, invitations.tenantId))
    .where(and(validInvitation(hashToken(token)), eq(tenants.status, "active")))
    .limit(1);
  return row ?? null;
}

export function parsePassword(raw: string, confirm: string): string {
  if (raw.length < 12) throw new UserError("Choose a password of at least 12 characters.");
  if (raw.length > 128) throw new UserError("Passwords can be at most 128 characters.");
  if (raw !== confirm) throw new UserError("The two passwords do not match.");
  return raw;
}

/** Creates the account, links it to the tenant and uses up the invitation, all at once. */
export async function acceptInvitation(
  rawToken: string,
  input: { name: string; password: string },
  request: { ipAddress: string | null; userAgent: string | null },
): Promise<void> {
  const token = parseToken(rawToken);
  if (!token) throw new UserError("This invitation link is not valid.");
  const passwordHash = await hashPassword(input.password);

  const accepted = await getDb().transaction(async (tx) => {
    const [invite] = await tx
      .select({
        id: invitations.id,
        tenantId: invitations.tenantId,
        email: invitations.email,
        role: invitations.role,
      })
      .from(invitations)
      .where(validInvitation(hashToken(token)))
      .for("update")
      .limit(1);
    if (!invite) throw new UserError("This invitation has expired, been used or been withdrawn.");

    const [existing] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, invite.email))
      .limit(1);
    if (existing) {
      throw new UserError(
        "An account with this email address already exists. Ask the person who invited you to contact support.",
      );
    }

    const userId = randomUUID();
    await tx.insert(users).values({ id: userId, name: input.name, email: invite.email, emailVerified: false });
    await tx.insert(accounts).values({
      id: randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
    });
    await tx.insert(memberships).values({ tenantId: invite.tenantId, userId, role: invite.role });
    await tx.update(invitations).set({ acceptedAt: new Date() }).where(eq(invitations.id, invite.id));
    await tx.insert(auditLog).values({
      actorUserId: userId,
      actorTenantId: invite.tenantId,
      targetTenantId: invite.tenantId,
      action: "invitation.accepted",
      detail: { email: invite.email, role: invite.role },
    });
    return { userId, email: invite.email };
  });

  await recordAuthEvent({
    event: "invitation_accepted",
    userId: accepted.userId,
    email: accepted.email,
    ...request,
  });
}

/**
 * Removes someone from an organisation beneath (or at) the actor. Their sessions are
 * revoked at once. If it was their only organisation, the account itself is deleted
 * (with its password and two-factor data). Admins cannot remove themselves.
 */
export async function removeMember(actor: Actor, tenantId: string, userId: string): Promise<void> {
  if (actor.role !== "admin") throw new UserError("Only admins can remove people.");
  if (userId === actor.userId) throw new UserError("You cannot remove yourself.");

  const removed = await withTenant(actor.tenantId, async (tx) => {
    const [row] = await tx
      .delete(memberships)
      .where(
        and(
          eq(memberships.tenantId, tenantId),
          eq(memberships.userId, userId),
          inSubtree(memberships.tenantId, actor.tenantId),
        ),
      )
      .returning({ userId: memberships.userId });
    if (!row) throw new UserError("That person was not found.");
    await recordAudit(tx, actor, tenantId, "member.removed", { userId });
    return row.userId;
  });

  // Sign-in data is not tenant data and the runtime role cannot touch it, so this part
  // runs as the owner, for exactly this one user.
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.execute(sql`delete from sessions where user_id = ${removed}`);
    const [other] = await tx.select({ id: memberships.id }).from(memberships).where(eq(memberships.userId, removed)).limit(1);
    if (!other) await tx.delete(users).where(eq(users.id, removed));
  });
}
