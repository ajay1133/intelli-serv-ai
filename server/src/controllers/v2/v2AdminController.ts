import type { Request, Response } from 'express'
import { z } from 'zod'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { prisma } from '../../db.js'
import { HttpError } from '../../lib/httpErrors.js'
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { sendMockEmail } from '../../lib/mockEmail.js'
import { createS3Client, readS3ConfigFromEnv } from '../../lib/s3.js'

const userTypeSchema = z.enum(['ADMIN', 'VENDOR', 'TENANT', 'CONSUMER'])

const defaultRateLimitBodySchema = z.object({
  userType: userTypeSchema,
  maxRequestsLimitPerSecond: z.number().int().min(0),
})

const updateDefaultRateLimitBodySchema = z.object({
  maxRequestsLimitPerSecond: z.number().int().min(0),
})

const providerSchema = z.enum(['vendorA', 'vendorB'])
const currencyUnitSchema = z.enum(['USD', 'EUR'])
const accountTypeSchema = z.enum(['INDIVIDUAL', 'ORGANIZATION'])
const validityUnitSchema = z.enum(['DAY', 'MONTH', 'YEAR'])

const createVendorAccountSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  provider: providerSchema.optional().default('vendorA'),
  totalTokens: z.number().int().min(0),
})

const createTenantAccountSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  accountType: accountTypeSchema,
  organizationName: z.string().min(1).optional(),
  organizationAddress: z.string().min(1).optional(),
})

const createVendorTenantSubscriptionSchema = z.object({
  vendorId: z.string().min(1),
  tenantId: z.string().min(1),
  planId: z.string().min(1),
})

const createVendorPlanSchema = z.object({
  vendorId: z.string().min(1),
  validityAmount: z.number().int().min(1),
  validityUnit: validityUnitSchema,
  tokens: z.number().int().min(1),
  cost: z.number().nonnegative(),
  costUnit: currencyUnitSchema,
})

const listAgentsQuerySchema = z
  .object({
    tenantId: z.string().min(1).optional(),
    page: z.coerce.number().int().min(0).optional(),
    pageSize: z.coerce.number().int().min(1).max(200).optional(),
  })
  .default({})

const listVendorPlansQuerySchema = z
  .object({
    vendorId: z.string().min(1).optional(),
    page: z.coerce.number().int().min(0).optional(),
    pageSize: z.coerce.number().int().min(1).max(200).optional(),
  })
  .default({})

const createAdminConsumerSchema = z.object({
  tenantId: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email(),
  tokensGranted: z.number().int().min(1).optional(),
})

const createAdminAgentSchema = z.object({
  tenantId: z.string().min(1),
  name: z.string().min(1),
  agentType: z.enum(['CHATBOT', 'VOICEBOT', 'CHAT_VOICE_BOT']).default('CHATBOT'),
  systemPrompt: z.string().min(1).default('You are a helpful assistant.'),
  subscriptionApiKeys: z.array(z.string().min(1)).optional(),
})

const listMockEmailsQuerySchema = z.object({
  toEmail: z.string().email().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
})

const pageQuerySchema = z
  .object({
    page: z.coerce.number().int().min(0).optional(),
    pageSize: z.coerce.number().int().min(1).max(200).optional(),
  })
  .default({})

const usageHistoryQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).optional(),
    cursor: z.string().min(1).optional(),
    from: z.string().min(1).optional(),
    to: z.string().min(1).optional(),
    tenantIds: z.string().optional(),
    vendorIds: z.string().optional(),
    consumerIds: z.string().optional(),
    agentIds: z.string().optional(),
  })
  .default({})

type UsageCursor = { createdAt: string; id: string }

function parseCsvParam(value: unknown): string[] {
  const raw = Array.isArray(value) ? value.join(',') : value
  if (typeof raw !== 'string') return []
  const trimmed = raw.trim()
  if (!trimmed) return []
  return trimmed
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function parseDateOrThrow(value: string | undefined, field: 'from' | 'to'): Date | null {
  if (!value) return null
  const d = new Date(value)
  if (!Number.isFinite(d.getTime())) throw new HttpError(400, 'INVALID_DATE_RANGE', `Invalid ${field} datetime`)
  return d
}

function encodeCursor(c: UsageCursor): string {
  return Buffer.from(JSON.stringify(c), 'utf8').toString('base64url')
}

function decodeCursor(value: string): UsageCursor {
  try {
    const raw = Buffer.from(value, 'base64url').toString('utf8')
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed.createdAt !== 'string' || typeof parsed.id !== 'string') {
      throw new Error('Invalid cursor shape')
    }
    const d = new Date(parsed.createdAt)
    if (!Number.isFinite(d.getTime())) throw new Error('Invalid cursor date')
    return { createdAt: d.toISOString(), id: parsed.id }
  } catch {
    throw new HttpError(400, 'INVALID_CURSOR', 'Invalid cursor')
  }
}

async function presignAudioPlaybackUrl(key: string | null | undefined): Promise<string | null> {
  if (!key) return null
  const s3Config = readS3ConfigFromEnv()
  if (!s3Config) return null
  const s3 = createS3Client(s3Config)
  const command = new GetObjectCommand({ Bucket: s3Config.bucket, Key: key })
  const expiresInSeconds = Number(process.env.S3_PRESIGN_EXPIRES_SECONDS ?? 900)
  return getSignedUrl(s3, command, { expiresIn: expiresInSeconds })
}

function generateTempPassword(): string {
  // Human-friendly but random enough for a demo.
  return `Temp-${randomBytes(8).toString('hex')}`
}

function generateVendorApiKey(): string {
  return `vendor_key_${randomBytes(16).toString('hex')}`
}

function generateTenantSubscriptionApiKey(tenantId: string, provider: string): string {
  return `tenant_sub_key_${tenantId}_${provider}_${randomBytes(8).toString('hex')}`
}

function randomConsumerApiKey(): string {
  return `consumer_key_${randomBytes(16).toString('hex')}`
}

export async function getAdminOverview(_req: Request, res: Response) {
  const [tenants, vendors, consumers, subscriptions, agents, transactions] = await Promise.all([
    prisma.tenantAccount.count(),
    prisma.vendorAccount.count(),
    prisma.consumer.count(),
    prisma.vendorTenantSubscription.count(),
    prisma.tenantAgent.count(),
    prisma.agentConsumerTransaction.count(),
  ])

  res.json({
    counts: {
      tenants,
      vendors,
      consumers,
      subscriptions,
      agents,
      transactions,
    },
  })
}

export async function listAdminTenants(_req: Request, res: Response) {
  const q = pageQuerySchema.parse(_req.query)
  const page = q.page ?? 0
  const pageSize = q.pageSize ?? 25

  const [total, items] = await Promise.all([
    prisma.tenantAccount.count(),
    prisma.tenantAccount.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: page * pageSize,
      take: pageSize,
      select: {
        id: true,
        name: true,
        email: true,
        accountType: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
  ])

  res.json({ items, total, tenants: items })
}

export async function listAdminVendors(req: Request, res: Response) {
  const q = pageQuerySchema.parse(req.query)
  const page = q.page ?? 0
  const pageSize = q.pageSize ?? 25

  const [total, items] = await Promise.all([
    prisma.vendorAccount.count(),
    prisma.vendorAccount.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: page * pageSize,
      take: pageSize,
      select: {
        id: true,
        name: true,
        email: true,
        provider: true,
        totalTokens: true,
        remainingTokens: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
  ])

  const vendorIds = items.map((v) => v.id)
  const subscriptionCounts = vendorIds.length
    ? await prisma.vendorTenantSubscription.groupBy({
        by: ['vendorId'],
        where: { vendorId: { in: vendorIds } },
        _count: { _all: true },
      })
    : []

  const countByVendorId = new Map(subscriptionCounts.map((g) => [g.vendorId, g._count._all]))
  const enriched = items.map((v) => ({ ...v, subscriptionCount: countByVendorId.get(v.id) ?? 0 }))

  // Backward-compatible response shape: older clients expect `vendors`.
  res.json({ items: enriched, total, vendors: enriched })
}

export async function disableVendorAccount(req: Request, res: Response) {
  const vendorId = z.string().min(1).parse(req.params.vendorId)

  await prisma.vendorAccount.update({
    where: { id: vendorId },
    data: { status: 'DISABLED' },
    select: { id: true },
  })

  res.json({ ok: true })
}

export async function listAdminConsumers(_req: Request, res: Response) {
  const q = pageQuerySchema.parse(_req.query)
  const page = q.page ?? 0
  const pageSize = q.pageSize ?? 25

  const [total, items] = await Promise.all([
    prisma.consumer.count(),
    prisma.consumer.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: page * pageSize,
      take: pageSize,
      select: {
        id: true,
        name: true,
        email: true,
        apiKey: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
  ])

  res.json({ items, total, consumers: items })
}

export async function listAdminTenantAgents(req: Request, res: Response) {
  const q = listAgentsQuerySchema.parse(req.query)
  const page = q.page ?? 0
  const pageSize = q.pageSize ?? 25

  const where = q.tenantId ? { tenantId: q.tenantId } : undefined

  const [total, items] = await Promise.all([
    prisma.tenantAgent.count({ where }),
    prisma.tenantAgent.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: page * pageSize,
      take: pageSize,
      include: { tenant: { select: { id: true, name: true, email: true } } },
    }),
  ])

  res.json({ items, total })
}

export async function listAdminVendorPlans(req: Request, res: Response) {
  const q = listVendorPlansQuerySchema.parse(req.query)
  const page = q.page ?? 0
  const pageSize = q.pageSize ?? 25

  const where = q.vendorId ? { vendorId: q.vendorId } : undefined

  const [total, items] = await Promise.all([
    prisma.vendorPlan.count({ where }),
    prisma.vendorPlan.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: page * pageSize,
      take: pageSize,
      include: { vendor: { select: { id: true, name: true, provider: true, status: true } } },
    }),
  ])

  res.json({ items, total })
}

export async function createVendorPlan(req: Request, res: Response) {
  const body = createVendorPlanSchema.parse(req.body)

  const vendor = await prisma.vendorAccount.findUnique({ where: { id: body.vendorId } })
  if (!vendor || vendor.status !== 'ACTIVE') throw new HttpError(404, 'VENDOR_NOT_FOUND', 'Vendor not found')

  const created = await prisma.vendorPlan.create({
    data: {
      vendorId: body.vendorId,
      validityAmount: body.validityAmount,
      validityUnit: body.validityUnit,
      tokens: body.tokens,
      cost: body.cost,
      costUnit: body.costUnit,
      status: 'ACTIVE',
    },
    include: { vendor: { select: { id: true, name: true, provider: true, status: true } } },
  })

  res.status(201).json({ plan: created })
}

export async function disableTenantAccount(req: Request, res: Response) {
  const tenantId = z.string().min(1).parse(req.params.tenantId)

  await prisma.tenantAccount.update({
    where: { id: tenantId },
    data: { status: 'DISABLED' },
    select: { id: true },
  })

  res.json({ ok: true })
}

export async function disableConsumerAccount(req: Request, res: Response) {
  const consumerId = z.string().min(1).parse(req.params.consumerId)

  await prisma.consumer.update({
    where: { id: consumerId },
    data: { status: 'DISABLED' },
    select: { id: true },
  })

  res.json({ ok: true })
}

export async function disableTenantAgent(req: Request, res: Response) {
  const agentId = z.string().min(1).parse(req.params.agentId)

  await prisma.tenantAgent.update({
    where: { id: agentId },
    data: { status: 'DISABLED' },
    select: { id: true },
  })

  res.json({ ok: true })
}

export async function createTenantConsumerForAdmin(req: Request, res: Response) {
  const body = createAdminConsumerSchema.parse(req.body)

  const tenant = await prisma.tenantAccount.findUnique({ where: { id: body.tenantId } })
  if (!tenant || tenant.status !== 'ACTIVE') throw new HttpError(404, 'TENANT_NOT_FOUND', 'Tenant not found')

  const apiKey = randomConsumerApiKey()
  const tokens = body.tokensGranted ?? 10_000

  const tenantMaxValidTill = await prisma.vendorTenantSubscription.findFirst({
    where: { tenantId: tenant.id, status: 'ACTIVE' },
    orderBy: { validTill: 'desc' },
    select: { validTill: true },
  })

  const validTill = tenantMaxValidTill?.validTill ?? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)

  const created = await prisma.$transaction(async (db) => {
    const consumer = await db.consumer.create({
      data: {
        name: body.name,
        email: body.email,
        apiKey,
        status: 'ACTIVE',
      },
    })

    const tenantConsumerSubscription = await db.tenantConsumerSubscription.create({
      data: {
        tenantId: tenant.id,
        consumerId: consumer.id,
        tokensGranted: tokens,
        tokensRemaining: tokens,
        validTill,
        status: 'ACTIVE',
      },
    })

    return { consumer, tenantConsumerSubscription }
  })

  res.status(201).json({ consumer: created.consumer, tenantConsumerSubscription: created.tenantConsumerSubscription })
}

export async function createTenantAgentForAdmin(req: Request, res: Response) {
  const body = createAdminAgentSchema.parse(req.body)

  const tenant = await prisma.tenantAccount.findUnique({ where: { id: body.tenantId } })
  if (!tenant || tenant.status !== 'ACTIVE') throw new HttpError(404, 'TENANT_NOT_FOUND', 'Tenant not found')

  const subsByKey = new Map<string, { id: string; vendorId: string }>()

  if (body.subscriptionApiKeys?.length) {
    const subs = await prisma.vendorTenantSubscription.findMany({
      where: {
        tenantId: tenant.id,
        apiKey: { in: body.subscriptionApiKeys },
        status: 'ACTIVE',
      },
      select: { id: true, apiKey: true, vendorId: true },
    })
    for (const s of subs) subsByKey.set(s.apiKey, { id: s.id, vendorId: s.vendorId })
  }

  const created = await prisma.$transaction(async (db) => {
    const agent = await db.tenantAgent.create({
      data: {
        tenantId: tenant.id,
        name: body.name,
        agentType: body.agentType,
        systemPrompt: body.systemPrompt,
        status: 'ACTIVE',
      },
    })

    if (body.subscriptionApiKeys?.length) {
      for (let i = 0; i < body.subscriptionApiKeys.length; i++) {
        const key = body.subscriptionApiKeys[i]
        const sub = subsByKey.get(key)
        if (!sub) continue

        await db.tenantAgentSubscription.create({
          data: {
            agentId: agent.id,
            subscriptionId: sub.id,
            priority: i + 1,
          },
        })

        await db.agentVendorLink.upsert({
          where: { agentId_vendorId: { agentId: agent.id, vendorId: sub.vendorId } },
          update: { status: 'ACTIVE' },
          create: { agentId: agent.id, vendorId: sub.vendorId, status: 'ACTIVE' },
        })
      }
    }

    return agent
  })

  res.status(201).json({ agent: created })
}

export async function listAdminSubscriptions(_req: Request, res: Response) {
  const querySchema = z
    .object({
      page: z.coerce.number().int().min(0).optional(),
      pageSize: z.coerce.number().int().min(1).max(200).optional(),
      vendorId: z.string().min(1).optional(),
      from: z.string().min(1).optional(),
      to: z.string().min(1).optional(),
    })
    .default({})

  const q = querySchema.parse(_req.query)
  const page = q.page ?? 0
  const pageSize = q.pageSize ?? 25

  const where: Record<string, unknown> = {}
  if (q.vendorId) where.vendorId = q.vendorId
  if (q.from || q.to) {
    where.createdAt = {
      ...(q.from ? { gte: new Date(q.from) } : {}),
      ...(q.to ? { lte: new Date(q.to) } : {}),
    }
  }

  const [total, items] = await Promise.all([
    prisma.vendorTenantSubscription.count({ where }),
    prisma.vendorTenantSubscription.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: page * pageSize,
      take: pageSize,
      include: {
        vendor: { select: { id: true, name: true, provider: true, status: true } },
        tenant: { select: { id: true, name: true, email: true, status: true } },
        plan: true,
      },
    }),
  ])

  // Backward-compatible response shape: older clients expect `subscriptions`.
  res.json({ items, total, subscriptions: items })
}

export async function createVendorAccount(req: Request, res: Response) {
  const body = createVendorAccountSchema.parse(req.body)

  const tempPassword = generateTempPassword()
  const passwordHash = await bcrypt.hash(tempPassword, 10)
  const apiKey = generateVendorApiKey()

  const created = await prisma.vendorAccount.create({
    data: {
      name: body.name,
      email: body.email,
      passwordHash,
      provider: body.provider,
      apiKey,
      totalTokens: body.totalTokens,
      remainingTokens: body.totalTokens,
      status: 'ACTIVE',
    },
    select: {
      id: true,
      name: true,
      email: true,
      provider: true,
      apiKey: true,
      totalTokens: true,
      remainingTokens: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  })

  await sendMockEmail({
    toEmail: body.email,
    subject: 'Your vendor account temporary password',
    bodyText: `Hello ${body.name},\n\nYour vendor account has been created.\nTemporary password: ${tempPassword}\n\nPlease login and change your password.`,
  })

  // For now, return the generated password since the UI may not expose mock emails.
  res.status(201).json({ vendor: created, tempPassword })
}

export async function createTenantAccount(req: Request, res: Response) {
  const body = createTenantAccountSchema.parse(req.body)

  if (body.accountType === 'ORGANIZATION') {
    if (!body.organizationName || !body.organizationAddress) {
      throw new HttpError(400, 'MISSING_ORG_FIELDS', 'organizationName and organizationAddress are required for ORGANIZATION')
    }
  }

  const tempPassword = generateTempPassword()
  const passwordHash = await bcrypt.hash(tempPassword, 10)

  const created = await prisma.tenantAccount.create({
    data: {
      name: body.name,
      email: body.email,
      passwordHash,
      accountType: body.accountType,
      organizationName: body.organizationName,
      organizationAddress: body.organizationAddress,
      status: 'ACTIVE',
    },
    select: {
      id: true,
      name: true,
      email: true,
      accountType: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  })

  await sendMockEmail({
    toEmail: body.email,
    subject: 'Your tenant account temporary password',
    bodyText: `Hello ${body.name},\n\nYour tenant account has been created.\nTemporary password: ${tempPassword}\n\nPlease login and change your password.`,
  })

  // For now, return the generated password since the UI may not expose mock emails.
  res.status(201).json({ tenant: created, tempPassword })
}

export async function createVendorTenantSubscription(req: Request, res: Response) {
  const body = createVendorTenantSubscriptionSchema.parse(req.body)

  const [vendor, tenant, plan] = await Promise.all([
    prisma.vendorAccount.findUnique({ where: { id: body.vendorId } }),
    prisma.tenantAccount.findUnique({ where: { id: body.tenantId } }),
    prisma.vendorPlan.findUnique({ where: { id: body.planId } }),
  ])

  if (!vendor || vendor.status !== 'ACTIVE') throw new HttpError(404, 'VENDOR_NOT_FOUND', 'Vendor not found')
  if (!tenant || tenant.status !== 'ACTIVE') throw new HttpError(404, 'TENANT_NOT_FOUND', 'Tenant not found')
  if (!plan || plan.status !== 'ACTIVE') throw new HttpError(404, 'PLAN_NOT_FOUND', 'Plan not found')
  if (plan.vendorId !== vendor.id) throw new HttpError(400, 'PLAN_VENDOR_MISMATCH', 'Plan does not belong to this vendor')

  const startedAt = new Date()
  const validTill = (() => {
    const d = new Date(startedAt)
    if (plan.validityUnit === 'DAY') d.setDate(d.getDate() + plan.validityAmount)
    else if (plan.validityUnit === 'MONTH') d.setMonth(d.getMonth() + plan.validityAmount)
    else if (plan.validityUnit === 'YEAR') d.setFullYear(d.getFullYear() + plan.validityAmount)
    return d
  })()

  const apiKey = generateTenantSubscriptionApiKey(tenant.id, vendor.provider)

  const subscription = await prisma.vendorTenantSubscription.create({
    data: {
      vendorId: vendor.id,
      tenantId: tenant.id,
      planId: plan.id,
      tokensGranted: plan.tokens,
      tokensRemaining: plan.tokens,
      costBilled: plan.cost,
      billedUnit: plan.costUnit,
      apiKey,
      validTill,
      status: 'ACTIVE',
    },
    include: {
      vendor: { select: { id: true, name: true, provider: true, status: true } },
      tenant: { select: { id: true, name: true, email: true, status: true } },
      plan: true,
    },
  })

  res.status(201).json({ subscription })
}

export async function listMockEmails(req: Request, res: Response) {
  const query = listMockEmailsQuerySchema.parse(req.query)
  const limit = query.limit ?? 50

  const emails = await prisma.mockEmail.findMany({
    where: query.toEmail ? { toEmail: query.toEmail } : undefined,
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: { id: true, toEmail: true, subject: true, bodyText: true, createdAt: true },
  })

  res.json({ emails })
}

// Admin-wide paginated usage history, filterable by tenantIds, vendorIds, consumerIds.
export async function listAdminUsageHistory(req: Request, res: Response) {
  const subscriptionsCount = await prisma.vendorTenantSubscription.count()
  if (subscriptionsCount === 0) {
    return res.json({ items: [], nextCursor: null })
  }

  const q = usageHistoryQuerySchema.parse(req.query)

  const limit = q.limit ?? 50
  const cursor = q.cursor ? decodeCursor(q.cursor) : null
  const cursorCreatedAt = cursor ? new Date(cursor.createdAt) : null

  const tenantIds = parseCsvParam(q.tenantIds)
  const vendorIds = parseCsvParam(q.vendorIds)
  const consumerIds = parseCsvParam(q.consumerIds)
  const agentIds = parseCsvParam(q.agentIds)

  const to = parseDateOrThrow(q.to, 'to') ?? new Date()
  const from = parseDateOrThrow(q.from, 'from')
  if (from && from.getTime() > to.getTime()) {
    throw new HttpError(400, 'INVALID_DATE_RANGE', '`from` must be <= `to`')
  }

  const rows = await prisma.agentConsumerTransaction.findMany({
    where: {
      ...(from ? { createdAt: { gte: from, lte: to } } : { createdAt: { lte: to } }),
      ...(tenantIds.length ? { tenantId: { in: tenantIds } } : {}),
      ...(vendorIds.length ? { vendorId: { in: vendorIds } } : {}),
      ...(consumerIds.length ? { consumerId: { in: consumerIds } } : {}),
      ...(agentIds.length ? { agentId: { in: agentIds } } : {}),
      ...(cursor && cursorCreatedAt
        ? {
            OR: [{ createdAt: { lt: cursorCreatedAt } }, { createdAt: cursorCreatedAt, id: { lt: cursor.id } }],
          }
        : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    include: {
      agent: { select: { id: true, name: true, agentType: true } },
      tenant: { select: { id: true, name: true, email: true } },
      vendor: { select: { id: true, name: true, provider: true } },
      consumer: { select: { id: true, name: true, email: true } },
    },
  })

  const hasMore = rows.length > limit
  const page = hasMore ? rows.slice(0, limit) : rows
  const last = page.length ? page[page.length - 1] : null
  const nextCursor = hasMore && last ? encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id }) : null

  const items = await Promise.all(
    page.map(async (tx) => {
      const playbackUrl = tx.dataType === 'AUDIO' ? await presignAudioPlaybackUrl(tx.audioKey) : null
      return {
        id: tx.id,
        createdAt: tx.createdAt,
        status: tx.status,
        tenant: tx.tenant,
        vendor: tx.vendor,
        consumer: tx.consumer,
        agent: tx.agent,
        dataType: tx.dataType,
        prompt: tx.requestText,
        responseText: tx.responseText,
        tokensUsed: tx.tokensUsed,
        incurredCost: tx.incurredCost,
        incurredCostUnit: tx.incurredCostUnit,
        audio: tx.dataType === 'AUDIO' ? { s3Key: tx.audioKey, playbackUrl } : null,
      }
    }),
  )

  res.json({ items, nextCursor })
}

export async function listDefaultRateLimits(_req: Request, res: Response) {
  const defaults = await prisma.defaultRateLimitForUserType.findMany({
    orderBy: { userType: 'asc' },
    select: {
      id: true,
      userType: true,
      maxRequestsLimitPerSecond: true,
      createdAt: true,
      updatedAt: true,
    },
  })

  res.json({ defaults })
}

export async function createDefaultRateLimit(req: Request, res: Response) {
  const body = defaultRateLimitBodySchema.parse(req.body)

  const existing = await prisma.defaultRateLimitForUserType.findUnique({
    where: { userType: body.userType },
    select: { id: true },
  })

  if (existing) {
    throw new HttpError(409, 'DEFAULT_RATE_LIMIT_ALREADY_EXISTS', 'Default rate limit already exists for this userType')
  }

  const created = await prisma.defaultRateLimitForUserType.create({
    data: {
      userType: body.userType,
      maxRequestsLimitPerSecond: body.maxRequestsLimitPerSecond,
    },
    select: {
      id: true,
      userType: true,
      maxRequestsLimitPerSecond: true,
      createdAt: true,
      updatedAt: true,
    },
  })

  res.status(201).json({ default: created })
}

export async function updateDefaultRateLimit(req: Request, res: Response) {
  const userType = userTypeSchema.parse(req.params.userType)
  const body = updateDefaultRateLimitBodySchema.parse(req.body)

  const updated = await prisma.defaultRateLimitForUserType.upsert({
    where: { userType },
    update: { maxRequestsLimitPerSecond: body.maxRequestsLimitPerSecond },
    create: { userType, maxRequestsLimitPerSecond: body.maxRequestsLimitPerSecond },
    select: {
      id: true,
      userType: true,
      maxRequestsLimitPerSecond: true,
      createdAt: true,
      updatedAt: true,
    },
  })

  res.json({ default: updated })
}

export async function deleteDefaultRateLimit(req: Request, res: Response) {
  const userType = userTypeSchema.parse(req.params.userType)

  const existing = await prisma.defaultRateLimitForUserType.findUnique({ where: { userType }, select: { id: true } })
  if (!existing) throw new HttpError(404, 'DEFAULT_RATE_LIMIT_NOT_FOUND', 'Default rate limit not found for this userType')

  await prisma.defaultRateLimitForUserType.delete({ where: { userType } })
  res.json({ ok: true })
}
