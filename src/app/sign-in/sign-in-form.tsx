"use client";

import { type FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";

const field =
  "h-11 rounded-lg border border-line bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";

export function SignInForm({ notice }: { notice?: string }) {
  const [error, setError] = useState<string | undefined>(notice);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const password = String(form.get("password") ?? "");
    setPending(true);
    setError(undefined);

    // Goes through /api/auth so the sign-in rate limit and origin checks apply.
    const result = await authClient.signIn.email({ email, password });
    if (result.error) {
      setPending(false);
      setError(
        result.error.status === 429
          ? "Too many attempts. Wait a few minutes and try again."
          : "That email address and password do not match.",
      );
      return;
    }
    window.location.assign("/partner");
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {error}
        </p>
      ) : null}
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Email address
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={field}
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="mt-2 h-11 rounded-full bg-accent text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
