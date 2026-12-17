import { describe, expect, it } from "vitest";

import { MAX_REQUEST_CHARS, MAX_TEXT_CHARS, planGeneration, usageMonth } from "./limits";

const clip = (hash: string, length = 10) => ({ hash, text: "x".repeat(length) });

describe("planGeneration", () => {
  it("never sends text that already has a clip", () => {
    const plan = planGeneration([clip("a"), clip("b")], new Set(["a"]));
    expect(plan.generate.map((request) => request.hash)).toEqual(["b"]);
    expect(plan.stored).toBe(1);
    expect(plan.characters).toBe(10);
  });

  it("sends repeated text once", () => {
    const plan = planGeneration([clip("a"), clip("a"), clip("a")], new Set());
    expect(plan.generate).toHaveLength(1);
    expect(plan.characters).toBe(10);
  });

  it("never sends empty text or text over the per-text cap", () => {
    const plan = planGeneration([clip("empty", 0), clip("long", MAX_TEXT_CHARS + 1), clip("ok", MAX_TEXT_CHARS)], new Set());
    expect(plan.generate.map((request) => request.hash)).toEqual(["ok"]);
    expect(plan.tooLong).toBe(2);
  });

  it("defers what would pass the per-request cap, and keeps filling with shorter text", () => {
    const big = MAX_TEXT_CHARS - 100; // leaves a remainder that "small" fits exactly
    const count = Math.floor(MAX_REQUEST_CHARS / big);
    const requests = Array.from({ length: count + 1 }, (_, i) => clip(`big${i}`, big));
    const plan = planGeneration([...requests, clip("small", MAX_REQUEST_CHARS - count * big)], new Set());
    expect(plan.characters).toBeLessThanOrEqual(MAX_REQUEST_CHARS);
    expect(plan.deferred).toBe(1);
    expect(plan.generate.map((request) => request.hash)).toContain("small");
  });
});

describe("usageMonth", () => {
  it("is the UTC calendar month", () => {
    expect(usageMonth(new Date("2026-12-31T23:30:00-06:00"))).toBe("2027-01");
    expect(usageMonth(new Date("2026-12-11T10:00:00Z"))).toBe("2026-12");
  });
});
