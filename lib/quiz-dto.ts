import type { QuizQuestionType } from "@prisma/client";

import { optionDisplayText, optionSpeechText, questionDisplayText, questionSpeechText } from "./quiz-speech";
import { PERFECT_SCORE, quizGrading, type QuizGrading } from "./quiz-scoring";

export { PERFECT_SCORE };

export type QuizQuestionForPlayer = {
  id: string;
  /** Without any number the admin typed in front; the player numbers questions itself. */
  prompt: string;
  type: QuizQuestionType;
  allowsMultiple: boolean;
  points: number;
  /** The question read aloud, or null when its audio hasn't been generated. */
  audioUrl: string | null;
  /** `content` is without any typed "A)" prefix; the player letters options by position. */
  options: { id: string; content: string; audioUrl: string | null }[];
};

/** Finds the stored clip for a spoken text. Without one, the player shows no speaker for it. */
export type ClipUrlResolver = (speechText: string) => string | null;

const noAudio: ClipUrlResolver = () => null;

export type QuizForPlayer = {
  id: string;
  title: string;
  description: string | null;
  allowRetries: boolean;
  showCorrectAnswers: boolean;
  grading: QuizGrading;
  totalPoints: number;
  questions: QuizQuestionForPlayer[];
};

export type QuizAnswerKey = {
  questionId: string;
  correctOptionIds: string[];
  correctTextAnswer: string | null;
  explanation: string | null;
};

export type QuizSubmitResult = {
  attemptId: string;
  scorePercent: number;
  earnedPoints: number;
  totalPoints: number;
  passed: boolean;
  grading: QuizGrading;
  courseId: string;
  courseCompleted: boolean;
  showCorrectAnswers: boolean;
  answerKey: QuizAnswerKey[];
};

type QuestionSource = {
  id: string;
  prompt: string;
  type: QuizQuestionType;
  metadata: unknown;
  points: number;
  options: { id: string; content: string; isCorrect: boolean }[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function allowsMultiple(question: QuestionSource): boolean {
  if (question.type !== "MULTIPLE_CHOICE") return false;
  if (isRecord(question.metadata) && "multipleAnswers" in question.metadata) {
    return question.metadata.multipleAnswers === true;
  }
  return question.options.filter((option) => option.isCorrect).length > 1;
}

export function toQuizForPlayer(
  quiz: {
    id: string;
    title: string;
    description: string | null;
    allowRetries: boolean;
    showCorrectAnswers: boolean;
    passingScore: number;
    questions: QuestionSource[];
  },
  context: { isFinalExam: boolean; audioUrl?: ClipUrlResolver }
): QuizForPlayer {
  const audioUrl = context.audioUrl ?? noAudio;
  return {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description,
    allowRetries: quiz.allowRetries,
    showCorrectAnswers: quiz.showCorrectAnswers,
    grading: quizGrading({ isFinalExam: context.isFinalExam, passingScore: quiz.passingScore }),
    totalPoints: quiz.questions.reduce((sum, question) => sum + question.points, 0),
    questions: quiz.questions.map((question) => ({
      id: question.id,
      prompt: questionDisplayText(question.prompt),
      type: question.type,
      allowsMultiple: allowsMultiple(question),
      points: question.points,
      audioUrl: audioUrl(questionSpeechText(question.prompt)),
      options: question.options.map((option, index) => ({
        id: option.id,
        content: optionDisplayText(option.content),
        audioUrl: question.type === "FILL_IN_THE_BLANK" ? null : audioUrl(optionSpeechText(option.content, index)),
      })),
    })),
  };
}

export function toAnswerKey(
  questions: {
    id: string;
    explanation: string | null;
    metadata: unknown;
    options: { id: string; isCorrect: boolean }[];
  }[]
): QuizAnswerKey[] {
  return questions.map((question) => ({
    questionId: question.id,
    correctOptionIds: question.options.filter((option) => option.isCorrect).map((option) => option.id),
    correctTextAnswer:
      isRecord(question.metadata) && typeof question.metadata.correctAnswer === "string"
        ? question.metadata.correctAnswer
        : null,
    explanation: question.explanation,
  }));
}

export function shouldRevealAnswers(input: {
  showCorrectAnswers: boolean;
  isFinalExam: boolean;
  scorePercent: number;
}): boolean {
  return input.showCorrectAnswers && (!input.isFinalExam || input.scorePercent >= PERFECT_SCORE);
}
