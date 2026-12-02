import type { Metadata } from "next";
import { ActionForm, fieldClass, labelClass } from "@/components/action-form";
import { previewInvitation } from "@/lib/invitations";
import { acceptInvitationAction } from "./actions";

// Invitation links must not leak through the Referer header or end up in search engines.
export const metadata: Metadata = {
  title: "Accept invitation",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await previewInvitation(token);

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-8 px-6">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-bold text-accent">Security Training</span>
        <h1 className="text-2xl font-bold">{invite ? `Join ${invite.tenantName}` : "Invitation not valid"}</h1>
      </div>
      <div className="rounded-xl border border-line bg-surface p-6">
        {invite ? (
          <ActionForm action={acceptInvitationAction} submitLabel="Create account" pendingLabel="Creating…">
            <input type="hidden" name="token" value={token} />
            <p className="text-sm text-muted">
              Signing up as <span className="font-medium text-ink">{invite.email}</span>
            </p>
            <label className={labelClass}>
              Your name
              <input name="name" required minLength={2} maxLength={120} autoComplete="name" className={fieldClass} />
            </label>
            <label className={labelClass}>
              Password (at least 12 characters)
              <input
                name="password"
                type="password"
                required
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Password again
              <input
                name="confirm"
                type="password"
                required
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
                className={fieldClass}
              />
            </label>
          </ActionForm>
        ) : (
          <p className="text-sm text-muted">
            This link has expired, been used already or been withdrawn. Ask the person who invited
            you to send a new one.
          </p>
        )}
      </div>
    </main>
  );
}
