import Link from "next/link";
import { requireActor } from "@/lib/session";
import { listLibrary } from "@/lib/training";

export default async function LibraryPage() {
  const actor = await requireActor();
  const items = await listLibrary(actor);
  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold">Library</h1>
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
    </div>
  );
}
