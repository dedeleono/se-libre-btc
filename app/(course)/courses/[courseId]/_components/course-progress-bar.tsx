"use client";

import * as ProgressPrimitive from "@radix-ui/react-progress";

import { useLocale } from "@/lib/i18n";

/**
 * Course progress above the lesson: thick, in the brand orange, with the percentage written out.
 * The fill transitions when the value changes, so finishing a lesson visibly moves it forward.
 */
export function CourseProgressBar({ value }: { value: number }) {
  const { t, locale } = useLocale();
  const clamped = Math.min(100, Math.max(0, Math.round(value)));
  const percent = new Intl.NumberFormat(locale === "es" ? "es-GT" : "en-US", {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(clamped / 100);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span id="course-progress-label" className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
          {t.course.courseProgress}
        </span>
        <span aria-hidden="true" className="text-lg font-bold leading-none tabular-nums">
          {percent}
        </span>
      </div>
      <ProgressPrimitive.Root
        value={clamped}
        getValueLabel={() => percent}
        aria-labelledby="course-progress-label"
        className="relative h-4 w-full overflow-hidden rounded-full border-2 border-foreground bg-card"
      >
        <ProgressPrimitive.Indicator
          className="h-full w-full origin-left bg-primary transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
          style={{ transform: `scaleX(${clamped / 100})` }}
        />
      </ProgressPrimitive.Root>
    </div>
  );
}
