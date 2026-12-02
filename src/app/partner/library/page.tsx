import Link from "next/link";
import { listTemplates } from "@/lib/phishing";
import { requireActor } from "@/lib/session";
import { listLibrary } from "@/lib/training";

export default async function LibraryPage() {
  const actor = await requireActor();
  const [items, templates] = await Promise.all([listLibrary(actor), listTemplates(actor)]);
  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-light tracking-[-0.02em]">Library</h1>
        <p className="text-sm text-muted">
          Courses available to {actor.tenantName} and the customers beneath it. Courses made at a higher level are
          inherited. These are placeholder courses until the real content is loaded.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((c) => (
          <Link key={c.id} href={`/partner/library/${c.id}`} className="rounded-xl border border-line bg-surface p-5 hover:border-accent">
            <div className="font-semibold">{c.title}</div>
            <p className="mt-1 text-sm text-muted">{c.summary}</p>
            <p className="mt-3 text-xs text-muted">
              {c.modules} lessons · {c.questions} quiz questions · about {c.minutes} minutes · from {c.ownerName}
            </p>
          </Link>
        ))}
      </div>

      <div>
        <h2 className="text-lg font-bold">Phishing templates</h2>
        <p className="text-sm text-muted">Placeholder simulations using invented senders only.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {templates.map((t) => (
          <details key={t.id} className="rounded-xl border border-line bg-surface p-5">
            <summary className="cursor-pointer">
              <span className="font-semibold">{t.name}</span>
              <span className="ml-2 text-xs text-muted">
                level {t.difficulty} · {t.landing === "login" ? "practice sign-in page" : "lesson page"} · from {t.ownerName}
              </span>
            </summary>
            <div className="mt-3 rounded-lg bg-chip p-3 text-sm">
              <p className="text-muted">
                From: {t.senderName} &lt;{t.senderLocal}@sending-domain&gt;
              </p>
              <p className="font-semibold">Subject: {t.subject}</p>
              <p className="mt-2 whitespace-pre-line">{t.body}</p>
            </div>
            <p className="mt-3 text-sm">
              <span className="font-semibold">Lesson shown after a click:</span> {t.lesson}
            </p>
          </details>
        ))}
      </div>
    </div>
  );
}
