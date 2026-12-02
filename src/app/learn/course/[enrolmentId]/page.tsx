import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LearnerFrame, Paragraphs } from "@/components/learner-frame";
import { getLearnerSession, learnerAccent, learnerCourse } from "@/lib/learner";
import { completeModuleAction } from "./actions";
import { Quiz } from "./quiz";

export default async function CoursePage({ params }: { params: Promise<{ enrolmentId: string }> }) {
  const session = await getLearnerSession();
  if (!session) redirect("/learn/expired");
  const { enrolmentId } = await params;
  const [accent, course] = await Promise.all([learnerAccent(session), learnerCourse(session, enrolmentId)]);
  if (!course) notFound();

  const { enrolment, modules, questions } = course;
  const current = modules[enrolment.modulesDone];
  const step = Math.min(enrolment.modulesDone + 1, modules.length + 1);

  return (
    <LearnerFrame accent={accent} customerName={session.customerName}>
      <Link href="/learn" className="text-sm text-muted hover:underline">
        ← Your training
      </Link>
      <h1 className="mt-2 text-3xl font-light tracking-[-0.025em]">{enrolment.course}</h1>

      <ol className="mt-6 flex flex-wrap gap-2 text-xs font-semibold">
        {modules.map((m, i) => (
          <li
            key={m.position}
            className={i < enrolment.modulesDone ? "chamfer-sm bg-accent px-3 py-1 text-white" : i + 1 === step ? "rounded-full border border-accent px-3 py-1 text-accent" : "rounded-full bg-chip px-3 py-1 text-muted"}
          >
            {i + 1}. {m.title}
          </li>
        ))}
        <li className={step > modules.length ? "rounded-full border border-accent px-3 py-1 text-accent" : "rounded-full bg-chip px-3 py-1 text-muted"}>
          Quiz
        </li>
      </ol>

      <section className="mt-8">
        {enrolment.status === "completed" ? (
          <div className="flex flex-col gap-4">
            <p className="text-lg">You have completed this course.</p>
            <Link href={`/learn/certificate/${enrolment.id}`} className="inline-flex h-10 w-fit items-center chamfer-sm bg-accent px-5 text-sm font-semibold text-white">
              View your certificate
            </Link>
          </div>
        ) : current ? (
          <article className="rounded-xl border border-line bg-surface p-8">
            <h2 className="mb-4 text-xl font-bold">{current.title}</h2>
            <Paragraphs text={current.body} />
            <form action={completeModuleAction} className="mt-8">
              <input type="hidden" name="enrolmentId" value={enrolment.id} />
              <input type="hidden" name="position" value={current.position} />
              <button type="submit" className="h-11 chamfer-sm bg-accent px-6 text-sm font-semibold text-white">
                {enrolment.modulesDone + 1 < modules.length ? "Next" : "On to the quiz"}
              </button>
            </form>
          </article>
        ) : (
          <Quiz enrolmentId={enrolment.id} questions={questions} />
        )}
      </section>
    </LearnerFrame>
  );
}
