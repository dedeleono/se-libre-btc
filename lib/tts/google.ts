import "server-only";

import type { TtsVoice } from "./voice";

const ENDPOINT = "https://texttospeech.googleapis.com/v1/text:synthesize";
const TIMEOUT_MS = 20_000;

export class TtsRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "TtsRequestError";
  }
}

export function getTtsApiKey(): string | null {
  return process.env.GOOGLE_TTS_API_KEY?.trim() || null;
}

/** One call to Google Cloud Text-to-Speech. Returns MP3 bytes. The key is sent in a header, never logged. */
export async function synthesizeSpeech(text: string, voice: TtsVoice, apiKey: string): Promise<Buffer> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: voice.languageCode, name: voice.name },
      audioConfig: { audioEncoding: "MP3", speakingRate: voice.speakingRate },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });

  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = (await response.json()) as { error?: { message?: string } };
      detail = body.error?.message ?? detail;
    } catch {
      // Keep the status text.
    }
    throw new TtsRequestError(`Google TTS ${response.status}: ${detail}`, response.status);
  }

  const body = (await response.json()) as { audioContent?: string };
  if (!body.audioContent) {
    throw new TtsRequestError("Google TTS returned no audio", 502);
  }
  return Buffer.from(body.audioContent, "base64");
}
