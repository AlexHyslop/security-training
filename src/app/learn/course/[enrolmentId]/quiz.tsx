"use client";

import Link from "next/link";
import { useActionState } from "react";
import { type QuizState, submitQuizAction } from "./actions";

export function Quiz({
  enrolmentId,
  questions,
}: {
  enrolmentId: string;
  questions: { id: string; prompt: string; options: string[] }[];
}) {
  const [state, action, pending] = useActionState<QuizState, FormData>(submitQuizAction, {});
  const result = state.result;

  if (result?.passed) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
          Well done: you scored {result.score}% and passed.
        </p>
        <Link href={`/learn/certificate/${enrolmentId}`} className="inline-flex h-10 w-fit items-center rounded-full bg-accent px-5 text-sm font-semibold text-white">
          View your certificate
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="enrolmentId" value={enrolmentId} />
      {state.error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>
      ) : null}
      {result ? (
        <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-900">
          You scored {result.score}%. You need {result.passMark}% to pass. Have another go: the explanations below will help.
        </p>
      ) : null}
      {questions.map((q, qi) => (
        <fieldset key={q.id} className="rounded-xl border border-line bg-surface p-5">
          <legend className="px-1 font-semibold">
            {qi + 1}. {q.prompt}
          </legend>
          <div className="mt-3 flex flex-col gap-2">
            {q.options.map((option, oi) => (
              <label key={oi} className="flex items-center gap-3 text-sm">
                <input type="radio" name={`q:${q.id}`} value={oi} required />
                {option}
              </label>
            ))}
          </div>
          {result ? (
            <p className={`mt-3 text-sm ${result.results[qi]?.correct ? "text-emerald-800" : "text-amber-900"}`}>
              {result.results[qi]?.correct ? "Correct. " : "Not quite. "}
              {result.results[qi]?.explanation}
            </p>
          ) : null}
        </fieldset>
      ))}
      <div>
        <button type="submit" disabled={pending} className="h-11 rounded-full bg-accent px-6 text-sm font-semibold text-white disabled:opacity-60">
          {pending ? "Marking…" : result ? "Try again" : "Submit answers"}
        </button>
      </div>
    </form>
  );
}
