import type { Request, Response } from 'express'
import { z } from 'zod'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { randomBytes } from 'node:crypto'
import { prisma } from '../../db.js'
import { HttpError } from '../../lib/httpErrors.js'
import { sendMockEmail } from '../../lib/mockEmail.js'
import { createS3Client, readS3ConfigFromEnv } from '../../lib/s3.js'

const usageHistoryQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).optional(),
    cursor: z.string().min(1).optional(),
    tenantIds: z.string().optional(),
    consumerIds: z.string().optional(),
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

const currencyUnitSchema = z.enum(['USD', 'EUR'])
const validityUnitSchema = z.enum(['DAY', 'MONTH', 'YEAR'])

const createPlanSchema = z.object({
  validityAmount: z.number().int().min(1),
  validityUnit: validityUnitSchema,
  tokens: z.number().int().min(1),
  cost: z.number().min(0).default(0),
  costUnit: currencyUnitSchema.default('USD'),
})

const updatePlanSchema = z
  .object({
    validityAmount: z.number().int().min(1).optional(),
    validityUnit: validityUnitSchema.optional(),
    tokens: z.number().int().min(1).optional(),
    cost: z.number().min(0).optional(),
    costUnit: currencyUnitSchema.optional(),
    status: z.enum(['ACTIVE', 'DISABLED']).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'At least one field is required' })

const updateVendorTokensSchema = z.object({
  totalTokens: z.number().int().min(0),
})

const createSubscriptionSchema = z.object({
  tenantId: z.string().min(1),
  planId: z.string().min(1),
})

function generateTenantSubscriptionApiKey(tenantId: string, provider: string): string {
  return `tenant_sub_key_${tenantId}_${provider}_${randomBytes(8).toString('hex')}`
}

function addValidityPeriod(start: Date, amount: number, unit: 'DAY' | 'MONTH' | 'YEAR'): Date {
  const d = new Date(start)
  if (unit === 'DAY') d.setDate(d.getDate() + amount)
  else if (unit === 'MONTH') d.setMonth(d.getMonth() + amount)
  else if (unit === 'YEAR') d.setFullYear(d.getFullYear() + amount)
  return d
}

export async function getVendorMe(req: Request, res: Response) {
  const vendorId = req.vendorAuth!.vendorId

  const vendor = await prisma.vendorAccount.findUnique({
    where: { id: vendorId },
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
  })

  res.json({ vendor })
}

export async function updateVendorMe(req: Request, res: Response) {
  const vendorId = req.vendorAuth!.vendorId
  const body = updateVendorTokensSchema.parse(req.body)

  const vendor = await prisma.vendorAccount.findUnique({ where: { id: vendorId } })
  if (!vendor || vendor.status !== 'ACTIVE') throw new HttpError(403, 'UNAUTHORIZED', 'Unauthorized')

  const allocated = vendor.totalTokens - vendor.remainingTokens
  if (body.totalTokens < allocated) {
    throw new HttpError(
      400,
      'TOKENS_BELOW_ALLOCATED',
      `totalTokens cannot be less than already allocated tokens (${allocated})`,
    )
  }

  const updated = await prisma.vendorAccount.update({
    where: { id: vendorId },
    data: {
      totalTokens: body.totalTokens,
      remainingTokens: body.totalTokens - allocated,
    },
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
  })

  res.json({ vendor: updated })
}

export async function listVendorPlans(req: Request, res: Response) {
  const vendorId = req.vendorAuth!.vendorId

  const plans = await prisma.vendorPlan.findMany({
    where: { vendorId },
    orderBy: { createdAt: 'desc' },
  })

  res.json({ plans })
}

export async function createVendorPlan(req: Request, res: Response) {
  const vendorId = req.vendorAuth!.vendorId
  const body = createPlanSchema.parse(req.body)

  const vendor = await prisma.vendorAccount.findUnique({ where: { id: vendorId } })
  if (!vendor || vendor.status !== 'ACTIVE') throw new HttpError(403, 'UNAUTHORIZED', 'Unauthorized')

  const plan = await prisma.vendorPlan.create({
    data: {
      vendorId,
      validityAmount: body.validityAmount,
      validityUnit: body.validityUnit,
      tokens: body.tokens,
      cost: body.cost,
      costUnit: body.costUnit,
      status: 'ACTIVE',
    },
  })

  res.status(201).json({ plan })
}

export async function updateVendorPlan(req: Request, res: Response) {
  const vendorId = req.vendorAuth!.vendorId
  const planId = (req.params.planId ?? '').trim()
  if (!planId) throw new HttpError(400, 'MISSING_PLAN_ID', 'Missing plan id')

  const body = updatePlanSchema.parse(req.body)

  const plan = await prisma.vendorPlan.findUnique({ where: { id: planId } })
  if (!plan || plan.vendorId !== vendorId) throw new HttpError(404, 'PLAN_NOT_FOUND', 'Plan not found')

  const patch: any = {}
  if (typeof body.tokens === 'number') patch.tokens = body.tokens
  if (typeof body.cost === 'number') patch.cost = body.cost
  if (body.costUnit) patch.costUnit = body.costUnit
  if (body.status) patch.status = body.status
  if (typeof body.validityAmount === 'number') patch.validityAmount = body.validityAmount
  if (body.validityUnit) patch.validityUnit = body.validityUnit

  const updated = await prisma.vendorPlan.update({
    where: { id: planId },
    data: patch,
  })

  res.json({ plan: updated })
}

export async function listVendorTenants(_req: Request, res: Response) {
  const tenants = await prisma.tenantAccount.findMany({
    where: { status: 'ACTIVE' },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, email: true, status: true, createdAt: true },
  })

  res.json({ tenants })
}

export async function createVendorTenantSubscription(req: Request, res: Response) {
  const vendorId = req.vendorAuth!.vendorId
  const body = createSubscriptionSchema.parse(req.body)

  const [vendor, tenant, plan] = await Promise.all([
    prisma.vendorAccount.findUnique({ where: { id: vendorId } }),
    prisma.tenantAccount.findUnique({ where: { id: body.tenantId } }),
    prisma.vendorPlan.findUnique({ where: { id: body.planId } }),
  ])

  if (!vendor || vendor.status !== 'ACTIVE') throw new HttpError(403, 'UNAUTHORIZED', 'Unauthorized')
  if (!tenant || tenant.status !== 'ACTIVE') throw new HttpError(404, 'TENANT_NOT_FOUND', 'Tenant not found')
  if (!plan || plan.status !== 'ACTIVE') throw new HttpError(404, 'PLAN_NOT_FOUND', 'Plan not found')
  if (plan.vendorId !== vendor.id) throw new HttpError(400, 'PLAN_VENDOR_MISMATCH', 'Plan does not belong to this vendor')

  if (vendor.remainingTokens < plan.tokens) {
    throw new HttpError(400, 'INSUFFICIENT_VENDOR_TOKENS', 'Not enough vendor remainingTokens to allocate this plan')
  }

  const apiKey = generateTenantSubscriptionApiKey(tenant.id, vendor.provider)
  const subscriptionStart = new Date()
  const validTill = addValidityPeriod(subscriptionStart, plan.validityAmount, plan.validityUnit as any)

  const created = await prisma.$transaction(async (db) => {
    const updated = await db.vendorAccount.updateMany({
      where: { id: vendor.id, status: 'ACTIVE', remainingTokens: { gte: plan.tokens } },
      data: { remainingTokens: { decrement: plan.tokens } },
    })

    if (updated.count !== 1) {
      throw new HttpError(409, 'VENDOR_TOKENS_RACE', 'Vendor token balance changed; retry')
    }

    const subscription = await db.vendorTenantSubscription.create({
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

    return { subscription }
  })

  await sendMockEmail({
    toEmail: tenant.email,
    subject: `Your tenant subscription API key (${vendor.name})`,
    bodyText: [
      `Hello ${tenant.name},`,
      '',
      `A subscription has been created for you by vendor: ${vendor.name} (${vendor.provider}).`,
      `Plan tokens: ${plan.tokens}`,
      `Plan validity: ${plan.validityAmount} ${plan.validityUnit}`, 
      `Subscription valid till: ${validTill.toISOString()}`,
      `Cost billed now: ${plan.cost.toString()} ${plan.costUnit}`,
      '',
      `Your subscription API key: ${apiKey}`,
      '',
      'Use this key when creating agents (subscription API keys) and when calling vendor inference endpoints as x-tenant-api-key.',
    ].join('\n'),
  })

  res.status(201).json({ subscription: created.subscription })
}

export async function listVendorSubscriptions(req: Request, res: Response) {
  const vendorId = req.vendorAuth!.vendorId

  const subscriptions = await prisma.vendorTenantSubscription.findMany({
    where: { vendorId },
    orderBy: { createdAt: 'desc' },
    include: {
      tenant: { select: { id: true, name: true, email: true, status: true } },
      plan: true,
    },
  })

  res.json({ subscriptions })
}

// Vendor-wide paginated usage history, filterable by tenantIds and consumerIds.
export async function listVendorUsageHistory(req: Request, res: Response) {
  const vendorId = req.vendorAuth!.vendorId
  const q = usageHistoryQuerySchema.parse(req.query)

  const limit = q.limit ?? 50
  const cursor = q.cursor ? decodeCursor(q.cursor) : null
  const cursorCreatedAt = cursor ? new Date(cursor.createdAt) : null

  const tenantIds = parseCsvParam(q.tenantIds)
  const consumerIds = parseCsvParam(q.consumerIds)

  const rows = await prisma.agentConsumerTransaction.findMany({
    where: {
      vendorId,
      ...(tenantIds.length ? { tenantId: { in: tenantIds } } : {}),
      ...(consumerIds.length ? { consumerId: { in: consumerIds } } : {}),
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
