// Dev-only: serves the quiz fixture's MP3s from FIXTURE_AUDIO_DIR. Returns 404 in production or when unset.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";

import { devFixtureOnly } from "@/lib/dev-fixture";

export async function GET(_req: Request, props: { params: Promise<{ name: string }> }) {
  devFixtureOnly();
  const { name } = await props.params;
  const dir = process.env.FIXTURE_AUDIO_DIR;
  if (!dir || !/^[\w-]+\.mp3$/.test(name)) return new NextResponse(null, { status: 404 });
  try {
    const body = await readFile(join(dir, name));
    return new NextResponse(body, { headers: { "Content-Type": "audio/mpeg" } });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
