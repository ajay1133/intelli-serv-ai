-- CreateEnum
CREATE TYPE "UserType" AS ENUM ('ADMIN', 'VENDOR', 'TENANT', 'CONSUMER');

-- AlterTable
ALTER TABLE "VendorAccount" ADD COLUMN "apiKey" TEXT;

-- Backfill vendor api keys for existing rows (stable, deterministic)
UPDATE "VendorAccount"
SET "apiKey" = 'vend_' || md5("id")
WHERE "apiKey" IS NULL;

ALTER TABLE "VendorAccount" ALTER COLUMN "apiKey" SET NOT NULL;

-- CreateTable
CREATE TABLE "DefaultRateLimitForUserType" (
    "id" TEXT NOT NULL,
    "userType" "UserType" NOT NULL,
    "maxRequestsLimitPerSecond" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DefaultRateLimitForUserType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimit" (
    "id" TEXT NOT NULL,
    "apiKey" TEXT NOT NULL,
    "userType" "UserType" NOT NULL,
    "maxRequestsAllowedPerSecond" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestLimit" (
    "id" TEXT NOT NULL,
    "apiKey" TEXT NOT NULL,
    "lastTrackedPerSecondRequestsIsoTime" TIMESTAMP(3) NOT NULL,
    "lastTrackedPerSecondRequestsCount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RequestLimit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthSession" (
    "id" TEXT NOT NULL,
    "userType" "UserType" NOT NULL,
    "userId" TEXT NOT NULL,
    "refreshTokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuthSession_pkey" PRIMARY KEY ("id")
);

-- Indexes + Uniques
CREATE UNIQUE INDEX "VendorAccount_apiKey_key" ON "VendorAccount"("apiKey");

CREATE UNIQUE INDEX "DefaultRateLimitForUserType_userType_key" ON "DefaultRateLimitForUserType"("userType");

CREATE UNIQUE INDEX "RateLimit_apiKey_key" ON "RateLimit"("apiKey");
CREATE INDEX "RateLimit_userType_idx" ON "RateLimit"("userType");

CREATE UNIQUE INDEX "RequestLimit_apiKey_key" ON "RequestLimit"("apiKey");

CREATE INDEX "AuthSession_userType_userId_idx" ON "AuthSession"("userType", "userId");
CREATE INDEX "AuthSession_expiresAt_idx" ON "AuthSession"("expiresAt");

-- FKs
ALTER TABLE "RequestLimit" ADD CONSTRAINT "RequestLimit_apiKey_fkey" FOREIGN KEY ("apiKey") REFERENCES "RateLimit"("apiKey") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed defaults (as requested: run via migration)
INSERT INTO "DefaultRateLimitForUserType" ("id", "userType", "maxRequestsLimitPerSecond", "updatedAt")
VALUES
  ('default_rl_vendor', 'VENDOR', 1000, CURRENT_TIMESTAMP),
  ('default_rl_tenant', 'TENANT', 1000, CURRENT_TIMESTAMP),
  ('default_rl_consumer', 'CONSUMER', 10, CURRENT_TIMESTAMP)
ON CONFLICT ("userType") DO UPDATE SET
  "maxRequestsLimitPerSecond" = EXCLUDED."maxRequestsLimitPerSecond",
  "updatedAt" = CURRENT_TIMESTAMP;
