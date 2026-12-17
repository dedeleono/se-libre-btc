import "server-only";

import { PutObjectCommand } from "@aws-sdk/client-s3";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import { messages, type Locale } from "@/lib/i18n/messages";
import { optionSpeechText, questionSpeechText } from "@/lib/quiz-speech";
import { getS3Client, getStorageConfig } from "@/lib/s3";

import { getTtsApiKey, synthesizeSpeech } from "./google";
import { MONTHLY_CHAR_CAP, planGeneration, usageMonth, type ClipRequest } from "./limits";
import { QUIZ_CONTENT_LOCALE, ttsClipHash, ttsStorageKey, ttsVoice, type TtsVoice } from "./voice";

const CONCURRENCY = 4;
const LOCALES: Locale[] = ["es", "en"];

type VoicedRequest = ClipRequest & { voice: TtsVoice };

function clipRequest(text: string, voice: TtsVoice): VoicedRequest {
  return { hash: ttsClipHash(text, voice), text, voice };
}

/**
 * Clips are always served through the same-origin file proxy: the player fetches and decodes them
 * with Web Audio, which needs CORS on a cross-origin bucket, and the files are small and immutable.
 */
export function ttsClipUrl(storageKey: string): string {
  return `/api/s3/file/${storageKey.split("/").map(encodeURIComponent).join("/")}`;
}

/** Stored clip URLs by hash. Missing hashes are simply absent: the player hides that speaker. */
export async function findClipUrls(hashes: string[]): Promise<Map<string, string>> {
  if (hashes.length === 0) return new Map();
  const clips = await prisma.ttsClip.findMany({
    where: { hash: { in: Array.from(new Set(hashes)) } },
    select: { hash: true, storageKey: true },
  });
  return new Map(clips.map((clip) => [clip.hash, ttsClipUrl(clip.storageKey)]));
}

export function celebrationRequest(locale: Locale): VoicedRequest {
  return clipRequest(messages[locale].course.quizAllCorrectSpoken, ttsVoice(locale));
}

type QuizText = { questions: { prompt: string; type: string; options: { content: string }[] }[] };

/** Every clip one quiz needs: each question, each option ("Opción A. …"), and the celebration message. */
export function quizClipRequests(quiz: QuizText): VoicedRequest[] {
  const voice = ttsVoice(QUIZ_CONTENT_LOCALE);
  const requests: VoicedRequest[] = [];
  for (const question of quiz.questions) {
    requests.push(clipRequest(questionSpeechText(question.prompt), voice));
    if (question.type === "FILL_IN_THE_BLANK") continue;
    question.options.forEach((option, index) => requests.push(clipRequest(optionSpeechText(option.content, index), voice)));
  }
  for (const locale of LOCALES) requests.push(celebrationRequest(locale));
  return requests;
}

/** Reserve characters in this month's budget. Atomic: concurrent saves cannot both slip under the cap. */
async function reserveMonthlyCharacters(characters: number): Promise<boolean> {
  const month = usageMonth(new Date());
  await prisma.ttsUsage.upsert({ where: { month }, create: { month, characters: 0 }, update: {} });
  const reserved = await prisma.ttsUsage.updateMany({
    where: { month, characters: { lte: MONTHLY_CHAR_CAP - characters } },
    data: { characters: { increment: characters } },
  });
  return reserved.count === 1;
}

async function refundMonthlyCharacters(characters: number) {
  if (characters <= 0) return;
  await prisma.ttsUsage.updateMany({
    where: { month: usageMonth(new Date()) },
    data: { characters: { decrement: characters } },
  });
}

async function storeClip(request: VoicedRequest, apiKey: string) {
  const audio = await synthesizeSpeech(request.text, request.voice, apiKey);
  const storageKey = ttsStorageKey(request.hash);
  await getS3Client().send(
    new PutObjectCommand({
      Bucket: getStorageConfig().bucketName,
      Key: storageKey,
      Body: audio,
      ContentType: "audio/mpeg",
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  try {
    await prisma.ttsClip.create({
      data: { hash: request.hash, storageKey, voice: request.voice.name, characters: request.text.length },
    });
  } catch (error) {
    // Another save stored the same clip first; the file is identical, so this one is fine too.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
  }
}

export type AudioSyncResult = {
  /** False when GOOGLE_TTS_API_KEY is not set: nothing is generated and quizzes work without audio. */
  enabled: boolean;
  total: number;
  ready: number;
  generated: number;
  failed: number;
  tooLong: number;
  /** Left for the next save because of the per-request cap. */
  deferred: number;
  monthlyCapReached: boolean;
};

/** Generate the missing clips for these requests, within every limit in lib/tts/limits.ts. */
export async function ensureClips(requests: VoicedRequest[]): Promise<AudioSyncResult> {
  const unique = Array.from(new Map(requests.map((request) => [request.hash, request])).values());
  const stored = new Set(
    (
      await prisma.ttsClip.findMany({
        where: { hash: { in: unique.map((request) => request.hash) } },
        select: { hash: true },
      })
    ).map((clip) => clip.hash),
  );
  const plan = planGeneration(unique, stored);
  const result: AudioSyncResult = {
    enabled: true,
    total: unique.length,
    ready: plan.stored,
    generated: 0,
    failed: 0,
    tooLong: plan.tooLong,
    deferred: plan.deferred,
    monthlyCapReached: false,
  };

  const apiKey = getTtsApiKey();
  if (!apiKey) return { ...result, enabled: false };
  if (plan.generate.length === 0) return result;

  if (!(await reserveMonthlyCharacters(plan.characters))) {
    return { ...result, monthlyCapReached: true, deferred: result.deferred + plan.generate.length };
  }

  const byHash = new Map(unique.map((request) => [request.hash, request]));
  let unusedCharacters = 0;
  const queue = plan.generate.map((request) => byHash.get(request.hash)!);

  async function worker() {
    for (let request = queue.shift(); request; request = queue.shift()) {
      try {
        await storeClip(request, apiKey!);
        result.generated += 1;
        result.ready += 1;
      } catch (error) {
        result.failed += 1;
        // Google bills only what it synthesizes, so a failed clip goes back into this month's budget.
        unusedCharacters += request.text.length;
        console.error("[TTS_CLIP]", error instanceof Error ? error.message : error);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
  await refundMonthlyCharacters(unusedCharacters);
  return result;
}

const quizTextSelect = {
  questions: {
    orderBy: { position: "asc" },
    select: { prompt: true, type: true, options: { orderBy: { position: "asc" }, select: { content: true } } },
  },
} satisfies Prisma.QuizSelect;

export async function syncQuizAudio(quizId: string): Promise<AudioSyncResult | null> {
  const quiz = await prisma.quiz.findUnique({ where: { id: quizId }, select: quizTextSelect });
  if (!quiz) return null;
  return ensureClips(quizClipRequests(quiz));
}

// A request can stop at the per-request character cap; a quiz is repeated while each round makes progress.
const MAX_ROUNDS_PER_QUIZ = 5;

export type BackfillResult = {
  enabled: boolean;
  quizzes: number;
  /** Quizzes whose every clip exists (text over the per-text cap aside). */
  complete: number;
  generated: number;
  failed: number;
  monthlyCapReached: boolean;
  /** The time budget ran out; the next run continues where this one stopped. */
  outOfTime: boolean;
};

/**
 * Creates the missing audio of every quiz, so nobody has to open quizzes for it: existing quizzes
 * after the first deploy, clips that failed, and everything again after a voice change. Runs from
 * the nightly cron, within the same limits as a quiz save. Quizzes already complete cost one query.
 */
export async function syncAllQuizAudio(deadline: number): Promise<BackfillResult> {
  const result: BackfillResult = {
    enabled: getTtsApiKey() !== null,
    quizzes: 0,
    complete: 0,
    generated: 0,
    failed: 0,
    monthlyCapReached: false,
    outOfTime: false,
  };
  if (!result.enabled) return result;

  const quizzes = await prisma.quiz.findMany({ orderBy: { createdAt: "asc" }, select: quizTextSelect });
  result.quizzes = quizzes.length;
  for (const quiz of quizzes) {
    if (Date.now() > deadline) {
      result.outOfTime = true;
      break;
    }
    const requests = quizClipRequests(quiz);
    for (let round = 0; round < MAX_ROUNDS_PER_QUIZ; round += 1) {
      const sync = await ensureClips(requests);
      result.generated += sync.generated;
      result.failed += sync.failed;
      if (sync.monthlyCapReached) {
        result.monthlyCapReached = true;
        return result;
      }
      if (sync.ready + sync.tooLong >= sync.total) result.complete += 1;
      if (sync.deferred === 0 || sync.generated === 0 || Date.now() > deadline) break;
    }
  }
  return result;
}

export type AudioStatus = { enabled: boolean; total: number; ready: number };

export async function quizAudioStatus(quizId: string): Promise<AudioStatus | null> {
  const quiz = await prisma.quiz.findUnique({ where: { id: quizId }, select: quizTextSelect });
  if (!quiz) return null;
  const hashes = Array.from(new Set(quizClipRequests(quiz).map((request) => request.hash)));
  const ready = await prisma.ttsClip.count({ where: { hash: { in: hashes } } });
  return { enabled: getTtsApiKey() !== null, total: hashes.length, ready };
}

/**
 * Audio for the quiz player in one query: a resolver from spoken text to clip URL, and the
 * celebration message in the student's language. Never generates anything.
 */
export async function quizPlayerAudio(quiz: QuizText, locale: Locale) {
  const voice = ttsVoice(QUIZ_CONTENT_LOCALE);
  const celebration = celebrationRequest(locale);
  let urls = new Map<string, string>();
  try {
    urls = await findClipUrls([...quizClipRequests(quiz).map((request) => request.hash), celebration.hash]);
  } catch (error) {
    // Audio is an extra: a failed lookup must never keep a student from taking the quiz.
    console.error("[TTS_LOOKUP]", error);
  }
  return {
    audioUrl: (speechText: string) => urls.get(ttsClipHash(speechText, voice)) ?? null,
    celebrationAudioUrl: urls.get(celebration.hash) ?? null,
  };
}
