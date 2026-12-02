import { getDb } from "@/db";
import { authEvents } from "@/db/schema";

export type AuthEvent =
  | "sign_in"
  | "sign_in_failed"
  | "sign_in_two_factor_challenge"
  | "sign_in_backup_code"
  | "sign_out"
  | "two_factor_enabled"
  | "two_factor_disabled"
  | "two_factor_failed"
  | "invitation_accepted";

/** Client IP as Vercel reports it (first address in x-forwarded-for). */
export function clientIp(headers: Headers | undefined | null): string | null {
  const forwarded = headers?.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim().slice(0, 64);
  return headers?.get("x-real-ip")?.slice(0, 64) ?? null;
}

/**
 * Writes to the sign-in security log. Never throws: a logging problem must not block
 * or break sign-in, but it is reported in the server logs.
 */
export async function recordAuthEvent(event: {
  event: AuthEvent;
  userId?: string | null;
  email?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<void> {
  try {
    await getDb()
      .insert(authEvents)
      .values({
        event: event.event,
        userId: event.userId ?? null,
        email: event.email?.trim().toLowerCase().slice(0, 254) ?? null,
        ipAddress: event.ipAddress ?? null,
        userAgent: event.userAgent?.slice(0, 300) ?? null,
      });
  } catch (error) {
    console.error("Could not record auth event:", error instanceof Error ? error.message : error);
  }
}
