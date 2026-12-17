// Hard limits on Google Text-to-Speech usage. The Google key belongs to the developer, not the
// client, so the app itself guarantees the bill stays at zero:
// - only admin-guarded routes generate audio; student traffic only downloads stored files,
// - text that already has a clip is never sent again (see ttsClipHash),
// - every text, every request and every calendar month has a character cap.
//
// The whole course is about 29k characters. Chirp 3 HD includes 1M free characters a month, so
// the monthly cap is a fifth of the free tier and about seven times the course.
export const MAX_TEXT_CHARS = 1_000;
export const MAX_REQUEST_CHARS = 12_000;
export const MONTHLY_CHAR_CAP = 200_000;

export type ClipRequest = { hash: string; text: string };

export type GenerationPlan = {
  /** Clips to synthesize, in request order, within the per-text and per-request caps. */
  generate: ClipRequest[];
  /** Characters the clips in `generate` will use. */
  characters: number;
  /** Already stored, so free. */
  stored: number;
  /** Longer than MAX_TEXT_CHARS: never sent. */
  tooLong: number;
  /** Would push this request past MAX_REQUEST_CHARS: left for a later request. */
  deferred: number;
};

export function planGeneration(requests: ClipRequest[], storedHashes: ReadonlySet<string>): GenerationPlan {
  const plan: GenerationPlan = { generate: [], characters: 0, stored: 0, tooLong: 0, deferred: 0 };
  const seen = new Set<string>();

  for (const request of requests) {
    if (seen.has(request.hash)) continue;
    seen.add(request.hash);

    if (storedHashes.has(request.hash)) {
      plan.stored += 1;
    } else if (request.text.length === 0 || request.text.length > MAX_TEXT_CHARS) {
      plan.tooLong += 1;
    } else if (plan.characters + request.text.length > MAX_REQUEST_CHARS) {
      plan.deferred += 1;
    } else {
      plan.generate.push(request);
      plan.characters += request.text.length;
    }
  }

  return plan;
}

/** Calendar month in UTC, the key of TtsUsage. */
export function usageMonth(date: Date): string {
  return date.toISOString().slice(0, 7);
}
