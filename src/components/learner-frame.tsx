import type { CSSProperties, ReactNode } from "react";

/** Simple branded frame for learner pages. accent is validated as #rrggbb upstream. */
export function LearnerFrame({
  accent,
  customerName,
  children,
}: {
  accent: string;
  customerName: string;
  children: ReactNode;
}) {
  return (
    <div style={{ "--tenant-accent": accent } as CSSProperties} className="min-h-screen">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-6">
          <span className="text-sm font-bold">{customerName}</span>
          <span className="text-sm text-muted">Security training</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-10">{children}</main>
    </div>
  );
}

/** Lesson text: blank lines separate paragraphs. Rendered as text, never as HTML. */
export function Paragraphs({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-4 text-base leading-relaxed">
      {text.split(/\n{2,}/).map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </div>
  );
}
