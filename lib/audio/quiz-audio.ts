// Client-only audio for quizzes: read-aloud clips and the success chime share one Web Audio context,
// so only one sound plays at a time and every button can show what is playing.
//
// Why Web Audio and not <audio>: the celebration plays after the quiz is submitted, once the
// request has come back. iOS Safari only allows sound started inside a tap, and an awaited
// request loses the tap. A Web Audio context resumed inside the submit tap stays allowed, so
// `unlockAudio()` is called first thing in every tap handler that can lead to sound.

import { useSyncExternalStore } from "react";

export type PlaybackState = {
  /** Which sequence is playing, e.g. "q:<questionId>"; null when nothing is. */
  id: string | null;
  /** Index of the clip playing within the sequence. */
  index: number;
  /** True while the first clip downloads, before any sound. */
  loading: boolean;
};

const IDLE: PlaybackState = { id: null, index: -1, loading: false };
const GAP_BETWEEN_CLIPS_MS = 350;
const CHIME_GAIN = 0.22; // about 13 dB under the voice, so the chime never competes with speech

let context: AudioContext | null = null;
let state: PlaybackState = IDLE;
let playback: { cancelled: boolean; source: AudioBufferSourceNode | null } | null = null;
const listeners = new Set<() => void>();
const buffers = new Map<string, Promise<AudioBuffer>>();

function setState(next: PlaybackState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!context) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
    // iOS 16.4+: play through the speaker even when the ring/silent switch is on, like <audio> does.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback";
  }
  return context;
}

/** Call synchronously inside a tap or click, before any await, so later sound is allowed. */
export function unlockAudio() {
  const ctx = getContext();
  if (!ctx) return;
  if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
  // Older iOS also needs a sound started inside the gesture: one silent sample.
  const source = ctx.createBufferSource();
  source.buffer = ctx.createBuffer(1, 1, 22_050);
  source.connect(ctx.destination);
  source.start(0);
}

function loadClip(url: string): Promise<AudioBuffer> {
  const ctx = getContext();
  if (!ctx) return Promise.reject(new Error("Web Audio unavailable"));
  let pending = buffers.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`Audio ${response.status}`);
        return response.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data));
    pending.catch(() => buffers.delete(url));
    buffers.set(url, pending);
  }
  return pending;
}

/** Start downloading clips before they are needed, e.g. the celebration message on submit. */
export function preloadClips(urls: string[]) {
  urls.forEach((url) => void loadClip(url).catch(() => undefined));
}

export function stopAudio() {
  if (playback) {
    playback.cancelled = true;
    try {
      playback.source?.stop();
    } catch {
      // Already stopped.
    }
    playback = null;
  }
  if (state.id !== null) setState(IDLE);
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Plays the clips in order with a short pause between them, stopping whatever was playing.
 * Resolves "ended" when all clips played, "stopped" when interrupted. A clip that fails to load is
 * skipped, so a missing option never blocks the rest of the question.
 */
export async function playClips(id: string, urls: string[]): Promise<"ended" | "stopped"> {
  stopAudio();
  const ctx = getContext();
  if (!ctx || urls.length === 0) return "ended";
  unlockAudio();

  const current = { cancelled: false, source: null as AudioBufferSourceNode | null };
  playback = current;
  setState({ id, index: 0, loading: true });
  urls.slice(1).forEach((url) => void loadClip(url).catch(() => undefined));

  for (let index = 0; index < urls.length; index += 1) {
    let buffer: AudioBuffer;
    try {
      buffer = await loadClip(urls[index]);
    } catch {
      continue;
    }
    if (current.cancelled) return "stopped";

    setState({ id, index, loading: false });
    await new Promise<void>((resolve) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = () => resolve();
      current.source = source;
      source.start();
    });
    if (current.cancelled) return "stopped";
    if (index < urls.length - 1) await wait(GAP_BETWEEN_CLIPS_MS);
    if (current.cancelled) return "stopped";
  }

  if (playback === current) {
    playback = null;
    setState(IDLE);
  }
  return "ended";
}

/**
 * A short, bright "ding": a rising C major arpeggio (C6, E6, G6) of soft bell tones, synthesized
 * so there is no file to download or fail on a slow connection. Resolves when the tail has faded
 * enough for speech to start without the two overlapping.
 */
export function playChime(): Promise<void> {
  const ctx = getContext();
  if (!ctx) return Promise.resolve();

  const master = ctx.createGain();
  master.gain.value = CHIME_GAIN;
  master.connect(ctx.destination);

  const start = ctx.currentTime + 0.02;
  const notes = [1046.5, 1318.51, 1567.98];
  notes.forEach((frequency, index) => {
    const at = start + index * 0.09;
    const length = index === notes.length - 1 ? 1.1 : 0.5;
    // Fundamental plus a quiet octave: a bell-like tone that stays pleasant on phone speakers.
    for (const [ratio, level] of [
      [1, 1],
      [2, 0.25],
    ] as const) {
      const oscillator = ctx.createOscillator();
      const envelope = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency * ratio;
      envelope.gain.setValueAtTime(0.0001, at);
      envelope.gain.exponentialRampToValueAtTime(level, at + 0.008);
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + length);
      oscillator.connect(envelope).connect(master);
      oscillator.start(at);
      oscillator.stop(at + length + 0.05);
    }
  });

  return wait(800);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAudioPlayback(): PlaybackState {
  return useSyncExternalStore(subscribe, () => state, () => IDLE);
}
