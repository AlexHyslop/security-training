import Link from "next/link";
import { notFound } from "next/navigation";
import { Paragraphs } from "@/components/learner-frame";
import { requireActor } from "@/lib/session";
import { getCourseForPreview } from "@/lib/training";

export default async function CoursePreviewPage({ params }: { params: Promise<{ courseId: string }> }) {
  const actor = await requireActor();
  const { courseId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(courseId)) notFound();
  const course = await getCourseForPreview(actor, courseId);
  if (!course) notFound();

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <Link href="/partner/library" className="text-sm text-muted hover:underline">
          ← Library
        </Link>
        <h1 className="mt-2 text-2xl font-light tracking-[-0.02em]">{course.title}</h1>
        <p className="text-sm text-muted">
          {course.summary} From {course.ownerName}. Pass mark {course.passMark}%.
        </p>
      </div>
      {course.modules.map((m, i) => (
        <section key={i} className="rounded-xl border border-line bg-surface p-6">
          <h2 className="mb-3 font-bold">
            {i + 1}. {m.title}
          </h2>
          <Paragraphs text={m.body} />
        </section>
      ))}
      <section className="rounded-xl border border-line bg-surface p-6">
        <h2 className="mb-3 font-bold">Quiz</h2>
        <ol className="flex list-decimal flex-col gap-4 pl-5 text-sm">
          {course.questions.map((q, i) => (
            <li key={i}>
              <p className="font-medium">{q.prompt}</p>
              <ul className="mt-1">
                {(Array.isArray(q.options) ? q.options : []).map((o, oi) => (
                  <li key={oi} className={oi === q.correctIndex ? "font-semibold text-accent" : "text-muted"}>
                    {String(o)}
                    {oi === q.correctIndex ? " ✓" : ""}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
