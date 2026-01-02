-- CreateEnum
CREATE TYPE "CurrencyUnit" AS ENUM ('USD', 'EUR');

-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('INDIVIDUAL', 'ORGANIZATION');

-- CreateEnum
CREATE TYPE "AgentType" AS ENUM ('CHATBOT', 'VOICEBOT', 'CHAT_VOICE_BOT');

-- CreateEnum
CREATE TYPE "DataType" AS ENUM ('TEXT', 'AUDIO');

-- CreateEnum
CREATE TYPE "V2Status" AS ENUM ('ACTIVE', 'DISABLED');

-- CreateTable
CREATE TABLE "AdminAccount" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "status" "V2Status" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorAccount" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "provider" "Provider" NOT NULL,
    "totalTokens" INTEGER NOT NULL DEFAULT 0,
    "remainingTokens" INTEGER NOT NULL DEFAULT 0,
    "status" "V2Status" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VendorAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorPlan" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "validityUntil" TIMESTAMP(3) NOT NULL,
    "tokens" INTEGER NOT NULL,
    "cost" DECIMAL(12,4) NOT NULL,
    "costUnit" "CurrencyUnit" NOT NULL,
    "status" "V2Status" NOT NULL DEFAULT 'ACTIVE',
    "lastUpdatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantAccount" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "accountType" "AccountType" NOT NULL,
    "address" TEXT,
    "organizationName" TEXT,
    "organizationAddress" TEXT,
    "status" "V2Status" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorTenantSubscription" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "tokensGranted" INTEGER NOT NULL,
    "tokensRemaining" INTEGER NOT NULL,
    "costBilled" DECIMAL(12,4) NOT NULL,
    "billedUnit" "CurrencyUnit" NOT NULL,
    "apiKey" TEXT NOT NULL,
    "validTill" TIMESTAMP(3) NOT NULL,
    "status" "V2Status" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUpdatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VendorTenantSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Consumer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "apiKey" TEXT NOT NULL,
    "status" "V2Status" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Consumer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantConsumerSubscription" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "consumerId" TEXT NOT NULL,
    "tokensGranted" INTEGER NOT NULL,
    "tokensRemaining" INTEGER NOT NULL,
    "validTill" TIMESTAMP(3) NOT NULL,
    "status" "V2Status" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantConsumerSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantAgent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "agentType" "AgentType" NOT NULL,
    "systemPrompt" TEXT NOT NULL DEFAULT 'You are a helpful assistant.',
    "tokensUsed" INTEGER NOT NULL DEFAULT 0,
    "incurredCost" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "incurredCostUnit" "CurrencyUnit" NOT NULL DEFAULT 'USD',
    "status" "V2Status" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantAgent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentVendorLink" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "status" "V2Status" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentVendorLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentConsumerTransaction" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "consumerId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "dataType" "DataType" NOT NULL,
    "requestText" TEXT NOT NULL,
    "responseText" TEXT,
    "audioBucket" TEXT,
    "audioKey" TEXT,
    "audioContentType" TEXT,
    "tokensUsed" INTEGER NOT NULL DEFAULT 0,
    "incurredCost" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "incurredCostUnit" "CurrencyUnit" NOT NULL DEFAULT 'USD',
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentConsumerTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "V2IdempotencyRecord" (
    "id" TEXT NOT NULL,
    "consumerId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "responseJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "V2IdempotencyRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdminAccount_email_key" ON "AdminAccount"("email");

-- CreateIndex
CREATE UNIQUE INDEX "VendorAccount_email_key" ON "VendorAccount"("email");

-- CreateIndex
CREATE INDEX "VendorPlan_vendorId_idx" ON "VendorPlan"("vendorId");

-- CreateIndex
CREATE UNIQUE INDEX "TenantAccount_email_key" ON "TenantAccount"("email");

-- CreateIndex
CREATE INDEX "TenantAccount_email_idx" ON "TenantAccount"("email");

-- CreateIndex
CREATE UNIQUE INDEX "VendorTenantSubscription_apiKey_key" ON "VendorTenantSubscription"("apiKey");

-- CreateIndex
CREATE INDEX "VendorTenantSubscription_vendorId_idx" ON "VendorTenantSubscription"("vendorId");

-- CreateIndex
CREATE INDEX "VendorTenantSubscription_tenantId_idx" ON "VendorTenantSubscription"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Consumer_apiKey_key" ON "Consumer"("apiKey");

-- CreateIndex
CREATE INDEX "TenantConsumerSubscription_tenantId_idx" ON "TenantConsumerSubscription"("tenantId");

-- CreateIndex
CREATE INDEX "TenantConsumerSubscription_consumerId_idx" ON "TenantConsumerSubscription"("consumerId");

-- CreateIndex
CREATE UNIQUE INDEX "TenantConsumerSubscription_tenantId_consumerId_key" ON "TenantConsumerSubscription"("tenantId", "consumerId");

-- CreateIndex
CREATE INDEX "TenantAgent_tenantId_idx" ON "TenantAgent"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "TenantAgent_tenantId_name_key" ON "TenantAgent"("tenantId", "name");

-- CreateIndex
CREATE INDEX "AgentVendorLink_vendorId_idx" ON "AgentVendorLink"("vendorId");

-- CreateIndex
CREATE UNIQUE INDEX "AgentVendorLink_agentId_vendorId_key" ON "AgentVendorLink"("agentId", "vendorId");

-- CreateIndex
CREATE INDEX "AgentConsumerTransaction_tenantId_idx" ON "AgentConsumerTransaction"("tenantId");

-- CreateIndex
CREATE INDEX "AgentConsumerTransaction_consumerId_idx" ON "AgentConsumerTransaction"("consumerId");

-- CreateIndex
CREATE INDEX "AgentConsumerTransaction_agentId_idx" ON "AgentConsumerTransaction"("agentId");

-- CreateIndex
CREATE INDEX "AgentConsumerTransaction_vendorId_idx" ON "AgentConsumerTransaction"("vendorId");

-- CreateIndex
CREATE INDEX "V2IdempotencyRecord_consumerId_idx" ON "V2IdempotencyRecord"("consumerId");

-- CreateIndex
CREATE UNIQUE INDEX "V2IdempotencyRecord_consumerId_idempotencyKey_key" ON "V2IdempotencyRecord"("consumerId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "UsageEvent" ADD CONSTRAINT "UsageEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorPlan" ADD CONSTRAINT "VendorPlan_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "VendorAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorTenantSubscription" ADD CONSTRAINT "VendorTenantSubscription_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "VendorAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorTenantSubscription" ADD CONSTRAINT "VendorTenantSubscription_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "TenantAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorTenantSubscription" ADD CONSTRAINT "VendorTenantSubscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "VendorPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantConsumerSubscription" ADD CONSTRAINT "TenantConsumerSubscription_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "TenantAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantConsumerSubscription" ADD CONSTRAINT "TenantConsumerSubscription_consumerId_fkey" FOREIGN KEY ("consumerId") REFERENCES "Consumer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantAgent" ADD CONSTRAINT "TenantAgent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "TenantAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentVendorLink" ADD CONSTRAINT "AgentVendorLink_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "TenantAgent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentVendorLink" ADD CONSTRAINT "AgentVendorLink_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "VendorAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentConsumerTransaction" ADD CONSTRAINT "AgentConsumerTransaction_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "TenantAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentConsumerTransaction" ADD CONSTRAINT "AgentConsumerTransaction_consumerId_fkey" FOREIGN KEY ("consumerId") REFERENCES "Consumer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentConsumerTransaction" ADD CONSTRAINT "AgentConsumerTransaction_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "TenantAgent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentConsumerTransaction" ADD CONSTRAINT "AgentConsumerTransaction_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "VendorAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentConsumerTransaction" ADD CONSTRAINT "AgentConsumerTransaction_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "VendorTenantSubscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
