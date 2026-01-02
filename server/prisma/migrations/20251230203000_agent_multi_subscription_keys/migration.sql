-- CreateTable
CREATE TABLE "TenantAgentSubscription" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "priority" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TenantAgentSubscription_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE UNIQUE INDEX "TenantAgentSubscription_agentId_priority_key" ON "TenantAgentSubscription"("agentId", "priority");
CREATE UNIQUE INDEX "TenantAgentSubscription_agentId_subscriptionId_key" ON "TenantAgentSubscription"("agentId", "subscriptionId");
CREATE INDEX "TenantAgentSubscription_subscriptionId_idx" ON "TenantAgentSubscription"("subscriptionId");

-- FKs
ALTER TABLE "TenantAgentSubscription" ADD CONSTRAINT "TenantAgentSubscription_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "TenantAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TenantAgentSubscription" ADD CONSTRAINT "TenantAgentSubscription_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "VendorTenantSubscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;
