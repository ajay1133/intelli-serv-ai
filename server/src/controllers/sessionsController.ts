import type { NextFunction, Request, Response } from 'express'
import { Prisma, Provider } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'
import { sha256Hex } from '../lib/hash.js'
import { chatWithFallback } from '../providers/chatReliability.js'
import { computeCostUsd } from '../pricing.js'

const createSessionSchema = z.object({
  agentId: z.string().min(1),
  customerId: z.string().min(1),
})

const sendMessageSchema = z.object({
  content: z.string().min(1),
  idempotencyKey: z.string().min(1).optional(),
})

function parseDateRange(from?: string, to?: string): { from: Date; to: Date } {
  const fromDate = from ? new Date(from) : new Date(Date.now() - 7 * 24 * 3600 * 1000)
  const toDate = to ? new Date(to) : new Date()
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
    throw new HttpError(400, 'INVALID_DATE_RANGE', 'Invalid from/to date')
  }
  return { from: fromDate, to: toDate }
}

export async function createSession(req: Request, res: Response) {
  const tenantId = req.tenant!.tenantId
  const body = createSessionSchema.parse(req.body)

  const agent = await prisma.agent.findFirst({ where: { id: body.agentId, tenantId } })
  if (!agent) throw new HttpError(404, 'NOT_FOUND', 'Agent not found')

  const session = await prisma.session.create({
    data: {
      tenantId,
      agentId: agent.id,
      customerId: body.customerId,
    },
  })

  res.status(201).json({ sessionId: session.id })
}

export async function getSessionTranscript(req: Request, res: Response) {
  const tenantId = req.tenant!.tenantId
  const sessionId = req.params.sessionId

  const session = await prisma.session.findFirst({
    where: { id: sessionId, tenantId },
    include: {
      agent: true,
      messages: { orderBy: { createdAt: 'asc' } },
    },
  })

  if (!session) throw new HttpError(404, 'NOT_FOUND', 'Session not found')

  res.json({
    session: {
      id: session.id,
      agentId: session.agentId,
      customerId: session.customerId,
      createdAt: session.createdAt,
    },
    agent: {
      id: session.agent.id,
      name: session.agent.name,
      primaryProvider: session.agent.primaryProvider,
      fallbackProvider: session.agent.fallbackProvider,
    },
    messages: session.messages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      createdAt: m.createdAt,
    })),
  })
}

export async function sendMessage(req: Request, res: Response, next: NextFunction) {
  const tenantId = req.tenant!.tenantId
  const sessionId = req.params.sessionId

  try {
    const body = sendMessageSchema.parse(req.body)
    const idempotencyKey = (req.header('idempotency-key') ?? body.idempotencyKey ?? '').trim()

    const session = await prisma.session.findFirst({
      where: { id: sessionId, tenantId },
      include: { agent: true, messages: { orderBy: { createdAt: 'asc' } } },
    })

    if (!session) throw new HttpError(404, 'NOT_FOUND', 'Session not found')

    const requestHash = sha256Hex(
      JSON.stringify({ sessionId, agentId: session.agentId, content: body.content }),
    )

    if (idempotencyKey) {
      const existing = await prisma.idempotencyRecord.findUnique({
        where: { tenantId_idempotencyKey: { tenantId, idempotencyKey } },
      })

      if (existing) {
        if (existing.sessionId !== sessionId || existing.agentId !== session.agentId) {
          throw new HttpError(409, 'IDEMPOTENCY_KEY_REUSED', 'Idempotency key already used')
        }

        if (existing.requestHash !== requestHash) {
          throw new HttpError(409, 'IDEMPOTENCY_KEY_MISMATCH', 'Idempotency key payload mismatch')
        }

        if (existing.status !== 'COMPLETED') {
          throw new HttpError(409, 'IDEMPOTENCY_IN_PROGRESS', 'Request is already in progress')
        }

        return res.json(existing.responseJson)
      }
    }

    const responsePayload = await prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        await tx.idempotencyRecord.create({
          data: {
            tenantId,
            idempotencyKey,
            sessionId,
            agentId: session.agentId,
            requestHash,
            status: 'IN_PROGRESS',
          },
        })
      }

      const userMessage = await tx.message.create({
        data: {
          tenantId,
          sessionId,
          role: 'user',
          content: body.content,
          idempotencyKey: idempotencyKey || null,
        },
      })

      const vendorTimeoutMs: Record<Provider, number> = {
        vendorA: Number(process.env.VENDOR_A_TIMEOUT_MS ?? 1800),
        vendorB: Number(process.env.VENDOR_B_TIMEOUT_MS ?? 1800),
      }

      const maxRetries = Number(process.env.DEFAULT_MAX_RETRIES ?? 2)
      const initialBackoffMs = Number(process.env.DEFAULT_INITIAL_BACKOFF_MS ?? 150)

      const chat = await chatWithFallback({
        primary: session.agent.primaryProvider,
        fallback: session.agent.fallbackProvider,
        systemPrompt: session.agent.systemPrompt,
        messages: session.messages
          .filter((m) => m.role === 'user' || m.role === 'assistant')
          .map((m) => ({ role: m.role as any, content: m.content }))
          .concat([{ role: 'user', content: body.content }]),
        vendorTimeoutMs,
        maxRetries,
        initialBackoffMs,
      })

      const assistantMessage = await tx.message.create({
        data: {
          tenantId,
          sessionId,
          role: 'assistant',
          content: chat.result.text,
        },
      })

      const costUsd = computeCostUsd(chat.result.provider, chat.result.tokensIn, chat.result.tokensOut)

      const usage = await tx.usageEvent.create({
        data: {
          tenantId,
          agentId: session.agentId,
          sessionId,
          provider: chat.result.provider,
          tokensIn: chat.result.tokensIn,
          tokensOut: chat.result.tokensOut,
          costUsd: new Prisma.Decimal(costUsd.toFixed(6)),
        },
      })

      await tx.providerCallEvent.create({
        data: {
          tenantId,
          agentId: session.agentId,
          sessionId,
          messageId: userMessage.id,
          provider: chat.result.provider,
          status: chat.usedFallback ? 'fallback_success' : 'success',
          latencyMs: chat.result.latencyMs,
          tokensIn: chat.result.tokensIn,
          tokensOut: chat.result.tokensOut,
          errorCode: chat.usedFallback ? chat.primaryError?.code : null,
          errorMessage: chat.usedFallback ? chat.primaryError?.message : null,
          retryAfterMs: chat.usedFallback ? chat.primaryError?.retryAfterMs : null,
        },
      })

      const payload = {
        reply: {
          message: chat.result.text,
        },
        metadata: {
          provider: chat.result.provider,
          tokensIn: chat.result.tokensIn,
          tokensOut: chat.result.tokensOut,
          costUsd: Number(costUsd.toFixed(6)),
          latencyMs: chat.result.latencyMs,
          usedFallback: chat.usedFallback,
          sessionId,
          userMessageId: userMessage.id,
          assistantMessageId: assistantMessage.id,
          usageEventId: usage.id,
        },
      }

      if (idempotencyKey) {
        await tx.idempotencyRecord.update({
          where: { tenantId_idempotencyKey: { tenantId, idempotencyKey } },
          data: { status: 'COMPLETED', responseJson: payload },
        })
      }

      return payload
    })

    return res.json(responsePayload)
  } catch (err: any) {
    // idempotency unique race
    if (err?.code === 'P2002') {
      return next(new HttpError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key conflict'))
    }

    // provider error surfaced as plain object
    if (typeof err === 'object' && err && 'code' in err && 'provider' in err) {
      return next(new HttpError(502, 'PROVIDER_FAILED', 'All providers failed', { provider: (err as any).provider, code: (err as any).code }))
    }

    return next(err)
  }
}

export async function getUsageRollup(req: Request, res: Response) {
  const tenantId = req.tenant!.tenantId
  const fromParam = typeof req.query.from === 'string' ? req.query.from : ''
  const toParam = typeof req.query.to === 'string' ? req.query.to : ''
  const { from, to } = parseDateRange(fromParam, toParam)

  const where = {
    tenantId,
    createdAt: {
      gte: from,
      lte: to,
    },
  } as const

  const totalsAgg = await prisma.usageEvent.aggregate({
    where,
    _sum: { tokensIn: true, tokensOut: true, costUsd: true },
    _count: { _all: true },
  })

  const byProvider = await prisma.usageEvent.groupBy({
    by: ['provider'],
    where,
    _sum: { tokensIn: true, tokensOut: true, costUsd: true },
    _count: { _all: true },
  })

  const topAgents = await prisma.usageEvent.groupBy({
    by: ['agentId'],
    where,
    _sum: { costUsd: true, tokensIn: true, tokensOut: true },
    orderBy: { _sum: { costUsd: 'desc' } },
    take: 5,
  })

  const sessionsCount = await prisma.usageEvent.findMany({
    where,
    select: { sessionId: true },
    distinct: ['sessionId'],
  })

  const agentIds = topAgents.map((a) => a.agentId)
  const agents = await prisma.agent.findMany({
    where: { tenantId, id: { in: agentIds } },
    select: { id: true, name: true },
  })
  const agentNameById = Object.fromEntries(agents.map((a) => [a.id, a.name]))

  res.json({
    range: { from: from.toISOString(), to: to.toISOString() },
    totals: {
      sessions: sessionsCount.length,
      responses: totalsAgg._count._all,
      tokensIn: totalsAgg._sum.tokensIn ?? 0,
      tokensOut: totalsAgg._sum.tokensOut ?? 0,
      costUsd: Number(totalsAgg._sum.costUsd ?? 0),
    },
    byProvider: byProvider.map((p) => ({
      provider: p.provider,
      responses: p._count._all,
      tokensIn: p._sum.tokensIn ?? 0,
      tokensOut: p._sum.tokensOut ?? 0,
      costUsd: Number(p._sum.costUsd ?? 0),
    })),
    topAgentsByCost: topAgents.map((a) => ({
      agentId: a.agentId,
      agentName: agentNameById[a.agentId] ?? a.agentId,
      costUsd: Number(a._sum.costUsd ?? 0),
      tokensIn: a._sum.tokensIn ?? 0,
      tokensOut: a._sum.tokensOut ?? 0,
    })),
  })
}
