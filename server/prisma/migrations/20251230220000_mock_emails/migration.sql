-- CreateTable
CREATE TABLE IF NOT EXISTS "MockEmail" (
  "id" TEXT NOT NULL,
  "toEmail" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "bodyText" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "MockEmail_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MockEmail_toEmail_idx" ON "MockEmail"("toEmail");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MockEmail_createdAt_idx" ON "MockEmail"("createdAt");
