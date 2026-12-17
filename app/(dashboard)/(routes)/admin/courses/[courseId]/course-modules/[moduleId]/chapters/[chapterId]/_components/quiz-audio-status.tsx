"use client";

import axios from "axios";
import { AlertCircle, CheckCircle2, Loader2, RotateCcw, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/lib/i18n";
import type { AudioStatus, AudioSyncResult } from "@/lib/tts/clips";

type Notice = "failed" | "monthlyCap" | null;

const MAX_SYNC_ROUNDS = 5;

interface QuizAudioStatusProps {
  quizId: string;
  /** Incremented by the builder after every question save or delete: creates audio for what changed. */
  syncToken: number;
}

/**
 * Read-aloud audio for this quiz. Audio is created on the server for new or changed text only,
 * when the quiz opens with something missing and after every question save. Nobody has to record
 * anything or press a button, unless creating it failed.
 */
export function QuizAudioStatus({ quizId, syncToken }: QuizAudioStatusProps) {
  const { t } = useLocale();
  const [status, setStatus] = useState<AudioStatus | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [tooLong, setTooLong] = useState(0);
  const inFlight = useRef<Promise<void> | null>(null);

  const sync = useCallback(async () => {
    // Saves can come quickly; run one sync at a time, then one more for whatever changed meanwhile.
    while (inFlight.current) await inFlight.current;
    const run = (async () => {
      setIsSyncing(true);
      try {
        // Each request has a character cap; keep going while a request makes progress and text is left.
        for (let round = 0; round < MAX_SYNC_ROUNDS; round += 1) {
          const { data } = await axios.post<AudioSyncResult>(`/api/quizzes/${quizId}/audio`);
          setStatus({ enabled: data.enabled, total: data.total, ready: data.ready });
          setTooLong(data.tooLong);
          setNotice(data.monthlyCapReached ? "monthlyCap" : data.failed > 0 ? "failed" : null);
          if (data.deferred === 0 || data.generated === 0 || data.monthlyCapReached) break;
        }
      } catch {
        setNotice("failed");
      } finally {
        setIsSyncing(false);
      }
    })();
    inFlight.current = run;
    await run;
    inFlight.current = null;
  }, [quizId]);

  // On open: look first, and create only if something is missing (e.g. quizzes written before audio existed).
  useEffect(() => {
    let cancelled = false;
    axios
      .get<AudioStatus>(`/api/quizzes/${quizId}/audio`)
      .then(({ data }) => {
        if (cancelled) return;
        setStatus(data);
        if (data.enabled && data.ready < data.total) void sync();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [quizId, sync]);

  useEffect(() => {
    if (syncToken > 0) void sync();
  }, [syncToken, sync]);

  if (!status) return null;

  const complete = status.ready >= status.total;
  const message = !status.enabled
    ? t.admin.quizAudioDisabled
    : isSyncing
      ? t.admin.quizAudioGenerating
      : t.admin.quizAudioStatus(status.ready, status.total);
  const Icon = !status.enabled || notice ? AlertCircle : isSyncing ? Loader2 : complete ? CheckCircle2 : Volume2;

  return (
    <section aria-labelledby="quiz-audio-title" className="rounded-md border bg-card p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Volume2 aria-hidden="true" className="h-4 w-4 text-primary" />
            <h3 id="quiz-audio-title" className="font-medium">
              {t.admin.quizAudioTitle}
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">{t.admin.quizAudioDescription}</p>
        </div>
        {status.enabled && !complete && !isSyncing && (
          <Button type="button" variant="outline" onClick={() => void sync()} className="w-full sm:w-auto">
            <RotateCcw aria-hidden="true" className="mr-2 h-4 w-4" />
            {t.admin.quizAudioGenerate}
          </Button>
        )}
      </div>

      <div role="status" aria-live="polite" className="mt-4 flex flex-col gap-1 text-sm">
        <p className="flex items-center gap-2 font-medium tabular-nums">
          <Icon
            aria-hidden="true"
            className={
              isSyncing
                ? "h-4 w-4 animate-spin"
                : !status.enabled || notice
                  ? "h-4 w-4 text-destructive"
                  : complete
                    ? "h-4 w-4 text-success"
                    : "h-4 w-4"
            }
          />
          {message}
        </p>
        {notice === "failed" && <p className="text-muted-foreground">{t.admin.quizAudioFailed}</p>}
        {notice === "monthlyCap" && <p className="text-muted-foreground">{t.admin.quizAudioMonthlyCap}</p>}
        {tooLong > 0 && <p className="text-muted-foreground">{t.admin.quizAudioTooLong(tooLong)}</p>}
      </div>
    </section>
  );
}
