-- AlterTable
ALTER TABLE "AgentConsumerTransaction" ADD COLUMN     "idempotencyKey" TEXT;

-- AlterTable
ALTER TABLE "V2IdempotencyRecord" ADD COLUMN     "transactionId" TEXT;

-- CreateIndex
CREATE INDEX "AgentConsumerTransaction_idempotencyKey_idx" ON "AgentConsumerTransaction"("idempotencyKey");
