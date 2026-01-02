import {
  PrismaClient,
  Provider,
  V2Status,
  AccountType,
  AgentType,
  CurrencyUnit,
  SubscriptionValidityUnit,
} from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  // Tenants (API keys are stable so README can reference them)
  const t1 = await prisma.tenant.upsert({
    where: { apiKey: 'tenant_key_acme_123' },
    update: { name: 'Acme Corp' },
    create: { name: 'Acme Corp', apiKey: 'tenant_key_acme_123' },
  })

  const t2 = await prisma.tenant.upsert({
    where: { apiKey: 'tenant_key_umbrella_456' },
    update: { name: 'Umbrella LLC' },
    create: { name: 'Umbrella LLC', apiKey: 'tenant_key_umbrella_456' },
  })

  // Agents (3 total, different provider/fallback)
  await prisma.agent.upsert({
    where: { tenantId_name: { tenantId: t1.id, name: 'Support Bot' } },
    update: {
      primaryProvider: Provider.vendorA,
      fallbackProvider: Provider.vendorB,
      systemPrompt: 'You are a helpful customer support agent. Be concise.',
      enabledTools: [],
    },
    create: {
      tenantId: t1.id,
      name: 'Support Bot',
      primaryProvider: Provider.vendorA,
      fallbackProvider: Provider.vendorB,
      systemPrompt: 'You are a helpful customer support agent. Be concise.',
      enabledTools: [],
    },
  })

  await prisma.agent.upsert({
    where: { tenantId_name: { tenantId: t1.id, name: 'Billing Bot' } },
    update: {
      primaryProvider: Provider.vendorB,
      fallbackProvider: null,
      systemPrompt: 'You help with invoices and payments. Ask clarifying questions.',
      enabledTools: ['InvoiceLookup'],
    },
    create: {
      tenantId: t1.id,
      name: 'Billing Bot',
      primaryProvider: Provider.vendorB,
      fallbackProvider: null,
      systemPrompt: 'You help with invoices and payments. Ask clarifying questions.',
      enabledTools: ['InvoiceLookup'],
    },
  })

  await prisma.agent.upsert({
    where: { tenantId_name: { tenantId: t2.id, name: 'Sales Bot' } },
    update: {
      primaryProvider: Provider.vendorA,
      fallbackProvider: null,
      systemPrompt: 'You are a sales assistant. Be friendly and persuasive.',
      enabledTools: [],
    },
    create: {
      tenantId: t2.id,
      name: 'Sales Bot',
      primaryProvider: Provider.vendorA,
      fallbackProvider: null,
      systemPrompt: 'You are a sales assistant. Be friendly and persuasive.',
      enabledTools: [],
    },
  })

  // ----------------------------
  // V2 seed (JWT tenants + consumer api keys + vendor/tenant subscriptions)
  // ----------------------------

  const passwordHash = await bcrypt.hash('TempPassword123!', 10)

  await prisma.adminAccount.upsert({
    where: { email: 'admin@example.com' },
    update: {
      name: 'Demo Admin',
      status: V2Status.ACTIVE,
    },
    create: {
      name: 'Demo Admin',
      email: 'admin@example.com',
      passwordHash,
      status: V2Status.ACTIVE,
    },
  })

  const vendor = await prisma.vendorAccount.upsert({
    where: { email: 'vendorA@example.com' },
    update: {
      name: 'Vendor A',
      provider: Provider.vendorA,
      apiKey: 'vendor_key_vendorA_123',
      totalTokens: 1_000_000,
      remainingTokens: 1_000_000,
      status: V2Status.ACTIVE,
    },
    create: {
      name: 'Vendor A',
      email: 'vendorA@example.com',
      passwordHash,
      provider: Provider.vendorA,
      apiKey: 'vendor_key_vendorA_123',
      totalTokens: 1_000_000,
      remainingTokens: 1_000_000,
      status: V2Status.ACTIVE,
    },
  })

  const plan = await prisma.vendorPlan.upsert({
    where: { id: 'v2_plan_vendorA_monthly' },
    update: {
      vendorId: vendor.id,
      validityAmount: 1,
      validityUnit: SubscriptionValidityUnit.MONTH,
      tokens: 100_000,
      cost: 99.0,
      costUnit: CurrencyUnit.USD,
      status: V2Status.ACTIVE,
    },
    create: {
      id: 'v2_plan_vendorA_monthly',
      vendorId: vendor.id,
      validityAmount: 1,
      validityUnit: SubscriptionValidityUnit.MONTH,
      tokens: 100_000,
      cost: 99.0,
      costUnit: CurrencyUnit.USD,
      status: V2Status.ACTIVE,
    },
  })

  const tenantAccount = await prisma.tenantAccount.upsert({
    where: { email: 'tenant1@example.com' },
    update: {
      name: 'Tenant One',
      accountType: AccountType.ORGANIZATION,
      organizationName: 'Tenant One Org',
      organizationAddress: '123 Demo Street',
      status: V2Status.ACTIVE,
    },
    create: {
      name: 'Tenant One',
      email: 'tenant1@example.com',
      passwordHash,
      accountType: AccountType.ORGANIZATION,
      organizationName: 'Tenant One Org',
      organizationAddress: '123 Demo Street',
      status: V2Status.ACTIVE,
    },
  })

  const subscriptionApiKey = 'tenant_sub_key_tenant1_vendorA_123'
  const subscription = await prisma.vendorTenantSubscription.upsert({
    where: { apiKey: subscriptionApiKey },
    update: {
      vendorId: vendor.id,
      tenantId: tenantAccount.id,
      planId: plan.id,
      tokensGranted: plan.tokens,
      tokensRemaining: plan.tokens,
      costBilled: plan.cost,
      billedUnit: plan.costUnit,
      validTill: new Date(Date.now() + 30 * 24 * 3600 * 1000),
      status: V2Status.ACTIVE,
    },
    create: {
      vendorId: vendor.id,
      tenantId: tenantAccount.id,
      planId: plan.id,
      tokensGranted: plan.tokens,
      tokensRemaining: plan.tokens,
      costBilled: plan.cost,
      billedUnit: plan.costUnit,
      apiKey: subscriptionApiKey,
      validTill: new Date(Date.now() + 30 * 24 * 3600 * 1000),
      status: V2Status.ACTIVE,
    },
  })

  const consumerApiKey = 'consumer_key_demo_123'
  const consumer = await prisma.consumer.upsert({
    where: { apiKey: consumerApiKey },
    update: {
      name: 'Demo Consumer',
      email: 'consumer@example.com',
      status: V2Status.ACTIVE,
    },
    create: {
      name: 'Demo Consumer',
      email: 'consumer@example.com',
      apiKey: consumerApiKey,
      status: V2Status.ACTIVE,
    },
  })

  await prisma.tenantConsumerSubscription.upsert({
    where: { tenantId_consumerId: { tenantId: tenantAccount.id, consumerId: consumer.id } },
    update: {
      tokensGranted: 10_000,
      tokensRemaining: 10_000,
      validTill: new Date(Date.now() + 30 * 24 * 3600 * 1000),
      status: V2Status.ACTIVE,
    },
    create: {
      tenantId: tenantAccount.id,
      consumerId: consumer.id,
      tokensGranted: 10_000,
      tokensRemaining: 10_000,
      validTill: new Date(Date.now() + 30 * 24 * 3600 * 1000),
      status: V2Status.ACTIVE,
    },
  })

  const v2Agent = await prisma.tenantAgent.upsert({
    where: { tenantId_name: { tenantId: tenantAccount.id, name: 'V2 Demo Chatbot' } },
    update: {
      agentType: AgentType.CHATBOT,
      systemPrompt: 'You are a helpful assistant. Be concise.',
      vendorSubscriptionId: subscription.id,
      status: V2Status.ACTIVE,
    },
    create: {
      tenantId: tenantAccount.id,
      name: 'V2 Demo Chatbot',
      agentType: AgentType.CHATBOT,
      systemPrompt: 'You are a helpful assistant. Be concise.',
      vendorSubscriptionId: subscription.id,
      status: V2Status.ACTIVE,
    },
  })

  await prisma.agentVendorLink.upsert({
    where: { agentId_vendorId: { agentId: v2Agent.id, vendorId: vendor.id } },
    update: { status: V2Status.ACTIVE },
    create: { agentId: v2Agent.id, vendorId: vendor.id, status: V2Status.ACTIVE },
  })

  await prisma.tenantAgentSubscription.upsert({
    where: { agentId_subscriptionId: { agentId: v2Agent.id, subscriptionId: subscription.id } },
    update: { priority: 1 },
    create: { agentId: v2Agent.id, subscriptionId: subscription.id, priority: 1 },
  })

  // ----------------------------
  // Rate limits (keys stored upon creation)
  // ----------------------------

  const defaults = await prisma.defaultRateLimitForUserType.findMany()
  const defaultsByType = new Map(defaults.map((d) => [d.userType, d.maxRequestsLimitPerSecond]))
  const defaultVendor = defaultsByType.get('VENDOR') ?? 1000
  const defaultTenant = defaultsByType.get('TENANT') ?? 1000
  const defaultConsumer = defaultsByType.get('CONSUMER') ?? 10

  await prisma.rateLimit.upsert({
    where: { apiKey: vendor.apiKey },
    update: { userType: 'VENDOR', maxRequestsAllowedPerSecond: defaultVendor },
    create: {
      apiKey: vendor.apiKey,
      userType: 'VENDOR',
      maxRequestsAllowedPerSecond: defaultVendor,
    },
  })

  await prisma.rateLimit.upsert({
    where: { apiKey: subscription.apiKey },
    update: { userType: 'TENANT', maxRequestsAllowedPerSecond: defaultTenant },
    create: {
      apiKey: subscription.apiKey,
      userType: 'TENANT',
      maxRequestsAllowedPerSecond: defaultTenant,
    },
  })

  await prisma.rateLimit.upsert({
    where: { apiKey: consumer.apiKey },
    update: { userType: 'CONSUMER', maxRequestsAllowedPerSecond: defaultConsumer },
    create: {
      apiKey: consumer.apiKey,
      userType: 'CONSUMER',
      maxRequestsAllowedPerSecond: defaultConsumer,
    },
  })

  // eslint-disable-next-line no-console
  console.log('[seed] V2 demo keys:', {
    adminLoginEmail: 'admin@example.com',
    adminLoginPassword: 'TempPassword123!',
    vendorLoginEmail: 'vendorA@example.com',
    vendorLoginPassword: 'TempPassword123!',
    vendorApiKey: vendor.apiKey,
    tenantLoginEmail: 'tenant1@example.com',
    tenantLoginPassword: 'TempPassword123!',
    tenantSubscriptionApiKey: subscription.apiKey,
    consumerApiKey: consumer.apiKey,
    v2AgentId: v2Agent.id,
  })
}

main()
  .then(async () => {
    await prisma.$disconnect()
  })
  .catch(async (e) => {
    // eslint-disable-next-line no-console
    console.error(e)
    await prisma.$disconnect()
    process.exit(1)
  })
