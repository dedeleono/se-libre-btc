"use client";

import { Loader2, Square, Volume2 } from "lucide-react";

import { playClips, stopAudio, useAudioPlayback } from "@/lib/audio/quiz-audio";
import { useLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface ListenButtonProps {
  /** Identifies this sequence in the shared player, e.g. "q:<questionId>". */
  id: string;
  urls: string[];
  /** Names what will be read, e.g. "Escuchar la pregunta 1 y sus opciones". */
  label: string;
  size?: "lg" | "sm";
  className?: string;
  onEnded?: () => void;
}

/**
 * A speaker button for people who cannot read the text: tap to hear it, tap again to stop.
 * While it plays, the icon becomes a stop square and a ring pulses around it.
 */
export function ListenButton({ id, urls, label, size = "sm", className, onEnded }: ListenButtonProps) {
  const { t } = useLocale();
  const playback = useAudioPlayback();
  const isActive = playback.id === id;

  if (urls.length === 0) return null;

  const toggle = () => {
    if (isActive) {
      stopAudio();
      return;
    }
    void playClips(id, urls).then((outcome) => {
      if (outcome === "ended") onEnded?.();
    });
  };

  const Icon = isActive ? (playback.loading ? Loader2 : Square) : Volume2;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isActive ? t.course.stopAudio : label}
      title={isActive ? t.course.stopAudio : label}
      data-playing={isActive || undefined}
      className={cn(
        "dl-listen relative inline-flex shrink-0 items-center justify-center rounded-full border-2 border-foreground text-foreground",
        "transition-[background-color,transform] duration-150 ease-out active:scale-[0.94]",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground",
        size === "lg"
          ? "size-12 bg-primary shadow-[2px_2px_0_hsl(var(--foreground))] dark:shadow-[2px_2px_0_var(--naranja-500)] [&_svg]:size-6"
          : "size-10 bg-[var(--naranja-100)] dark:bg-secondary [&_svg]:size-5 after:absolute after:-inset-0.5 after:content-['']",
        isActive && "bg-foreground text-background dark:bg-primary dark:text-primary-foreground",
        className,
      )}
    >
      <Icon aria-hidden="true" className={cn(isActive && playback.loading && "animate-spin", isActive && !playback.loading && "fill-current")} />
    </button>
  );
}
