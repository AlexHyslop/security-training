import Link from "next/link";
import { redirect } from "next/navigation";
import { LearnerFrame } from "@/components/learner-frame";
import { getLearnerSession, learnerAccent, learnerEnrolments } from "@/lib/learner";

const statusLabel = { not_started: "Not started", in_progress: "In progress", completed: "Completed" } as const;

export default async function LearnerHome() {
  const session = await getLearnerSession();
  if (!session) redirect("/learn/expired");
  const [accent, items] = await Promise.all([learnerAccent(session), learnerEnrolments(session)]);

  return (
    <LearnerFrame accent={accent} customerName={session.customerName}>
      <h1 className="text-3xl font-light tracking-[-0.025em]">Hello {session.name}</h1>
      <p className="mt-1 text-muted">Your security training from {session.customerName}.</p>
      <ul className="mt-8 flex flex-col gap-4">
        {items.length === 0 ? <li className="text-muted">Nothing to do right now.</li> : null}
        {items.map((e) => (
          <li key={e.id} className="rounded-xl border border-line bg-surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-bold">{e.course}</h2>
                <p className="mt-1 text-sm text-muted">{e.summary}</p>
                <p className="mt-2 text-sm text-muted">
                  About {e.minutes} minutes
                  {e.dueOn && e.status !== "completed" ? ` · due ${e.dueOn}` : ""}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-chip px-3 py-1 text-xs font-semibold">{statusLabel[e.status]}</span>
            </div>
            <div className="mt-4">
              {e.status === "completed" ? (
                <Link href={`/learn/certificate/${e.id}`} className="text-sm font-semibold text-accent hover:underline">
                  View certificate
                </Link>
              ) : (
                <Link
                  href={`/learn/course/${e.id}`}
                  className="inline-flex h-10 items-center chamfer-sm bg-accent px-5 text-sm font-semibold text-white"
                >
                  {e.status === "in_progress" ? "Continue" : "Start"}
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </LearnerFrame>
  );
}
