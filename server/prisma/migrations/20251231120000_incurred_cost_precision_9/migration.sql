-- Increase cost precision so small token usage yields non-zero values.

ALTER TABLE "TenantAgent"
  ALTER COLUMN "incurredCost" TYPE DECIMAL(18,9);

ALTER TABLE "AgentConsumerTransaction"
  ALTER COLUMN "incurredCost" TYPE DECIMAL(18,9);
