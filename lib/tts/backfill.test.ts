import { beforeEach, describe, expect, it, vi } from "vitest";

// In-memory stand-ins for the database, Google and the bucket: what the nightly backfill touches.
const state = vi.hoisted(() => ({
  apiKey: "test-key" as string | null,
  stored: new Set<string>(),
  monthlyRoom: true,
  synthesized: 0,
  quizzes: [] as { questions: { prompt: string; type: string; options: { content: string }[] }[] }[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  prisma: {
    quiz: { findMany: vi.fn(async () => state.quizzes) },
    ttsClip: {
      findMany: vi.fn(async ({ where }: { where: { hash: { in: string[] } } }) =>
        where.hash.in.filter((hash) => state.stored.has(hash)).map((hash) => ({ hash, storageKey: `k/${hash}` })),
      ),
      create: vi.fn(async ({ data }: { data: { hash: string } }) => state.stored.add(data.hash)),
    },
    ttsUsage: {
      upsert: vi.fn(async () => ({})),
      updateMany: vi.fn(async ({ data }: { data: { characters: { increment?: number } } }) => ({
        count: data.characters.increment !== undefined && !state.monthlyRoom ? 0 : 1,
      })),
    },
  },
}));
vi.mock("@/lib/s3", () => ({
  getS3Client: () => ({ send: vi.fn(async () => ({})) }),
  getStorageConfig: () => ({ bucketName: "bucket" }),
}));
vi.mock("./google", () => ({
  getTtsApiKey: () => state.apiKey,
  synthesizeSpeech: vi.fn(async () => {
    state.synthesized += 1;
    return Buffer.from("mp3");
  }),
}));

import { quizClipRequests, syncAllQuizAudio } from "./clips";

const quiz = (name: string) => ({
  questions: [{ prompt: `¿${name}?`, type: "MULTIPLE_CHOICE", options: [{ content: `${name}: sí` }, { content: `${name}: no` }] }],
});
const later = () => Date.now() + 60_000;

beforeEach(() => {
  state.apiKey = "test-key";
  state.stored = new Set();
  state.monthlyRoom = true;
  state.synthesized = 0;
  state.quizzes = [quiz("Uno"), quiz("Dos")];
});

describe("syncAllQuizAudio", () => {
  it("does nothing without an API key", async () => {
    state.apiKey = null;
    const result = await syncAllQuizAudio(later());
    expect(result).toMatchObject({ enabled: false, generated: 0 });
    expect(state.synthesized).toBe(0);
  });

  it("creates every missing clip of every quiz, once", async () => {
    const result = await syncAllQuizAudio(later());
    // Per quiz: question + 2 options; the es/en celebration clips are shared by both quizzes.
    expect(result).toMatchObject({ enabled: true, quizzes: 2, complete: 2, generated: 8, failed: 0 });
    expect(state.synthesized).toBe(8);

    const again = await syncAllQuizAudio(later());
    expect(again).toMatchObject({ complete: 2, generated: 0 });
    expect(state.synthesized).toBe(8);
  });

  it("only fills the gaps of a quiz that already has audio", async () => {
    quizClipRequests(state.quizzes[0]).forEach((request) => state.stored.add(request.hash));
    const result = await syncAllQuizAudio(later());
    expect(result).toMatchObject({ complete: 2, generated: 3 });
  });

  it("stops when the monthly budget is used up", async () => {
    state.monthlyRoom = false;
    const result = await syncAllQuizAudio(later());
    expect(result).toMatchObject({ monthlyCapReached: true, generated: 0 });
    expect(state.synthesized).toBe(0);
  });

  it("stops starting quizzes once the time budget has passed", async () => {
    const result = await syncAllQuizAudio(Date.now() - 1);
    expect(result).toMatchObject({ outOfTime: true, generated: 0 });
  });
});
