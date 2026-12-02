"use client";

import { type FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";

const field =
  "h-11 rounded-lg border border-line bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";
const button =
  "mt-2 h-11 rounded-full bg-accent text-sm font-semibold text-white disabled:opacity-60";

type Step = "password" | "code" | "backup";

function messageFor(status: number | undefined, fallback: string): string {
  return status === 429 ? "Too many attempts. Wait a few minutes and try again." : fallback;
}

export function SignInForm({ notice }: { notice?: string }) {
  const [step, setStep] = useState<Step>("password");
  const [error, setError] = useState<string | undefined>(notice);
  const [pending, setPending] = useState(false);

  function done() {
    window.location.assign("/partner");
  }

  // All three steps go through /api/auth, so rate limits and origin checks apply.
  async function onPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(undefined);
    const result = await authClient.signIn.email({
      email: String(form.get("email") ?? "").trim().toLowerCase(),
      password: String(form.get("password") ?? ""),
    });
    setPending(false);
    if (result.error) {
      setError(messageFor(result.error.status, "That email address and password do not match."));
      return;
    }
    if (result.data && "twoFactorRedirect" in result.data && result.data.twoFactorRedirect) {
      setStep("code");
      return;
    }
    done();
  }

  async function onCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const code = String(form.get("code") ?? "").replace(/\s+/g, "");
    const trustDevice = form.get("trust") === "on";
    setPending(true);
    setError(undefined);
    const result =
      step === "code"
        ? await authClient.twoFactor.verifyTotp({ code, trustDevice })
        : await authClient.twoFactor.verifyBackupCode({ code, trustDevice });
    setPending(false);
    if (result.error) {
      setError(messageFor(result.error.status, "That code did not work. Check it and try again."));
      return;
    }
    done();
  }

  const alert = error ? (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
      {error}
    </p>
  ) : null;

  if (step !== "password") {
    return (
      <form onSubmit={onCode} className="flex flex-col gap-4">
        {alert}
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {step === "code" ? "Code from your authenticator app" : "One of your backup codes"}
          <input
            key={step}
            name="code"
            required
            autoFocus
            autoComplete="one-time-code"
            inputMode={step === "code" ? "numeric" : "text"}
            pattern={step === "code" ? "[0-9 ]{6,7}" : undefined}
            maxLength={step === "code" ? 7 : 32}
            className={field}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="trust" />
          Trust this browser for 30 days
        </label>
        <button type="submit" disabled={pending} className={button}>
          {pending ? "Checking…" : "Continue"}
        </button>
        <button
          type="button"
          onClick={() => {
            setError(undefined);
            setStep(step === "code" ? "backup" : "code");
          }}
          className="text-sm font-medium text-accent hover:underline"
        >
          {step === "code" ? "Use a backup code instead" : "Use your authenticator app instead"}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={onPassword} className="flex flex-col gap-4">
      {alert}
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Email address
        <input name="email" type="email" autoComplete="username" required className={field} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={128}
          className={field}
        />
      </label>
      <button type="submit" disabled={pending} className={button}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
