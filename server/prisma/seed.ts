import { PrismaClient, RecordStatus } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  // Seed a minimal v1 dataset.

  const tenant = await prisma.tenant.upsert({
    where: { apiKey: 'tenant_key_demo_123' },
    update: { name: 'Demo Tenant' },
    create: { name: 'Demo Tenant', apiKey: 'tenant_key_demo_123' },
  })

  const vendor = await prisma.vendor.upsert({
    where: { slug: 'openai' },
    update: { name: 'OpenAI', status: RecordStatus.ACTIVE },
    create: { name: 'OpenAI', slug: 'openai', status: RecordStatus.ACTIVE },
  })

  const accessKey = await prisma.tenantAccessKey.upsert({
    where: { tenantId_name: { tenantId: tenant.id, name: 'OpenAI Key (demo)' } },
    update: {
      vendorId: vendor.id,
      secretArn: 'arn:aws:secretsmanager:us-east-1:123456789012:secret:openai-demo',
      status: RecordStatus.ACTIVE,
    },
    create: {
      tenantId: tenant.id,
      vendorId: vendor.id,
      name: 'OpenAI Key (demo)',
      secretArn: 'arn:aws:secretsmanager:us-east-1:123456789012:secret:openai-demo',
      status: RecordStatus.ACTIVE,
    },
  })

  const mcpServer = await prisma.mcpServer.upsert({
    where: { manifestUrl: 'https://example.com/mcp-server.json' },
    update: {
      tenantId: null,
      name: 'Example MCP Server',
      description: 'Example MCP server entry for local development',
      baseUrl: null,
      tools: [],
      status: RecordStatus.ACTIVE,
    },
    create: {
      tenantId: null,
      name: 'Example MCP Server',
      description: 'Example MCP server entry for local development',
      manifestUrl: 'https://example.com/mcp-server.json',
      baseUrl: null,
      tools: [],
      status: RecordStatus.ACTIVE,
    },
  })

  const agent = await prisma.agent.upsert({
    where: { tenantId_name: { tenantId: tenant.id, name: 'Demo Agent' } },
    update: {
      systemPrompt: 'You are a helpful assistant. Be concise.',
      accessKeyId: accessKey.id,
      status: RecordStatus.ACTIVE,
    },
    create: {
      tenantId: tenant.id,
      name: 'Demo Agent',
      systemPrompt: 'You are a helpful assistant. Be concise.',
      accessKeyId: accessKey.id,
      status: RecordStatus.ACTIVE,
    },
  })

  await prisma.agentMcpServer.upsert({
    where: { agentId_mcpServerId: { agentId: agent.id, mcpServerId: mcpServer.id } },
    update: {},
    create: { agentId: agent.id, mcpServerId: mcpServer.id },
  })

  await prisma.consumer.upsert({
    where: { apiKey: 'consumer_key_demo_123' },
    update: { tenantId: tenant.id, name: 'Demo Consumer', status: RecordStatus.ACTIVE },
    create: {
      tenantId: tenant.id,
      name: 'Demo Consumer',
      apiKey: 'consumer_key_demo_123',
      status: RecordStatus.ACTIVE,
    },
  })

  // eslint-disable-next-line no-console
  console.log('[seed] v1 demo:', {
    tenantApiKey: tenant.apiKey,
    consumerApiKey: 'consumer_key_demo_123',
    vendorId: vendor.id,
    accessKeyId: accessKey.id,
    agentId: agent.id,
    globalMcpServerId: mcpServer.id,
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
