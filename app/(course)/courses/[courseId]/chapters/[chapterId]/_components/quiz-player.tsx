"use client";

import axios from "axios";
import { CheckCircle, ChevronRight, Loader2, RotateCcw, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { playChime, playClips, preloadClips, stopAudio, unlockAudio, useAudioPlayback } from "@/lib/audio/quiz-audio";
import { useLocale, type Messages } from "@/lib/i18n";
import { PERFECT_SCORE, type QuizForPlayer, type QuizSubmitResult } from "@/lib/quiz-dto";
import { optionLetter } from "@/lib/quiz-speech";
import { cn } from "@/lib/utils";

import { CourseProgressBar } from "@/app/(course)/courses/[courseId]/_components/course-progress-bar";
import { ListenButton } from "./listen-button";
import { CELEBRATION_AUDIO_ID, QuizCelebration } from "./quiz-celebration";

type CourseCopy = Messages["course"];

// One entry per grading kind, so a new kind fails to compile until its copy exists.
function introLines(quiz: QuizForPlayer, t: CourseCopy): string[] {
  const { grading } = quiz;
  const lines = ((): string[] => {
    switch (grading.kind) {
      case "SELF_CHECK":
        return [t.quizSelfCheck];
      case "GRADED":
        return [t.quizGradedIntro(grading.passingScore)];
      case "FINAL_EXAM":
        return quiz.showCorrectAnswers ? [t.quizFinalExamIntro, t.quizAnswersAfterPerfect] : [t.quizFinalExamIntro];
      default: {
        const unreachable: never = grading;
        return unreachable;
      }
    }
  })();
  return quiz.allowRetries ? lines : [...lines, t.quizSingleAttempt];
}

function resultCopy(result: QuizSubmitResult, allowRetries: boolean, t: CourseCopy) {
  const { grading, scorePercent: score } = result;
  const points = t.quizPointsEarned(result.earnedPoints, result.totalPoints);
  const withRetry = (line: string, retry: string) => (allowRetries ? `${line} ${retry}` : line);
  switch (grading.kind) {
    case "SELF_CHECK":
      return { passed: true, heading: t.quizComplete(score), body: [t.quizProgressSaved] };
    case "GRADED":
      return result.passed
        ? { passed: true, heading: t.quizPassed(score), body: [points] }
        : {
            passed: false,
            heading: t.quizNotPassed(score),
            body: [points, withRetry(t.quizPassingScoreNeeded(grading.passingScore), t.quizReviewLessonAndRetry)],
          };
    case "FINAL_EXAM":
      return result.passed
        ? { passed: true, heading: t.quizPassed(score), body: [t.quizFinalExamPassed] }
        : {
            passed: false,
            heading: t.quizNotPassed(score),
            body: [points, withRetry(t.quizFinalExamNeeded, t.quizReviewCourseAndRetry)],
          };
    default: {
      const unreachable: never = grading;
      return unreachable;
    }
  }
}

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Finishing the course goes straight to the certificate page, which is its own celebration.
const opensCelebration = (result: QuizSubmitResult) => result.scorePercent >= PERFECT_SCORE && !result.courseCompleted;

function focusAndReveal(target: HTMLElement | null) {
  requestAnimationFrame(() => {
    target?.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    target?.focus({ preventScroll: true });
  });
}

const questionAudioId = (questionId: string) => `q:${questionId}`;
const optionAudioId = (optionId: string) => `o:${optionId}`;
const CELEBRATION_VOICE_DELAY_MS = 150;
const INVITE_WITHOUT_VOICE_MS = 1200;

interface QuizPlayerProps {
  quiz: QuizForPlayer;
  courseId: string;
  nextChapterId?: string;
  /** Course progress in percent; the bar is hidden when undefined. */
  progress?: number;
  /** The spoken "all correct" message in the student's language, when it has been generated. */
  celebrationAudioUrl?: string | null;
  /** Where answers are posted. Only the dev fixture overrides it. */
  submitUrl?: string;
}

export const QuizPlayer = ({
  quiz,
  courseId,
  nextChapterId,
  progress,
  celebrationAudioUrl = null,
  submitUrl = `/api/quizzes/${quiz.id}/submit`,
}: QuizPlayerProps) => {
  const { t } = useLocale();
  const router = useRouter();
  const playback = useAudioPlayback();
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>({});
  const [textAnswers, setTextAnswers] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<QuizSubmitResult | null>(null);
  // Set when the celebration's spoken message ends: the continue button pulses once.
  const [inviteContinue, setInviteContinue] = useState(false);
  // The full-screen celebration; closing it leaves the reviewed answers on the page.
  const [celebrationOpen, setCelebrationOpen] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const hasSubmitted = useRef(false);
  const celebrationRun = useRef(0);

  // Leaving the quiz stops any read-aloud or celebration audio.
  useEffect(() => () => stopAudio(), []);

  // The submit button unmounts with the result, so move focus to what replaced it: the result heading after
  // a submit, the quiz title after a retry.
  useEffect(() => {
    if (!hasSubmitted.current) return;
    // The celebration screen takes focus itself, and hands it to the result heading when it closes.
    if (result && opensCelebration(result)) return;
    focusAndReveal(result ? resultHeadingRef.current : titleRef.current);
  }, [result]);

  const closeCelebration = () => {
    stopAudio();
    setCelebrationOpen(false);
  };

  const toggleOption = (questionId: string, optionId: string, single = false) => {
    setSelectedOptions((current) => {
      if (single) {
        return { ...current, [questionId]: [optionId] };
      }
      const currentIds = current[questionId] || [];
      const nextIds = currentIds.includes(optionId)
        ? currentIds.filter((id) => id !== optionId)
        : [...currentIds, optionId];
      return { ...current, [questionId]: nextIds };
    });
  };

  // Chime, then the spoken message once the chime has faded, then invite the student to continue.
  // Each run is numbered so a retry during the sequence cancels what is left of it.
  const celebrate = async (withVoice: boolean) => {
    const run = ++celebrationRun.current;
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(60);
    await playChime();
    if (run !== celebrationRun.current) return;
    if (withVoice && celebrationAudioUrl) {
      await new Promise((resolve) => setTimeout(resolve, CELEBRATION_VOICE_DELAY_MS));
      if (run !== celebrationRun.current) return;
      await playClips(CELEBRATION_AUDIO_ID, [celebrationAudioUrl]);
    } else {
      await new Promise((resolve) => setTimeout(resolve, INVITE_WITHOUT_VOICE_MS));
    }
    if (run === celebrationRun.current) setInviteContinue(true);
  };

  const submitQuiz = async () => {
    // Inside the tap, before the request: iOS only allows the celebration sound if audio starts here.
    unlockAudio();
    stopAudio();
    if (celebrationAudioUrl) preloadClips([celebrationAudioUrl]);
    try {
      setIsSubmitting(true);
      const response = await axios.post(submitUrl, {
        answers: quiz.questions.map((question) => ({
          questionId: question.id,
          selectedOptionIds: selectedOptions[question.id] || [],
          textAnswer: textAnswers[question.id] || null,
        })),
      });
      const submitted = response.data as QuizSubmitResult;
      hasSubmitted.current = true;
      // The result panel is the confirmation: a polite status region that takes focus. A toast would cover it.
      setResult(submitted);
      setCelebrationOpen(opensCelebration(submitted));
      const allCorrect = submitted.scorePercent >= PERFECT_SCORE;
      // Finishing a quiz can complete the whole course. Prompt the student to
      // their certificate / Maverick page instead of stranding them here.
      if (submitted.courseCompleted) {
        if (allCorrect) void celebrate(false);
        router.push(`/courses/${courseId}/complete`);
      } else {
        if (allCorrect) void celebrate(true);
        router.refresh();
      }
    } catch (error: any) {
      toast.error(error?.response?.data || t.course.quizSubmitError);
    } finally {
      setIsSubmitting(false);
    }
  };

  const retry = () => {
    celebrationRun.current += 1;
    stopAudio();
    setInviteContinue(false);
    setCelebrationOpen(false);
    hasSubmitted.current = true;
    setSelectedOptions({});
    setTextAnswers({});
    setResult(null);
  };

  const outcome = result ? resultCopy(result, quiz.allowRetries, t.course) : null;
  const allCorrect = !!result && result.scorePercent >= PERFECT_SCORE;
  const showQuestionPoints = new Set(quiz.questions.map((question) => question.points)).size > 1;
  const continueTo = result?.courseCompleted
    ? { label: t.course.finishCourse, href: `/courses/${courseId}/complete` }
    : result && nextChapterId
      ? { label: t.course.continueToNext, href: `/courses/${courseId}/chapters/${nextChapterId}` }
      : null;
  const goToNext = continueTo ? () => router.push(continueTo.href) : undefined;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-col gap-4">
        <div>
          <h1 ref={titleRef} tabIndex={-1} className="scroll-mt-24 text-2xl font-bold text-balance">
            {quiz.title}
          </h1>
          {quiz.description && <p className="mt-2 text-muted-foreground text-pretty">{quiz.description}</p>}
          <p className="mt-2 text-sm text-muted-foreground text-pretty">{introLines(quiz, t.course).join(" ")}</p>
        </div>
        {progress !== undefined && <CourseProgressBar value={progress} />}
      </header>

      {result && opensCelebration(result) && outcome && (
        <QuizCelebration
          open={celebrationOpen}
          onClose={closeCelebration}
          onCloseFocus={() => focusAndReveal(resultHeadingRef.current)}
          audioUrl={celebrationAudioUrl}
          invite={inviteContinue}
          onContinue={goToNext}
          continueLabel={continueTo?.label ?? t.course.continueToNext}
          score={outcome.heading}
        />
      )}

      <div role="status" aria-live="polite" className="empty:hidden">
        {outcome && result && (
          <div
            className={cn(
              "rounded-md border bg-muted p-4",
              allCorrect && "border-2 border-[var(--quetzal-500)] bg-[var(--quetzal-100)] dark:bg-secondary",
            )}
          >
            <h2
              ref={resultHeadingRef}
              tabIndex={-1}
              className={cn(
                "flex scroll-mt-24 items-center gap-2 font-medium tabular-nums",
                allCorrect && "text-lg font-bold",
              )}
            >
              {outcome.passed ? (
                <CheckCircle aria-hidden="true" className="h-5 w-5 shrink-0 text-success" />
              ) : (
                <XCircle aria-hidden="true" className="h-5 w-5 shrink-0 text-destructive" />
              )}
              {allCorrect ? t.course.quizAllCorrectTitle : outcome.heading}
            </h2>
            {(allCorrect ? [outcome.heading, ...outcome.body] : outcome.body).map((line) => (
              <p key={line} className="mt-2 text-sm text-muted-foreground tabular-nums text-pretty">
                {line}
              </p>
            ))}
          </div>
        )}
      </div>

      <ol className="flex flex-col gap-4">
        {quiz.questions.map((question, index) => {
          const showAnswers = result?.showCorrectAnswers;
          const key = result?.answerKey.find((item) => item.questionId === question.id);
          const isSingleChoice = !question.allowsMultiple;
          const questionAudio = questionAudioId(question.id);
          // The big speaker reads the question, then every option: index 0 is the question.
          const readingThisQuestion = playback.id === questionAudio;
          const questionUrls = question.audioUrl
            ? [question.audioUrl, ...question.options.flatMap((option) => (option.audioUrl ? [option.audioUrl] : []))]
            : [];
          const optionIndexWithAudio = question.options
            .map((option, optionIndex) => (option.audioUrl ? optionIndex : -1))
            .filter((optionIndex) => optionIndex >= 0);
          const promptId = `quiz-q-${question.id}`;

          return (
            <li key={question.id} className="rounded-md border bg-card p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p
                    id={promptId}
                    className={cn(
                      "rounded-[2px] font-medium text-pretty transition-colors duration-150",
                      readingThisQuestion && playback.index === 0 && !playback.loading && "bg-[var(--naranja-100)] dark:bg-secondary",
                    )}
                  >
                    {index + 1}. {question.prompt}
                  </p>
                  {(question.allowsMultiple || showQuestionPoints) && (
                    <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                      {[
                        showQuestionPoints ? t.course.questionPoints(question.points) : null,
                        question.allowsMultiple ? t.course.selectAllThatApply : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </div>
                <ListenButton
                  id={questionAudio}
                  urls={questionUrls}
                  label={t.course.listenQuestion(index + 1)}
                  size="lg"
                />
              </div>

              {question.type === "FILL_IN_THE_BLANK" ? (
                <Input
                  value={textAnswers[question.id] || ""}
                  onChange={(event) => setTextAnswers((current) => ({ ...current, [question.id]: event.target.value }))}
                  disabled={!!result}
                  className="mt-3"
                  placeholder={t.course.yourAnswer}
                  aria-labelledby={promptId}
                />
              ) : (
                <div role="group" aria-labelledby={promptId} className="mt-3 flex flex-col gap-2">
                  {question.options.map((option, optionIndex) => {
                    const checked = (selectedOptions[question.id] || []).includes(option.id);
                    const letter = optionLetter(optionIndex);
                    const clipIndex = optionIndexWithAudio.indexOf(optionIndex) + 1;
                    const beingRead =
                      (readingThisQuestion && !playback.loading && clipIndex > 0 && clipIndex === playback.index) ||
                      playback.id === optionAudioId(option.id);
                    const isCorrect = showAnswers && key?.correctOptionIds.includes(option.id);
                    return (
                      <div
                        key={option.id}
                        className={cn(
                          "flex items-center gap-2 rounded-md border pr-2 transition-[background-color,border-color,box-shadow] duration-150",
                          "has-[:checked]:border-foreground has-[:checked]:bg-secondary",
                          "has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foreground",
                          beingRead && "border-primary bg-[var(--naranja-050)] shadow-[0_0_0_2px_var(--naranja-500)] dark:bg-secondary",
                        )}
                      >
                        <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5 pl-3 text-sm has-[:disabled]:cursor-default">
                          <input
                            type={isSingleChoice ? "radio" : "checkbox"}
                            name={question.id}
                            checked={checked}
                            disabled={!!result}
                            onChange={() => toggleOption(question.id, option.id, isSingleChoice)}
                            className="size-4 shrink-0 accent-[var(--naranja-600)]"
                          />
                          <span
                            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-foreground bg-card text-xs font-bold"
                          >
                            {letter}
                          </span>
                          <span className="flex min-w-0 flex-col gap-0.5">
                            <span className="text-pretty">{option.content}</span>
                            {isCorrect && <span className="text-xs font-semibold text-success">{t.course.correct}</span>}
                          </span>
                        </label>
                        <ListenButton
                          id={optionAudioId(option.id)}
                          urls={option.audioUrl ? [option.audioUrl] : []}
                          label={t.course.listenOption(letter)}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {showAnswers && question.type === "FILL_IN_THE_BLANK" && (
                <p className="mt-3 text-sm text-success">
                  {t.course.correctAnswer(key?.correctTextAnswer ?? null)}
                </p>
              )}
              {showAnswers && key?.explanation && (
                <p className="mt-3 text-sm text-muted-foreground">{key.explanation}</p>
              )}
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-3">
        {!result && (
          <Button onClick={submitQuiz} disabled={isSubmitting || quiz.questions.length === 0} size="lg">
            {isSubmitting && <Loader2 className="animate-spin" />}
            {t.course.submitQuiz}
          </Button>
        )}
        {result && quiz.allowRetries && (
          <Button variant="outline" onClick={retry}>
            <RotateCcw />
            {t.course.retryQuiz}
          </Button>
        )}
        {continueTo && (
          <Button
            onClick={goToNext}
            size="lg"
            className={cn(
              "w-full sm:ml-auto sm:w-auto",
              outcome?.passed && "h-14 px-10 text-base [&_svg]:size-5",
            )}
          >
            {continueTo.label}
            <ChevronRight aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
};
