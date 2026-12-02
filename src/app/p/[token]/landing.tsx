"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";

/**
 * A click only counts once a real person interacts (pointer, key, touch or scroll) or
 * the page has stayed visible and focused for four seconds. Mail scanners load pages
 * but do not do either, so they never count and never trigger follow-up training.
 *
 * The practice sign-in form has no field names and is never submitted: nothing typed
 * leaves the browser. Using it only tells us that the form was used.
 */
export function Landing({
  token,
  landing,
  lesson,
  customerName,
}: {
  token: string;
  landing: "teach" | "login";
  lesson: string;
  customerName: string;
}) {
  const [revealed, setRevealed] = useState(landing === "teach");
  const confirmed = useRef(false);

  useEffect(() => {
    function confirm() {
      if (confirmed.current) return;
      confirmed.current = true;
      void fetch(`/p/${token}/click`, { method: "POST", keepalive: true, referrerPolicy: "no-referrer" });
      cleanup();
    }
    const events = ["pointermove", "pointerdown", "keydown", "touchstart", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, confirm, { passive: true, once: true }));
    const timer = window.setTimeout(() => {
      if (document.visibilityState === "visible" && document.hasFocus()) confirm();
    }, 4000);
    function cleanup() {
      events.forEach((e) => window.removeEventListener(e, confirm));
      window.clearTimeout(timer);
    }
    return cleanup;
  }, [token]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Deliberately sends no body: the typed values are thrown away here.
    event.currentTarget.reset();
    void fetch(`/p/${token}/submit`, { method: "POST", keepalive: true, referrerPolicy: "no-referrer" });
    setRevealed(true);
  }

  if (revealed) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 px-6 py-12">
        <p className="text-sm font-semibold uppercase tracking-widest text-amber-700">Practice phishing email</p>
        <h1 className="text-3xl font-bold">This was a test from {customerName}&apos;s IT team</h1>
        <p className="text-lg leading-relaxed">{lesson}</p>
        <div className="rounded-xl border border-line bg-surface p-5 text-sm leading-relaxed">
          <p className="font-semibold">Nothing bad has happened.</p>
          <p className="mt-2">
            {landing === "login"
              ? "Anything you typed was not sent anywhere or stored. "
              : ""}
            Next time, check the sender, hover over links before clicking, and report anything suspicious to IT.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f4f5] px-6">
      <form onSubmit={onSubmit} autoComplete="off" className="w-full max-w-sm rounded-lg border border-[#e4e4e7] bg-white p-8 shadow-sm">
        <p className="text-sm text-[#71717a]">Sign in to continue</p>
        <h1 className="mt-1 text-xl font-semibold text-[#18181b]">Account sign-in</h1>
        <label className="mt-6 flex flex-col gap-1 text-sm text-[#3f3f46]">
          Email
          <input type="text" autoComplete="off" className="h-10 rounded border border-[#d4d4d8] px-3" />
        </label>
        <label className="mt-4 flex flex-col gap-1 text-sm text-[#3f3f46]">
          Password
          <input type="password" autoComplete="new-password" className="h-10 rounded border border-[#d4d4d8] px-3" />
        </label>
        <button type="submit" className="mt-6 h-10 w-full rounded bg-[#27272a] text-sm font-semibold text-white">
          Sign in
        </button>
      </form>
    </main>
  );
}
