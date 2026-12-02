/** Printable certificate. Plain text only; all values come from the database. */
export function Certificate({
  name,
  course,
  customerName,
  completedAt,
  code,
  score,
}: {
  name: string;
  course: string;
  customerName: string;
  completedAt: Date;
  code: string | null;
  score: number | null;
}) {
  return (
    <div className="mx-auto max-w-2xl rounded-2xl border-4 border-accent bg-surface p-6 text-center sm:p-12 print:border-2">
      <p className="text-sm font-semibold uppercase tracking-widest text-accent">Certificate of completion</p>
      <p className="mt-8 text-muted">This is to confirm that</p>
      <p className="mt-2 text-2xl font-bold sm:text-3xl">{name}</p>
      <p className="mt-6 text-muted">of {customerName} has completed</p>
      <p className="mt-2 text-xl font-semibold">{course}</p>
      <p className="mt-6 text-muted">
        on {completedAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
        {score !== null ? ` with a score of ${score}%` : ""}
      </p>
      {code ? <p className="mt-10 font-mono text-xs text-muted">Certificate {code}</p> : null}
    </div>
  );
}
