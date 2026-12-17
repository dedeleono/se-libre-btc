import { createHash } from "node:crypto";

import type { Locale } from "@/lib/i18n/messages";

export type TtsVoice = {
  languageCode: string;
  name: string;
  speakingRate: number;
};

// Chirp 3 HD voices share a persona name across languages ("es-US-Chirp3-HD-Aoede",
// "en-US-Chirp3-HD-Aoede"), so one setting picks the same speaker for Spanish and English.
const DEFAULT_PERSONA = "Aoede";
// Slightly slower than normal: the audio is for people who cannot read the text along with it.
const SPEAKING_RATE = 0.9;

const LANGUAGE_CODES: Record<Locale, string> = { es: "es-US", en: "en-US" };

export function ttsVoice(locale: Locale, persona = process.env.GOOGLE_TTS_VOICE): TtsVoice {
  const languageCode = LANGUAGE_CODES[locale];
  const safePersona = persona && /^[A-Za-z]+$/.test(persona) ? persona : DEFAULT_PERSONA;
  return { languageCode, name: `${languageCode}-Chirp3-HD-${safePersona}`, speakingRate: SPEAKING_RATE };
}

/** Quiz content is written in Spanish, so it is always read with the Spanish voice. */
export const QUIZ_CONTENT_LOCALE: Locale = "es";

// Bump when the way text becomes audio changes (encoding, normalisation), to regenerate every clip.
const CLIP_FORMAT_VERSION = 1;

/** Content address of one clip: the same text in the same voice always maps to the same stored file. */
export function ttsClipHash(text: string, voice: TtsVoice): string {
  return createHash("sha256")
    .update(JSON.stringify([CLIP_FORMAT_VERSION, voice.languageCode, voice.name, voice.speakingRate, text]))
    .digest("hex");
}

export function ttsStorageKey(hash: string): string {
  return `assets/audio/tts/${hash}.mp3`;
}
