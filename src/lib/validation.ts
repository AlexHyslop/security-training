/**
 * Server-side input checks. Every server action validates its FormData with these
 * before anything reaches the database. Never trust values sent by the browser.
 */

/** A problem the user can fix; its message is safe to show. */
export class UserError extends Error {}

/** `link` is for one-time values such as an invitation link, shown once and never stored. */
export type FormState = { error?: string; ok?: string; link?: string };

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

export function parseId(raw: string, what = "record"): string {
  const id = raw.trim();
  if (!UUID.test(id)) throw new UserError(`That ${what} was not found.`);
  return id.toLowerCase();
}

/** Organisation names: 2–120 characters, no control characters, spaces collapsed. */
export function parseName(raw: string): string {
  const name = raw.replace(/\s+/g, " ").trim();
  if (name.length < 2) throw new UserError("Enter a name of at least 2 characters.");
  if (name.length > 120) throw new UserError("Names can be at most 120 characters.");
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(name)) throw new UserError("That name contains characters that are not allowed.");
  return name;
}

/** Hex colour such as #0f766e. Strict, because the value ends up in a style attribute. */
export function parseHexColour(raw: string): string {
  const value = raw.trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(value)) throw new UserError("Enter a colour like #0f766e.");
  return value;
}

export function parseChoice<T extends string>(raw: string, allowed: readonly T[], what: string): T {
  if ((allowed as readonly string[]).includes(raw)) return raw as T;
  throw new UserError(`Choose a ${what}.`);
}

/** Turns any thrown error into a form message, without leaking internals. */
export function toFormError(error: unknown): FormState {
  if (error instanceof UserError) return { error: error.message };
  console.error("Server action failed:", error instanceof Error ? error.message : error);
  return { error: "Something went wrong. Nothing was changed. Try again, or contact support if it keeps happening." };
}
