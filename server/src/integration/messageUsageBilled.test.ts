import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { prisma } from '../db.js'
import { app } from '../app.js'

// This integration test expects the DB to be available (works great with docker compose).
// It uses the seeded tenant + agents.

describe('integration: message -> usage billed', () => {
  // Gate DB-backed tests behind an explicit flag.
  // This avoids local failures when DATABASE_URL is set but not usable.
  const hasDatabase = Boolean(process.env.DATABASE_URL) && process.env.RUN_INTEGRATION_TESTS === '1'

  it.skipIf(!hasDatabase)('bills exactly once for an idempotent message send', async () => {
    const apiKey = 'tenant_key_acme_123'

    const tenant = await prisma.tenant.upsert({
      where: { apiKey },
      update: { name: 'Acme Corp' },
      create: { name: 'Acme Corp', apiKey },
    })

    await prisma.agent.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'Support Bot' } },
      update: {
        primaryProvider: 'vendorA',
        fallbackProvider: 'vendorB',
        systemPrompt: 'You are a helpful assistant. Be concise.',
      },
      create: {
        tenantId: tenant.id,
        name: 'Support Bot',
        primaryProvider: 'vendorA',
        fallbackProvider: 'vendorB',
        systemPrompt: 'You are a helpful assistant. Be concise.',
        enabledTools: [],
      },
    })

    const agentsRes = await request(app).get('/v1/agents').set('x-api-key', apiKey)
    expect(agentsRes.status).toBe(200)
    const agentId = agentsRes.body.agents[0].id as string

    const sessionRes = await request(app)
      .post('/v1/sessions')
      .set('x-api-key', apiKey)
      .send({ agentId, customerId: `cust_test_${Date.now()}` })

    expect(sessionRes.status).toBe(201)
    const sessionId = sessionRes.body.sessionId as string

    const before = await prisma.usageEvent.count({ where: { sessionId } })

    const idem = `idem_test_${Date.now()}`

    const send1 = await request(app)
      .post(`/v1/sessions/${sessionId}/messages`)
      .set('x-api-key', apiKey)
      .set('idempotency-key', idem)
      .send({ content: 'hello' })

    expect(send1.status).toBe(200)
    expect(send1.body?.metadata?.usageEventId).toBeTruthy()

    const mid = await prisma.usageEvent.count({ where: { sessionId } })
    expect(mid).toBe(before + 1)

    const send2 = await request(app)
      .post(`/v1/sessions/${sessionId}/messages`)
      .set('x-api-key', apiKey)
      .set('idempotency-key', idem)
      .send({ content: 'hello' })

    expect(send2.status).toBe(200)
    expect(send2.body?.metadata?.usageEventId).toBe(send1.body?.metadata?.usageEventId)

    const after = await prisma.usageEvent.count({ where: { sessionId } })
    expect(after).toBe(mid)
  })
})
