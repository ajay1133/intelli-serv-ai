-- Rename the AgentConsumerTransaction physical table to the requested CamelCase name.
-- Note: CamelCase identifiers in Postgres are case-sensitive and require quoting.
DO $$
BEGIN
  -- Common current name used by this repo (snake_case)
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'agent_consumer_transactions'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'AgentsConsumersTransactions'
  ) THEN
    ALTER TABLE "agent_consumer_transactions" RENAME TO "AgentsConsumersTransactions";
  END IF;

  -- If an older variant exists (per request wording), rename it too.
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'agents_consumers_transactions'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'AgentsConsumersTransactions'
  ) THEN
    ALTER TABLE "agents_consumers_transactions" RENAME TO "AgentsConsumersTransactions";
  END IF;

  -- If the Prisma default PascalCase table exists, rename it too.
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'AgentConsumerTransaction'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'AgentsConsumersTransactions'
  ) THEN
    ALTER TABLE "AgentConsumerTransaction" RENAME TO "AgentsConsumersTransactions";
  END IF;
END$$;
