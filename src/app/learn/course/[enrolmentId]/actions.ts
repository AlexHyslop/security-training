"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { completeModule, getLearnerSession, type QuizResult, submitQuiz } from "@/lib/learner";
import { text, UserError } from "@/lib/validation";

export async function completeModuleAction(form: FormData): Promise<void> {
  const session = await getLearnerSession();
  if (!session) redirect("/learn/expired");
  const enrolmentId = text(form, "enrolmentId");
  const position = Number.parseInt(text(form, "position"), 10);
  if (Number.isInteger(position) && position > 0 && position < 1000) {
    await completeModule(session, enrolmentId, position);
  }
  revalidatePath(`/learn/course/${enrolmentId}`);
}

export type QuizState = { result?: QuizResult; error?: string };

export async function submitQuizAction(_state: QuizState, form: FormData): Promise<QuizState> {
  const session = await getLearnerSession();
  if (!session) redirect("/learn/expired");
  const answers: Record<string, number> = {};
  for (const [key, value] of form.entries()) {
    if (key.startsWith("q:") && typeof value === "string") {
      const n = Number.parseInt(value, 10);
      if (Number.isInteger(n) && n >= 0 && n < 20) answers[key.slice(2)] = n;
    }
  }
  try {
    const result = await submitQuiz(session, text(form, "enrolmentId"), answers);
    return { result };
  } catch (error) {
    if (error instanceof UserError) return { error: error.message };
    console.error("Quiz submission failed:", error instanceof Error ? error.message : error);
    return { error: "Something went wrong. Please try again." };
  }
}
