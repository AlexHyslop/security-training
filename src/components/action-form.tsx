"use client";

import { type ReactNode, useActionState } from "react";
import type { FormState } from "@/lib/validation";

/**
 * Form wired to a server action. Shows the action's error or success message.
 * Validation always happens again on the server; nothing here is trusted.
 */
export function ActionForm({
  action,
  submitLabel,
  pendingLabel = "Saving…",
  children,
  className = "flex flex-col gap-4",
  tone = "primary",
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submitLabel: string;
  pendingLabel?: string;
  children?: ReactNode;
  className?: string;
  tone?: "primary" | "secondary";
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className={className}>
      {state.error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {state.ok}
        </p>
      ) : null}
      {state.link ? (
        <input
          readOnly
          value={state.link}
          aria-label="Invitation link"
          onFocus={(e) => e.currentTarget.select()}
          className="h-11 rounded-lg border border-line bg-chip px-3 font-mono text-xs"
        />
      ) : null}
      {children}
      <div>
        <button
          type="submit"
          disabled={pending}
          className={
            tone === "primary"
              ? "h-10 rounded-full bg-accent px-5 text-sm font-semibold text-white disabled:opacity-60"
              : "h-10 rounded-full border border-line px-5 text-sm font-semibold hover:bg-chip disabled:opacity-60"
          }
        >
          {pending ? pendingLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}

export const fieldClass =
  "h-11 rounded-lg border border-line bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";
export const labelClass = "flex flex-col gap-1.5 text-sm font-medium";
