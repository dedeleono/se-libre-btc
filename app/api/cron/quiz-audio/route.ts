import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import { syncAllQuizAudio } from "@/lib/tts/clips";

// Vercel Cron (vercel.json) calls this nightly. The whole course takes about two minutes;
// stop starting new quizzes well before the function limit, and the next night continues.
export const maxDuration = 300;
const TIME_BUDGET_MS = 240_000;

/** Vercel sends `Authorization: Bearer $CRON_SECRET` on cron calls. Without the secret set, nothing runs. */
function isCronRequest(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Creates the read-aloud audio every quiz is missing, within the limits in lib/tts/limits.ts. */
export async function GET(req: Request) {
  if (!isCronRequest(req)) return new NextResponse("Unauthorized", { status: 401 });
  const result = await syncAllQuizAudio(Date.now() + TIME_BUDGET_MS);
  console.info("[TTS_BACKFILL]", JSON.stringify(result));
  return NextResponse.json(result);
}
