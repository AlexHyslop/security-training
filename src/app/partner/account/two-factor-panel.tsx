"use client";

import { type FormEvent, useMemo, useState } from "react";
import { renderSVG } from "uqr";
import { authClient } from "@/lib/auth-client";

const field =
  "h-11 rounded-lg border border-line bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";
const primary = "h-10 rounded-full bg-accent px-5 text-sm font-semibold text-white disabled:opacity-60";
const secondary = "h-10 rounded-full border border-line px-5 text-sm font-semibold hover:bg-chip disabled:opacity-60";

type Setup = { totpURI: string; backupCodes: string[] };

function friendly(status: number | undefined, fallback: string) {
  return status === 429 ? "Too many attempts. Wait a few minutes and try again." : fallback;
}

/** The secret printed for people who cannot scan the QR code. */
function secretFrom(uri: string): string {
  try {
    return new URL(uri).searchParams.get("secret") ?? "";
  } catch {
    return "";
  }
}

function BackupCodes({ codes }: { codes: string[] }) {
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm">
      <p className="font-semibold text-amber-900">Save these backup codes somewhere safe now.</p>
      <p className="mt-1 text-amber-900">
        Each one signs you in once if you lose your phone. They will not be shown again.
      </p>
      <ul className="mt-3 grid grid-cols-2 gap-1 font-mono text-ink">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
    </div>
  );
}

export function TwoFactorPanel({ enabled, canDisable }: { enabled: boolean; canDisable: boolean }) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [newCodes, setNewCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  // Drawn here in the browser: the link contains the secret, so it never goes to a
  // QR service.
  const qr = useMemo(
    () => (setup ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderSVG(setup.totpURI))}` : null),
    [setup],
  );

  async function run<T>(fn: () => Promise<{ data: T | null; error: { status?: number } | null }>, fallback: string) {
    setPending(true);
    setError(undefined);
    const result = await fn();
    setPending(false);
    if (result.error) {
      setError(friendly(result.error.status, fallback));
      return null;
    }
    return result.data;
  }

  function password(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    return String(new FormData(event.currentTarget).get("password") ?? "");
  }

  async function start(event: FormEvent<HTMLFormElement>) {
    const data = await run(
      () => authClient.twoFactor.enable({ password: password(event) }),
      "That password is not right.",
    );
    const d = data as { totpURI?: string; backupCodes?: string[] } | null;
    if (d?.totpURI && d.backupCodes) setSetup({ totpURI: d.totpURI, backupCodes: d.backupCodes });
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code") ?? "").replace(/\s+/g, "");
    const data = await run(
      () => authClient.twoFactor.verifyTotp({ code }),
      "That code did not work. Check the time on your phone and try again.",
    );
    if (data) window.location.assign("/partner/account?done=two-factor");
  }

  async function regenerate(event: FormEvent<HTMLFormElement>) {
    const data = await run(
      () => authClient.twoFactor.generateBackupCodes({ password: password(event) }),
      "That password is not right.",
    );
    const d = data as { backupCodes?: string[] } | null;
    if (d?.backupCodes) setNewCodes(d.backupCodes);
  }

  async function disable(event: FormEvent<HTMLFormElement>) {
    const data = await run(
      () => authClient.twoFactor.disable({ password: password(event) }),
      "Two-factor could not be switched off. Check your password.",
    );
    if (data) window.location.assign("/partner/account");
  }

  const alert = error ? (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
      {error}
    </p>
  ) : null;

  const passwordField = (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      Your password
      <input name="password" type="password" autoComplete="current-password" required maxLength={128} className={field} />
    </label>
  );

  if (setup) {
    return (
      <div className="flex flex-col gap-5">
        {alert}
        <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm">
          <li>Open an authenticator app (Microsoft Authenticator, Google Authenticator, 1Password or similar).</li>
          <li>Scan this code, or type the key below into the app.</li>
          <li>Enter the 6-digit code the app shows.</li>
        </ol>
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt="QR code for your authenticator app" className="h-48 w-48 rounded-lg border border-line bg-white p-2" />
        ) : null}
        <p className="text-sm">
          Key: <span className="break-all font-mono">{secretFrom(setup.totpURI)}</span>
        </p>
        <BackupCodes codes={setup.backupCodes} />
        <form onSubmit={confirm} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            6-digit code
            <input
              name="code"
              required
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9 ]{6,7}"
              maxLength={7}
              className={field}
            />
          </label>
          <button type="submit" disabled={pending} className={primary}>
            {pending ? "Checking…" : "Turn on two-factor"}
          </button>
        </form>
      </div>
    );
  }

  if (!enabled) {
    return (
      <form onSubmit={start} className="flex flex-col gap-4">
        {alert}
        <p className="text-sm text-muted">
          Confirm your password to start. You will need your phone with an authenticator app.
        </p>
        {passwordField}
        <div>
          <button type="submit" disabled={pending} className={primary}>
            {pending ? "Starting…" : "Set up two-factor"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {alert}
      {newCodes ? <BackupCodes codes={newCodes} /> : null}
      <form onSubmit={regenerate} className="flex flex-col gap-3">
        <p className="text-sm font-semibold">New backup codes</p>
        <p className="text-sm text-muted">Replaces your current backup codes.</p>
        {passwordField}
        <div>
          <button type="submit" disabled={pending} className={secondary}>
            Make new backup codes
          </button>
        </div>
      </form>
      {canDisable ? (
        <form onSubmit={disable} className="flex flex-col gap-3 border-t border-line pt-6">
          <p className="text-sm font-semibold">Turn off two-factor</p>
          {passwordField}
          <div>
            <button type="submit" disabled={pending} className={secondary}>
              Turn off
            </button>
          </div>
        </form>
      ) : (
        <p className="border-t border-line pt-6 text-sm text-muted">
          Two-factor is required for your organisation, so it cannot be turned off.
        </p>
      )}
    </div>
  );
}
