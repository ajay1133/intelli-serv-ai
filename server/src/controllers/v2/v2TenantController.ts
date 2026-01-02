import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { randomBytes } from 'node:crypto'
import { prisma } from '../../db.js'
import { HttpError } from '../../lib/httpErrors.js'
import { createS3Client, readS3ConfigFromEnv } from '../../lib/s3.js'

function formatMoneyUpTo9(value: Prisma.Decimal | null | undefined): string {
  if (!value) return '0'
  const fixed = value.toFixed(9)
  return fixed.includes('.') ? fixed.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') : fixed
}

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

const billingQuerySchema = z
  .object({
    from: z.string().optional(),
    to: z.string().optional(),
    vendorIds: z.string().optional(),
    agentIds: z.string().optional(),
    consumerIds: z.string().optional(),
  })
  .default({})

const usageHistoryQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).optional(),
    cursor: z.string().min(1).optional(),
    from: z.string().optional(),
    to: z.string().optional(),
    vendorIds: z.string().optional(),
    agentIds: z.string().optional(),
    consumerIds: z.string().optional(),
  })
  .default({})

type UsageCursor = { createdAt: string; id: string }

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

export async function getTenantBillingOptions(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenantAuth?.tenantId
    if (!tenantId) throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')

    const [subs, agents, consumerSubs] = await Promise.all([
      prisma.vendorTenantSubscription.findMany({
        where: { tenantId },
        select: { vendor: { select: { id: true, name: true, provider: true, status: true } } },
      }),
      prisma.tenantAgent.findMany({
        where: { tenantId, status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
        select: { id: true, name: true, agentType: true, status: true },
      }),
      prisma.tenantConsumerSubscription.findMany({
        where: { tenantId, status: 'ACTIVE' },
        select: { consumer: { select: { id: true, name: true, email: true, status: true } } },
      }),
    ])

    const vendorsMap = new Map<string, { id: string; name: string; provider: string; status: string }>()
    for (const s of subs) {
      if (s.vendor) vendorsMap.set(s.vendor.id, s.vendor as any)
    }

    res.json({
      vendors: Array.from(vendorsMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
      agents,
      consumers: consumerSubs
        .map((s) => s.consumer)
        .filter(Boolean)
        .sort((a, b) => (a?.name ?? '').localeCompare(b?.name ?? '')),
    })
  } catch (err) {
    return next(err)
  }
}

export async function getTenantSubscription(req: Request, res: Response) {
  const tenantSub = req.tenantSubscription!

  const subscription = await prisma.vendorTenantSubscription.findUnique({
    where: { id: tenantSub.subscriptionId },
    include: { plan: true, vendor: { select: { id: true, name: true, provider: true, status: true } } },
  })

  if (!subscription) throw new HttpError(404, 'NOT_FOUND', 'Subscription not found')

  res.json({
    subscription: {
      id: subscription.id,
      apiKey: subscription.apiKey,
      vendorId: subscription.vendorId,
      tenantId: subscription.tenantId,
      status: subscription.status,
      validTill: subscription.validTill,
      tokensGranted: subscription.tokensGranted,
      tokensRemaining: subscription.tokensRemaining,
      plan: subscription.plan,
      vendor: subscription.vendor,
    },
  })
}

export async function listTenantSubscriptions(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenantAuth?.tenantId
    if (!tenantId) throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')

    const rows = await prisma.vendorTenantSubscription.findMany({
      where: { tenantId, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
      include: {
        plan: true,
        vendor: { select: { id: true, name: true, provider: true, status: true } },
      },
    })

    res.json({
      subscriptions: rows.map((subscription) => ({
        id: subscription.id,
        apiKey: subscription.apiKey,
        vendorId: subscription.vendorId,
        tenantId: subscription.tenantId,
        status: subscription.status,
        validTill: subscription.validTill,
        tokensGranted: subscription.tokensGranted,
        tokensRemaining: subscription.tokensRemaining,
        plan: subscription.plan,
        vendor: subscription.vendor,
      })),
    })
  } catch (err) {
    return next(err)
  }
}

export async function getTenantOverview(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenantAuth?.tenantId
    if (!tenantId) throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')

    const [vendorRows, agents, consumers, transactions] = await Promise.all([
      prisma.vendorTenantSubscription.findMany({
        where: { tenantId, status: 'ACTIVE' },
        distinct: ['vendorId'],
        select: { vendorId: true },
      }),
      prisma.tenantAgent.count({ where: { tenantId, status: 'ACTIVE' } }),
      prisma.tenantConsumerSubscription.count({ where: { tenantId, status: 'ACTIVE' } }),
      prisma.agentConsumerTransaction.count({ where: { tenantId } }),
    ])

    res.json({
      counts: {
        vendors: vendorRows.length,
        agents,
        consumers,
        transactions,
      },
    })
  } catch (err) {
    return next(err)
  }
}

export async function listTenantAgents(req: Request, res: Response) {
  const tenantId = req.tenantAuth?.tenantId
  if (!tenantId) throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')

  const agents = await prisma.tenantAgent.findMany({
    where: {
      tenantId,
      status: 'ACTIVE',
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      name: true,
      agentType: true,
      status: true,
      createdAt: true,
      systemPrompt: true,
      subscriptionKeys: {
        orderBy: { priority: 'asc' },
        select: {
          priority: true,
          subscription: {
            select: {
              id: true,
              apiKey: true,
              vendor: { select: { id: true, name: true, provider: true, status: true } },
              status: true,
              validTill: true,
            },
          },
        },
      },
    },
  })

  res.json({ agents })
}

const createAgentSchema = z.object({
  name: z.string().min(1),
  agentType: z.enum(['CHATBOT', 'VOICEBOT', 'CHAT_VOICE_BOT']).default('CHATBOT'),
  systemPrompt: z.string().min(1).default('You are a helpful assistant.'),
  subscriptionApiKeys: z.array(z.string().min(1)).min(1).optional(),
})

const createConsumerSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  // Optional for demo; defaults to 10k like seed.
  tokensGranted: z.number().int().min(1).optional(),
})

function randomConsumerApiKey(): string {
  // Keep a stable-ish prefix for readability.
  return `consumer_key_${randomBytes(16).toString('hex')}`
}

export async function createTenantAgent(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenantAuth?.tenantId
    if (!tenantId) throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')
    const body = createAgentSchema.parse(req.body)

    let requestedKeys = body.subscriptionApiKeys?.map((k) => k.trim()).filter(Boolean)
    if (!requestedKeys?.length) {
      const first = await prisma.vendorTenantSubscription.findFirst({
        where: { tenantId, status: 'ACTIVE', validTill: { gt: new Date() } },
        orderBy: { createdAt: 'asc' },
        select: { apiKey: true },
      })
      if (!first?.apiKey) {
        throw new HttpError(400, 'NO_ACTIVE_SUBSCRIPTIONS', 'No active subscriptions found for this tenant')
      }
      requestedKeys = [first.apiKey]
    }

    const requestedKeysResolved = requestedKeys
    const uniqueKeys = Array.from(new Set(requestedKeys))
    if (uniqueKeys.length !== requestedKeysResolved.length) {
      throw new HttpError(400, 'DUPLICATE_SUBSCRIPTION_KEYS', 'Duplicate subscription API keys are not allowed')
    }

    const subs = await prisma.vendorTenantSubscription.findMany({
      where: { apiKey: { in: uniqueKeys } },
      include: { vendor: { select: { id: true, status: true } } },
    })

    if (subs.length !== uniqueKeys.length) {
      throw new HttpError(400, 'INVALID_SUBSCRIPTION_KEYS', 'One or more subscription API keys are invalid')
    }

    for (const s of subs) {
      if (s.tenantId !== tenantId) {
        throw new HttpError(403, 'FORBIDDEN', 'One or more subscription keys do not belong to this tenant')
      }
      if (s.status !== 'ACTIVE') {
        throw new HttpError(403, 'SUBSCRIPTION_DISABLED', 'One or more subscriptions are disabled')
      }
      if (s.validTill.getTime() <= Date.now()) {
        throw new HttpError(403, 'SUBSCRIPTION_EXPIRED', 'One or more subscriptions are expired')
      }
      if (s.vendor.status !== 'ACTIVE') {
        throw new HttpError(403, 'VENDOR_DISABLED', 'One or more vendors are disabled')
      }
    }

    const subsByKey = new Map(subs.map((s) => [s.apiKey, s]))

    const created = await prisma.$transaction(async (db) => {
      const agent = await db.tenantAgent.create({
        data: {
          tenantId,
          // Keep the legacy single-subscription field pointed at the first key for backwards-compat.
          vendorSubscriptionId: subsByKey.get(uniqueKeys[0]!)!.id,
          name: body.name,
          agentType: body.agentType,
          systemPrompt: body.systemPrompt,
          status: 'ACTIVE',
        },
        select: {
          id: true,
          name: true,
          agentType: true,
          status: true,
          createdAt: true,
          systemPrompt: true,
        },
      })

      for (let i = 0; i < uniqueKeys.length; i++) {
        const key = uniqueKeys[i]!
        const sub = subsByKey.get(key)!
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

      return agent
    })

    res.status(201).json({ agent: created })
  } catch (err: any) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return next(new HttpError(409, 'AGENT_NAME_TAKEN', 'Agent name already exists'))
    }
    return next(err)
  }
}

export async function createTenantConsumer(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenantAuth?.tenantId
    if (!tenantId) throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')
    const body = createConsumerSchema.parse(req.body)

    const tenantSubs = await prisma.vendorTenantSubscription.findMany({
      where: { tenantId, status: 'ACTIVE', validTill: { gt: new Date() } },
      select: { validTill: true },
    })
    if (!tenantSubs.length) {
      throw new HttpError(400, 'NO_ACTIVE_SUBSCRIPTIONS', 'No active subscriptions found for this tenant')
    }
    const validTill = tenantSubs.reduce((max, s) => (s.validTill.getTime() > max.getTime() ? s.validTill : max), tenantSubs[0]!.validTill)

    const apiKey = randomConsumerApiKey()
    const tokens = body.tokensGranted ?? 10_000

    const created = await prisma.$transaction(async (db) => {
      const consumer = await db.consumer.create({
        data: {
          name: body.name,
          email: body.email,
          apiKey,
          status: 'ACTIVE',
        },
      })

      const sub = await db.tenantConsumerSubscription.create({
        data: {
          tenantId,
          consumerId: consumer.id,
          tokensGranted: tokens,
          tokensRemaining: tokens,
          validTill,
          status: 'ACTIVE',
        },
      })

      return { consumer, subscription: sub }
    })

    res.status(201).json({
      consumer: {
        id: created.consumer.id,
        name: created.consumer.name,
        email: created.consumer.email,
        apiKey: created.consumer.apiKey,
        status: created.consumer.status,
        createdAt: created.consumer.createdAt,
      },
      tenantConsumerSubscription: {
        id: created.subscription.id,
        tenantId: created.subscription.tenantId,
        consumerId: created.subscription.consumerId,
        tokensGranted: created.subscription.tokensGranted,
        tokensRemaining: created.subscription.tokensRemaining,
        validTill: created.subscription.validTill,
        status: created.subscription.status,
      },
    })
  } catch (err) {
    return next(err)
  }
}

export async function disableTenantAgent(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenantAuth?.tenantId
    if (!tenantId) throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')
    const agentId = req.params.agentId

    const existing = await prisma.tenantAgent.findFirst({ where: { id: agentId, tenantId } })
    if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Agent not found')

    await prisma.tenantAgent.update({ where: { id: agentId }, data: { status: 'DISABLED' } })
    res.json({ ok: true })
  } catch (err) {
    return next(err)
  }
}

export async function disableTenantConsumer(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenantAuth?.tenantId
    if (!tenantId) throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')
    const consumerId = req.params.consumerId

    const sub = await prisma.tenantConsumerSubscription.findFirst({
      where: { tenantId, consumerId },
      select: { id: true },
    })
    if (!sub) throw new HttpError(404, 'NOT_FOUND', 'Consumer not found')

    await prisma.$transaction(async (db) => {
      await db.tenantConsumerSubscription.update({ where: { id: sub.id }, data: { status: 'DISABLED' } })
      await db.consumer.update({ where: { id: consumerId }, data: { status: 'DISABLED' } })
    })

    res.json({ ok: true })
  } catch (err) {
    return next(err)
  }
}

export async function getTenantBilling(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenantAuth?.tenantId
    if (!tenantId) throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')
    const q = billingQuerySchema.parse(req.query)

    const vendorIds = parseCsvParam(q.vendorIds)
    const agentIds = parseCsvParam(q.agentIds)
    const consumerIds = parseCsvParam(q.consumerIds)

    const to = q.to ? new Date(q.to) : new Date()
    const from = q.from ? new Date(q.from) : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000)
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime())) {
      throw new HttpError(400, 'INVALID_DATE_RANGE', 'Invalid from/to datetime')
    }
    if (from.getTime() > to.getTime()) {
      throw new HttpError(400, 'INVALID_DATE_RANGE', '`from` must be <= `to`')
    }

    const whereBase: any = {
      tenantId,
      status: 'COMPLETED',
      createdAt: { gte: from, lte: to },
      ...(vendorIds.length ? { vendorId: { in: vendorIds } } : {}),
      ...(agentIds.length ? { agentId: { in: agentIds } } : {}),
      ...(consumerIds.length ? { consumerId: { in: consumerIds } } : {}),
    }

    const [totals, byAgent, subscriptionChargesByUnit, usageByUnit] = await Promise.all([
      prisma.agentConsumerTransaction.aggregate({
        where: whereBase,
        _sum: { tokensUsed: true, incurredCost: true },
        _count: { _all: true },
      }),
      prisma.agentConsumerTransaction.groupBy({
        by: ['agentId'],
        where: whereBase,
        _sum: { tokensUsed: true, incurredCost: true },
        _count: { _all: true },
        orderBy: { _sum: { tokensUsed: 'desc' } },
      }),
      prisma.vendorTenantSubscription.groupBy({
        by: ['billedUnit'],
        where: {
          tenantId,
          createdAt: { gte: from, lte: to },
          ...(vendorIds.length ? { vendorId: { in: vendorIds } } : {}),
        },
        _sum: { costBilled: true },
        _count: { _all: true },
        orderBy: { billedUnit: 'asc' },
      }),
      prisma.agentConsumerTransaction.groupBy({
        by: ['incurredCostUnit'],
        where: whereBase,
        _sum: { tokensUsed: true, incurredCost: true },
        _count: { _all: true },
        orderBy: { incurredCostUnit: 'asc' },
      }),
    ])

    const singleUsageUnit = usageByUnit.length === 1 ? usageByUnit[0]!.incurredCostUnit : null

    const agentIdsInBilling = Array.from(new Set(byAgent.map((a) => a.agentId).filter(Boolean)))
    const agentNameRows = agentIdsInBilling.length
      ? await prisma.tenantAgent.findMany({
          where: { tenantId, id: { in: agentIdsInBilling } },
          select: { id: true, name: true },
        })
      : []
    const agentNameById = new Map(agentNameRows.map((a) => [a.id, a.name]))

    const conditions: Prisma.Sql[] = [
      Prisma.sql`"tenantId" = ${tenantId}`,
      Prisma.sql`status = 'COMPLETED'`,
      Prisma.sql`"createdAt" >= ${from}`,
      Prisma.sql`"createdAt" <= ${to}`,
    ]
    if (vendorIds.length) conditions.push(Prisma.sql`"vendorId" = ANY(${vendorIds})`)
    if (agentIds.length) conditions.push(Prisma.sql`"agentId" = ANY(${agentIds})`)
    if (consumerIds.length) conditions.push(Prisma.sql`"consumerId" = ANY(${consumerIds})`)

    const byDayRows = await prisma.$queryRaw<
      Array<{ day: Date; tokensUsed: string | null; incurredCost: string | null; requests: string | null }>
    >(
      Prisma.sql`
        SELECT
          date_trunc('day', "createdAt") AS day,
          SUM("tokensUsed")::bigint AS "tokensUsed",
          SUM("incurredCost") AS "incurredCost",
          COUNT(*)::bigint AS requests
        FROM "AgentsConsumersTransactions"
        WHERE
          ${Prisma.join(conditions, ' AND ')}
        GROUP BY 1
        ORDER BY 1 ASC
      `,
    )

    res.json({
      range: { from: from.toISOString(), to: to.toISOString() },
      totals: {
        requests: totals._count._all,
        tokensUsed: totals._sum.tokensUsed ?? 0,
        // Usage cost (derived from prepaid plan costs). If multiple currencies exist in the range,
        // a single total is not meaningful; use usageByUnit instead.
        incurredCost: singleUsageUnit ? formatMoneyUpTo9(totals._sum.incurredCost ?? undefined) : '0',
        incurredCostUnit: (singleUsageUnit ?? 'USD') as any,
        subscriptionCharges: subscriptionChargesByUnit.map((r) => ({
          billedUnit: r.billedUnit,
          subscriptions: r._count._all,
          costBilled: formatMoneyUpTo9(r._sum.costBilled ?? undefined),
        })),
        usageByUnit: usageByUnit.map((r) => ({
          incurredCostUnit: r.incurredCostUnit,
          requests: r._count._all,
          tokensUsed: r._sum.tokensUsed ?? 0,
          incurredCost: formatMoneyUpTo9(r._sum.incurredCost ?? undefined),
        })),
      },
      byDay: byDayRows.map((r) => ({
        day: new Date(r.day).toISOString().slice(0, 10),
        requests: Number(r.requests ?? 0),
        tokensUsed: Number(r.tokensUsed ?? 0),
        incurredCost: singleUsageUnit ? formatMoneyUpTo9(r.incurredCost ? new Prisma.Decimal(r.incurredCost) : undefined) : '0',
        incurredCostUnit: (singleUsageUnit ?? 'USD') as any,
      })),
      byAgent: byAgent.map((a) => ({
        agentId: a.agentId,
        agentName: agentNameById.get(a.agentId) ?? null,
        requests: a._count._all,
        tokensUsed: a._sum.tokensUsed ?? 0,
        incurredCost: singleUsageUnit ? formatMoneyUpTo9(a._sum.incurredCost ?? undefined) : '0',
        incurredCostUnit: (singleUsageUnit ?? 'USD') as any,
      })),
    })
  } catch (err) {
    return next(err)
  }
}

// Tenant-wide paginated usage history (across all vendors/consumers), with vendor filtering limited to subscribed vendors.
export async function listTenantUsageHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenantAuth?.tenantId
    if (!tenantId) throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')

    const q = usageHistoryQuerySchema.parse(req.query)
    const limit = q.limit ?? 50
    const cursor = q.cursor ? decodeCursor(q.cursor) : null
    const cursorCreatedAt = cursor ? new Date(cursor.createdAt) : null

    const vendorIds = parseCsvParam(q.vendorIds)
    const agentIds = parseCsvParam(q.agentIds)
    const consumerIds = parseCsvParam(q.consumerIds)

    const to = q.to ? new Date(q.to) : new Date()
    const from = q.from ? new Date(q.from) : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000)
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime())) {
      throw new HttpError(400, 'INVALID_DATE_RANGE', 'Invalid from/to datetime')
    }
    if (from.getTime() > to.getTime()) {
      throw new HttpError(400, 'INVALID_DATE_RANGE', '`from` must be <= `to`')
    }

    // Restrict vendor filter to vendors this tenant has subscriptions with.
    const allowedVendors = await prisma.vendorTenantSubscription.findMany({
      where: { tenantId },
      select: { vendorId: true },
    })
    const allowedVendorIdSet = new Set(allowedVendors.map((s) => s.vendorId))
    const effectiveVendorIds = vendorIds.length ? vendorIds.filter((id) => allowedVendorIdSet.has(id)) : []

    const rows = await prisma.agentConsumerTransaction.findMany({
      where: {
        tenantId,
        createdAt: { gte: from, lte: to },
        ...(effectiveVendorIds.length ? { vendorId: { in: effectiveVendorIds } } : {}),
        ...(agentIds.length ? { agentId: { in: agentIds } } : {}),
        ...(consumerIds.length ? { consumerId: { in: consumerIds } } : {}),
        ...(cursor && cursorCreatedAt
          ? {
              OR: [
                { createdAt: { lt: cursorCreatedAt } },
                { createdAt: cursorCreatedAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: {
        agent: { select: { id: true, name: true, agentType: true } },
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
        const audioPlaybackUrl = tx.dataType === 'AUDIO' ? await presignAudioPlaybackUrl(tx.audioKey) : null
        return {
          id: tx.id,
          createdAt: tx.createdAt,
          status: tx.status,
          agent: tx.agent,
          vendor: tx.vendor,
          consumer: tx.consumer,
          dataType: tx.dataType,
          prompt: tx.requestText,
          responseText: tx.responseText,
          tokensUsed: tx.tokensUsed,
          incurredCost: tx.incurredCost,
          incurredCostUnit: tx.incurredCostUnit,
          audio: tx.dataType === 'AUDIO' ? { s3Key: tx.audioKey, playbackUrl: audioPlaybackUrl } : null,
        }
      }),
    )

    res.json({ items, nextCursor })
  } catch (err) {
    return next(err)
  }
}
