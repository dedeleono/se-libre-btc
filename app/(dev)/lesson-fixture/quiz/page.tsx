// Dev-only quiz fixture: read-aloud buttons, option letters and the all-correct celebration.
// Answers post to the stub grader in ./submit; audio comes from ./audio, which serves the MP3s in
// FIXTURE_AUDIO_DIR when it is set. Returns 404 in production.
import { QuizPlayer } from "@/app/(course)/courses/[courseId]/chapters/[chapterId]/_components/quiz-player";
import { devFixtureOnly } from "@/lib/dev-fixture";
import { toQuizForPlayer } from "@/lib/quiz-dto";

import { FIXTURE_AUDIO, FIXTURE_QUIZ } from "./data";

export default async function QuizFixturePage(props: { searchParams: Promise<{ audio?: string }> }) {
  devFixtureOnly();
  const { audio = "on" } = await props.searchParams;
  const withAudio = audio !== "off";
  return (
    <div className="dl-app h-full w-full max-w-full overflow-x-clip">
      <div aria-hidden className="fixed inset-y-0 left-0 hidden w-80 border-r-2 border-foreground bg-card md:block" />
      <main className="dl-stamped min-h-screen w-full max-w-full pt-16 md:pl-80">
        <QuizPlayer
          quiz={toQuizForPlayer(FIXTURE_QUIZ, {
            isFinalExam: false,
            audioUrl: withAudio ? (text) => FIXTURE_AUDIO[text] ?? null : undefined,
          })}
          courseId="fixture-course"
          nextChapterId="ch-2"
          progress={40}
          celebrationAudioUrl={withAudio ? "/lesson-fixture/quiz/audio/celebration-es.mp3" : null}
          submitUrl="/lesson-fixture/quiz/submit"
        />
      </main>
    </div>
  );
}
