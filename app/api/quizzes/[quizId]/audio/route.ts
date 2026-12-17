import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/api-auth";
import { quizAudioStatus, syncQuizAudio } from "@/lib/tts/clips";

// Generating a quiz's missing clips takes a few seconds; a whole new quiz stays well under a minute.
export const maxDuration = 60;

export async function GET(_req: Request, props: { params: Promise<{ quizId: string }> }) {
  const { quizId } = await props.params;
  const authz = await requireAdminApi();
  if (!authz.ok) return authz.response;

  const status = await quizAudioStatus(quizId);
  if (!status) return new NextResponse("Quiz not found", { status: 404 });
  return NextResponse.json(status);
}

/** Generates audio for any new or changed text in this quiz. Only admins can reach Google TTS. */
export async function POST(_req: Request, props: { params: Promise<{ quizId: string }> }) {
  const { quizId } = await props.params;
  const authz = await requireAdminApi();
  if (!authz.ok) return authz.response;

  const result = await syncQuizAudio(quizId);
  if (!result) return new NextResponse("Quiz not found", { status: 404 });
  return NextResponse.json(result);
}
