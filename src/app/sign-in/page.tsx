import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { hasDatabase } from "@/db";
import { getActor } from "@/lib/session";
import { SignInForm } from "./sign-in-form";

const info: Record<string, string> = {
  invited: "Your account is ready. Sign in with the email address and password you just chose.",
};

const notices: Record<string, string> = {
  "no-access":
    "You are signed in, but your account is not linked to any organisation yet. Ask whoever invited you to check.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (!hasDatabase()) {
    return (
      <Frame>
        <p className="text-sm text-muted">
          The database is not connected to this deployment yet, so sign-in is
          unavailable.
        </p>
      </Frame>
    );
  }

  const { error } = await searchParams;
  if (error !== "no-access" && (await getActor())) redirect("/partner");
  const notice = error ? notices[error] : undefined;
  const message = error ? info[error] : undefined;

  return (
    <Frame>
      {message ? (
        <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {message}
        </p>
      ) : null}
      <SignInForm notice={notice} />
    </Frame>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-8 px-6">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-bold text-accent">Security Training</span>
        <h1 className="text-2xl font-bold">Sign in</h1>
      </div>
      <div className="rounded-xl border border-line bg-surface p-6">{children}</div>
    </main>
  );
}
