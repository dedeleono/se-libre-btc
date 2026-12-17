-- Read-aloud audio for quiz text, and the monthly character count that caps Google TTS usage.
CREATE TABLE "TtsClip" (
    "id" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "voice" TEXT NOT NULL,
    "characters" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TtsClip_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TtsClip_hash_key" ON "TtsClip"("hash");

CREATE TABLE "TtsUsage" (
    "month" TEXT NOT NULL,
    "characters" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TtsUsage_pkey" PRIMARY KEY ("month")
);

-- Same as every other application table: deny the public Supabase API roles.
ALTER TABLE "TtsClip" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TtsUsage" ENABLE ROW LEVEL SECURITY;
