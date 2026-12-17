// Dev-only stub grader for the quiz fixture. Returns 404 in production.
import { NextResponse } from "next/server";

import { devFixtureOnly } from "@/lib/dev-fixture";
import { toAnswerKey, type QuizSubmitResult } from "@/lib/quiz-dto";

import { FIXTURE_QUIZ } from "../data";

export async function POST(req: Request) {
  devFixtureOnly();
  const { answers } = (await req.json()) as { answers: { questionId: string; selectedOptionIds: string[] }[] };
  const earned = FIXTURE_QUIZ.questions.filter((question) => {
    const picked = answers.find((answer) => answer.questionId === question.id)?.selectedOptionIds ?? [];
    const correct = question.options.filter((option) => option.isCorrect).map((option) => option.id);
    return picked.length === correct.length && picked.every((id) => correct.includes(id));
  }).length;
  const total = FIXTURE_QUIZ.questions.length;
  const scorePercent = Math.round((earned / total) * 100);
  const result: QuizSubmitResult = {
    attemptId: "fixture-attempt",
    scorePercent,
    earnedPoints: earned,
    totalPoints: total,
    passed: scorePercent >= FIXTURE_QUIZ.passingScore,
    grading: { kind: "GRADED", passingScore: FIXTURE_QUIZ.passingScore },
    courseId: "fixture-course",
    courseCompleted: false,
    showCorrectAnswers: true,
    answerKey: toAnswerKey(FIXTURE_QUIZ.questions.map((question) => ({ ...question, explanation: null }))),
  };
  return NextResponse.json(result);
}
