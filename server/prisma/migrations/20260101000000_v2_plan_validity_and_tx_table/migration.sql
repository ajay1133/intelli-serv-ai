-- Add vendor plan validity period fields
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SubscriptionValidityUnit') THEN
    CREATE TYPE "SubscriptionValidityUnit" AS ENUM ('DAY', 'MONTH', 'YEAR');
  END IF;
END$$;

ALTER TABLE "VendorPlan"
  ADD COLUMN IF NOT EXISTS "validityAmount" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "validityUnit" "SubscriptionValidityUnit" NOT NULL DEFAULT 'MONTH';

-- Drop the old absolute validity column if it exists
ALTER TABLE "VendorPlan"
  DROP COLUMN IF EXISTS "validityUntil";

-- Rename AgentConsumerTransaction table to snake_case physical name used by @@map
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'AgentConsumerTransaction'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'agent_consumer_transactions'
  ) THEN
    ALTER TABLE "AgentConsumerTransaction" RENAME TO "agent_consumer_transactions";
  END IF;
END$$;

-- Add supporting index used by paginated consumer usage queries
CREATE INDEX IF NOT EXISTS "agent_consumer_transactions_consumerId_createdAt_idx"
  ON "agent_consumer_transactions" ("consumerId", "createdAt");
