import Link from "next/link";
import { Mark } from "@/components/site/chrome";
import { PRODUCT_NAME } from "@/lib/brand";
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

  // Sign-in settings exist for production only, so preview deployments say so plainly.
  if (!process.env.BETTER_AUTH_SECRET) {
    return (
      <Frame>
        <p className="text-sm text-muted">Sign-in is not set up on this deployment. Use the live site to sign in.</p>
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
    <div className="min-h-screen bg-night">
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-8 px-6">
      <div className="flex flex-col gap-1">
        <Link href="/" className="flex items-center gap-2 text-paper">
          <Mark className="h-6 w-6" />
          <span className="text-sm font-semibold tracking-tight">{PRODUCT_NAME}</span>
        </Link>
        <h1 className="mt-6 text-3xl font-light tracking-[-0.025em] text-paper">Sign in</h1>
      </div>
      <div className="chamfer bg-surface p-6">{children}</div>
    </main>
    </div>
  );
}
