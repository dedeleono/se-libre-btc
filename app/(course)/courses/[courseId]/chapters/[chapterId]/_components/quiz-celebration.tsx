"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Check, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, type CSSProperties } from "react";

import { useLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { ListenButton } from "./listen-button";

// Brand colors (globals.css): naranja, maíz, quetzal, crema, terracota, bright on the volcán background.
const CONFETTI_COLORS = ["#F7931A", "#E2B23A", "#1A8765", "#FBF6EE", "#C0573B"];

export const CELEBRATION_AUDIO_ID = "celebration";

interface QuizCelebrationProps {
  open: boolean;
  /** Closing keeps the student on the quiz, with their reviewed answers. */
  onClose: () => void;
  /** Where focus goes after closing; defaults to what opened it, which no longer exists. */
  onCloseFocus: () => void;
  /** The spoken "all correct" message; the replay button hides when it doesn't exist yet. */
  audioUrl: string | null;
  /** Set once the spoken message has finished: the continue button pulses once to draw the eye. */
  invite: boolean;
  onContinue?: () => void;
  continueLabel: string;
  /** The score line, e.g. "Aprobaste con 100 %". */
  score: string;
}

/** "¡Todas correctas!": the last word in naranja, like the brand's display headlines. */
function TwoToneTitle({ text }: { text: string }) {
  const split = text.lastIndexOf(" ");
  if (split < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, split + 1)}
      <span className="text-[var(--naranja-500)]">{text.slice(split + 1)}</span>
    </>
  );
}

const stagger = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

async function fireConfetti(badge: DOMRect | undefined, isCancelled: () => boolean) {
  const { default: confetti } = await import("canvas-confetti");
  if (isCancelled()) return;
  const shared = { colors: CONFETTI_COLORS, disableForReducedMotion: true, ticks: 220, gravity: 1, scalar: 1 };
  // Two cannons from the bottom corners, aimed up and in, then a burst from the check mark.
  void confetti({ ...shared, particleCount: 55, angle: 60, spread: 60, startVelocity: 62, origin: { x: 0, y: 0.95 } });
  void confetti({ ...shared, particleCount: 55, angle: 120, spread: 60, startVelocity: 62, origin: { x: 1, y: 0.95 } });
  if (badge) {
    void confetti({
      ...shared,
      particleCount: 45,
      spread: 360,
      startVelocity: 30,
      ticks: 140,
      scalar: 0.85,
      origin: {
        x: (badge.left + badge.width / 2) / window.innerWidth,
        y: (badge.top + badge.height / 2) / window.innerHeight,
      },
    });
  }
}

/**
 * The full-screen "all correct" moment: chime, a big message, the message read aloud, and one
 * obvious way forward. A modal dialog, so focus stays inside, Escape closes it and the page behind
 * doesn't scroll. Closing it shows the quiz with the reviewed answers.
 */
export function QuizCelebration({
  open,
  onClose,
  onCloseFocus,
  audioUrl,
  invite,
  onContinue,
  continueLabel,
  score,
}: QuizCelebrationProps) {
  const { t } = useLocale();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const badgeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    // Wait for the badge to land (see .dl-cel-badge) so the burst comes out of it.
    const timer = window.setTimeout(() => {
      void fireConfetti(badgeRef.current?.getBoundingClientRect(), () => cancelled);
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open]);

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby="quiz-celebration-body"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            headingRef.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onCloseFocus();
          }}
          className="dl-cel fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-[var(--volcan-900)] text-[var(--crema-050)] focus:outline-none"
        >
          {/* Sunburst and grain sit behind everything and never take pointer events. */}
          <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
            <div className="dl-cel-rays absolute left-1/2 top-[36%] size-[220vmax] -translate-x-1/2 -translate-y-1/2" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_34%,rgba(247,147,26,0.38)_0%,rgba(247,147,26,0)_48%)]" />
          </div>

          <Dialog.Close
            aria-label={t.common.close}
            className="absolute right-3 top-3 z-10 inline-flex size-12 items-center justify-center rounded-full border-2 border-transparent text-[var(--crema-050)] transition-colors duration-150 hover:border-[var(--crema-050)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--naranja-500)] sm:right-5 sm:top-5"
          >
            <X aria-hidden="true" className="size-7" />
          </Dialog.Close>

          <div className="relative m-auto flex w-full max-w-3xl flex-col items-center gap-6 px-5 py-16 text-center sm:gap-8 sm:py-20">
            <div
              ref={badgeRef}
              aria-hidden="true"
              className="dl-cel-badge flex size-32 items-center justify-center rounded-full border-[3px] border-[var(--crema-050)] bg-[var(--quetzal-500)] text-white shadow-[6px_6px_0_var(--naranja-500)] sm:size-44"
            >
              <Check strokeWidth={3.5} className="size-20 sm:size-28" />
            </div>

            <div className="flex flex-col items-center gap-4">
              <p
                className="dl-cel-item inline-flex items-center rounded-full border-2 border-[var(--naranja-500)] px-4 py-1.5 text-[var(--naranja-500)] text-sm font-bold uppercase tracking-[0.08em] tabular-nums sm:text-base"
                style={stagger(60)}
              >
                {score}
              </p>
              <Dialog.Title asChild>
                <h2
                  ref={headingRef}
                  tabIndex={-1}
                  className="dl-display dl-cel-item text-balance text-[clamp(3.25rem,2rem+8vw,7.5rem)] leading-[0.9] text-[var(--crema-050)] focus:outline-none"
                  style={stagger(110)}
                >
                  <TwoToneTitle text={t.course.quizAllCorrectTitle} />
                </h2>
              </Dialog.Title>
              <Dialog.Description
                id="quiz-celebration-body"
                className="dl-cel-item text-pretty text-xl font-bold sm:text-3xl"
                style={stagger(170)}
              >
                {t.course.quizAllCorrectBody}
              </Dialog.Description>
            </div>

            <div className="dl-cel-item flex w-full flex-col items-center gap-5 pt-2" style={stagger(240)}>
              {onContinue && (
                <button
                  type="button"
                  onClick={onContinue}
                  className={cn(
                    "inline-flex h-16 w-full max-w-sm items-center justify-center gap-2 rounded-[2px] border-2 border-[var(--naranja-500)] bg-[var(--naranja-500)] px-10 text-lg font-bold uppercase tracking-[0.08em] text-[var(--volcan-900)] shadow-[5px_5px_0_var(--crema-050)] sm:h-[4.5rem] sm:text-xl",
                    "transition-[transform,box-shadow] duration-150 ease-out hover:-translate-x-px hover:-translate-y-px hover:shadow-[6px_6px_0_var(--crema-050)] active:translate-x-[3px] active:translate-y-[3px] active:shadow-[2px_2px_0_var(--crema-050)]",
                    "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[var(--crema-050)]",
                    invite && "dl-invite",
                  )}
                >
                  {continueLabel}
                  <ChevronRight aria-hidden="true" strokeWidth={3} className="size-6" />
                </button>
              )}

              <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
                {audioUrl && (
                  <div className="flex items-center gap-3">
                    <ListenButton
                      id={CELEBRATION_AUDIO_ID}
                      urls={[audioUrl]}
                      label={t.course.listenAgain}
                      size="lg"
                      className="size-14 border-[var(--crema-050)] bg-[var(--volcan-700)] text-[var(--crema-050)] shadow-[3px_3px_0_var(--naranja-500)] focus-visible:outline-[var(--crema-050)] data-[playing]:bg-[var(--naranja-500)] data-[playing]:text-[var(--volcan-900)] dark:bg-[var(--volcan-700)] dark:text-[var(--crema-050)] dark:shadow-[3px_3px_0_var(--naranja-500)] dark:data-[playing]:bg-[var(--naranja-500)] dark:data-[playing]:text-[var(--volcan-900)] [&_svg]:size-7"
                    />
                    <span aria-hidden="true" className="text-sm font-bold uppercase tracking-[0.08em]">
                      {t.course.listenAgain}
                    </span>
                  </div>
                )}
                <Dialog.Close className="min-h-12 px-2 text-base font-bold underline decoration-2 underline-offset-4 hover:decoration-[3px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--crema-050)]">
                  {onContinue ? t.course.quizReviewAnswers : t.common.close}
                </Dialog.Close>
              </div>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
