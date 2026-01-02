import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'
import { sha256Hex } from '../lib/hash.js'
import { getConsumerQueue } from '../queue/consumerQueue.js'
import { createS3Client, readS3ConfigFromEnv } from '../lib/s3.js'

const enqueueSchema = z.object({
  agentId: z.string().min(1),
  prompt: z.string().min(1),
  dataType: z.enum(['TEXT', 'AUDIO']).default('TEXT'),
  audioS3Key: z.string().min(1).optional(),
})

const usageHistoryQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).optional(),
    cursor: z.string().min(1).optional(),
    from: z.string().optional(),
    to: z.string().optional(),
    agentIds: z.string().optional(),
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

async function presignAudioPlaybackUrl(key: string | null | undefined): Promise<string | null> {
  if (!key) return null
  const s3Config = readS3ConfigFromEnv()
  if (!s3Config) return null

  const s3 = createS3Client(s3Config)
  const command = new GetObjectCommand({ Bucket: s3Config.bucket, Key: key })
  const expiresInSeconds = Number(process.env.S3_PRESIGN_EXPIRES_SECONDS ?? 900)
  return getSignedUrl(s3, command, { expiresIn: expiresInSeconds })
}

export async function enqueueConsumerRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const consumerId = req.consumer!.consumerId
    const body = enqueueSchema.parse(req.body)

    if (body.dataType === 'AUDIO' && !body.audioS3Key) {
      throw new HttpError(400, 'MISSING_AUDIO_S3_KEY', 'audioS3Key is required when dataType is AUDIO')
    }

    const tenantSub = req.tenantSubscription!
    const tenantId = tenantSub.tenantId

    const idempotencyKey = (req.header('idempotency-key') ?? '').trim() || null
    const requestHash = sha256Hex(
      JSON.stringify({
        tenantSubscriptionId: tenantSub.subscriptionId,
        tenantId,
        vendorId: tenantSub.vendorId,
        consumerId,
        agentId: body.agentId,
        prompt: body.prompt,
        dataType: body.dataType,
        audioS3Key: body.audioS3Key ?? null,
      }),
    )

    if (idempotencyKey) {
      const existing = await prisma.v2IdempotencyRecord.findUnique({
        where: { consumerId_idempotencyKey: { consumerId, idempotencyKey } },
      })

      if (existing) {
        if (existing.requestHash !== requestHash) {
          throw new HttpError(409, 'IDEMPOTENCY_KEY_MISMATCH', 'Idempotency key payload mismatch')
        }

        // If a transaction was created already, return its current status.
        if (existing.transactionId) {
          const tx = await prisma.agentConsumerTransaction.findFirst({
            where: { id: existing.transactionId, consumerId },
          })

          if (tx) {
            if (tx.status === 'COMPLETED') {
              return res.json({
                requestId: tx.id,
                status: tx.status,
                result: {
                  responseText: tx.responseText,
                  tokensUsed: tx.tokensUsed,
                  incurredCost: tx.incurredCost,
                  incurredCostUnit: tx.incurredCostUnit,
                },
              })
            }

            return res.status(202).json({ requestId: tx.id, status: tx.status })
          }
        }

        // Fallback: return cached response if present.
        if (existing.status === 'COMPLETED' && existing.responseJson) {
          return res.json(existing.responseJson)
        }

        return res.status(202).json({ status: existing.status })
      }
    }

    const agent = await prisma.tenantAgent.findFirst({
      where: { id: body.agentId, tenantId, status: 'ACTIVE' },
      include: {
        subscriptionKeys: { select: { subscriptionId: true } },
      },
    })
    if (!agent) throw new HttpError(404, 'AGENT_NOT_FOUND', 'Agent not found for tenant')

    const allowedSubscriptionIds =
      agent.subscriptionKeys.length > 0
        ? agent.subscriptionKeys.map((k) => k.subscriptionId)
        : agent.vendorSubscriptionId
          ? [agent.vendorSubscriptionId]
          : []

    if (allowedSubscriptionIds.length === 0 || !allowedSubscriptionIds.includes(tenantSub.subscriptionId)) {
      throw new HttpError(403, 'AGENT_SUBSCRIPTION_NOT_ALLOWED', 'Agent is not allowed to use this tenant subscription api key')
    }

    // Ensure this agent can use the vendor implied by x-tenant-api-key.
    const vendorLink = await prisma.agentVendorLink.findFirst({
      where: { agentId: agent.id, vendorId: tenantSub.vendorId, status: 'ACTIVE' },
    })
    if (!vendorLink) {
      throw new HttpError(403, 'AGENT_VENDOR_NOT_ALLOWED', 'Agent is not allowed to use this vendor')
    }

    const consumerSub = await prisma.tenantConsumerSubscription.findFirst({
      where: { tenantId, consumerId, status: 'ACTIVE' },
    })

    if (!consumerSub) throw new HttpError(403, 'CONSUMER_NOT_SUBSCRIBED', 'Consumer is not subscribed to this tenant')
    if (consumerSub.validTill.getTime() <= Date.now()) {
      throw new HttpError(403, 'CONSUMER_SUBSCRIPTION_EXPIRED', 'Consumer subscription expired')
    }
    if (consumerSub.tokensRemaining <= 0) {
      throw new HttpError(402, 'CONSUMER_TOKENS_EXHAUSTED', 'Consumer has no tokens remaining')
    }

    const tx = await prisma.agentConsumerTransaction.create({
      data: {
        tenantId,
        consumerId,
        agentId: agent.id,
        vendorId: tenantSub.vendorId,
        subscriptionId: tenantSub.subscriptionId,
        dataType: body.dataType,
        requestText: body.prompt,
        audioBucket: null,
        audioKey: body.dataType === 'AUDIO' ? body.audioS3Key ?? null : null,
        audioContentType: body.dataType === 'AUDIO' ? 'application/octet-stream' : null,
        status: 'QUEUED',
        idempotencyKey,
      },
    })

    if (idempotencyKey) {
      await prisma.v2IdempotencyRecord.create({
        data: {
          consumerId,
          idempotencyKey,
          transactionId: tx.id,
          requestHash,
          status: 'IN_PROGRESS',
          responseJson: { requestId: tx.id, status: tx.status },
        },
      })
    }

    const queue = getConsumerQueue()
    await queue.add(
      'message',
      {
        requestId: tx.id,
        tenantApiKey: tenantSub.apiKey,
        consumerApiKey: req.consumer!.apiKey,
        agentId: agent.id,
        prompt: body.prompt,
        dataType: body.dataType,
        audioS3Key: body.audioS3Key,
      },
      { jobId: tx.id },
    )

    return res.status(202).json({ requestId: tx.id, status: tx.status })
  } catch (e) {
    return next(e)
  }
}

export async function getConsumerRequest(req: Request, res: Response) {
  const consumerId = req.consumer!.consumerId
  const requestId = req.params.requestId

  const tx = await prisma.agentConsumerTransaction.findFirst({
    where: { id: requestId, consumerId },
  })

  if (!tx) throw new HttpError(404, 'NOT_FOUND', 'Request not found')

  res.json({
    requestId: tx.id,
    status: tx.status,
    result:
      tx.status === 'COMPLETED'
        ? {
            responseText: tx.responseText,
            tokensUsed: tx.tokensUsed,
            incurredCost: tx.incurredCost,
            incurredCostUnit: tx.incurredCostUnit,
          }
        : null,
  })
}

// Consumer can list their usage history. Results are paginated with a keyset cursor.
// Cursor encodes { createdAt, id } from the last item in the previous page.
export async function listConsumerUsageHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const consumerId = req.consumer!.consumerId
    const q = usageHistoryQuerySchema.parse(req.query)

    const limit = q.limit ?? 50
    const cursor = q.cursor ? decodeCursor(q.cursor) : null
    const cursorCreatedAt = cursor ? new Date(cursor.createdAt) : null

    const agentIds = parseCsvParam(q.agentIds)

    const to = q.to ? new Date(q.to) : new Date()
    const from = q.from ? new Date(q.from) : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000)
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime())) {
      throw new HttpError(400, 'INVALID_DATE_RANGE', 'Invalid from/to datetime')
    }
    if (from.getTime() > to.getTime()) {
      throw new HttpError(400, 'INVALID_DATE_RANGE', '`from` must be <= `to`')
    }

    const rows = await prisma.agentConsumerTransaction.findMany({
      where: {
        consumerId,
        createdAt: { gte: from, lte: to },
        ...(agentIds.length ? { agentId: { in: agentIds } } : {}),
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
          tenantId: tx.tenantId,
          agent: tx.agent,
          vendor: tx.vendor,
          vendorId: tx.vendorId,
          agentId: tx.agentId,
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
  } catch (e) {
    return next(e)
  }
}
