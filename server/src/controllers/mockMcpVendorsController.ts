import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'
import { mockMcpInfer, type McpAgentType } from '../vendors/mockMcpVendorHttp.js'

const providerSchema = z.enum(['vendorA', 'vendorB'])

const inferSchema = z.object({
  agentId: z.string().min(1).optional(),
  agentType: z.enum(['CHATBOT', 'VOICEBOT', 'CHAT_VOICE_BOT']).default('CHATBOT'),
  prompt: z.string().min(1),
  dataType: z.enum(['TEXT', 'AUDIO']).default('TEXT'),
  audioS3Key: z.string().min(1).optional(),
})

function readHeaderAny(req: Request, names: string[]): string {
  for (const n of names) {
    const v = (req.header(n) ?? '').trim()
    if (v) return v
  }
  return ''
}

export async function mcpInfer(req: Request, res: Response, next: NextFunction) {
  try {
    const provider = providerSchema.parse(req.params.provider)

    const requestId = readHeaderAny(req, ['x-request-id', 'x_request_id'])

    // Accept both kebab-case and underscore header names.
    // Prefer parsed middleware contexts when available.
    const tenantApiKey = req.tenantSubscription?.apiKey ?? readHeaderAny(req, ['x-tenant-api-key', 'x_tenant_api_key'])
    const consumerApiKey = req.consumer?.apiKey ?? readHeaderAny(req, [
      'x-consumer-api-key',
      'x_consumer_api_key',
      'x-conumer-api-key',
      'x_conumer_api_key',
    ])

    if (!tenantApiKey) throw new HttpError(401, 'MISSING_TENANT_API_KEY', 'Missing x-tenant-api-key (or x_tenant_api_key) header')
    if (!consumerApiKey) {
      throw new HttpError(401, 'MISSING_CONSUMER_API_KEY', 'Missing x-consumer-api-key (or x_consumer_api_key) header')
    }

    const subByKey = await prisma.vendorTenantSubscription.findUnique({
      where: { apiKey: tenantApiKey },
      include: { plan: true, vendor: { select: { id: true, provider: true, status: true, remainingTokens: true } } },
    })
    if (!subByKey || subByKey.status !== 'ACTIVE') {
      throw new HttpError(401, 'INVALID_TENANT_API_KEY', 'Invalid tenant subscription api key')
    }

    // Vendor is identified by the subscription key; provider in the URL must match.
    if (subByKey.vendor.provider !== provider) {
      res.status(400).json({
        ok: false,
        provider,
        timestamp: new Date().toISOString(),
        error: {
          code: 'VENDOR_MISMATCH',
          message: 'Subscription key does not belong to this vendor/provider',
          retryAfterMs: null,
        },
        latencyMs: null,
      })
      return
    }

    const consumer = await prisma.consumer.findUnique({ where: { apiKey: consumerApiKey } })
    if (!consumer || consumer.status !== 'ACTIVE') throw new HttpError(401, 'INVALID_CONSUMER_API_KEY', 'Invalid consumer api key')

    const consumerSub = await prisma.tenantConsumerSubscription.findFirst({
      where: { tenantId: subByKey.tenantId, consumerId: consumer.id, status: 'ACTIVE' },
    })

    if (!consumerSub) throw new HttpError(403, 'CONSUMER_NOT_SUBSCRIBED', 'Consumer is not subscribed to this tenant')

    const planDetails = {
      tenantSubscription: {
        id: subByKey.id,
        apiKey: subByKey.apiKey,
        vendorId: subByKey.vendorId,
        tenantId: subByKey.tenantId,
        status: subByKey.status,
        validTill: subByKey.validTill,
        tokensGranted: subByKey.tokensGranted,
        tokensRemaining: subByKey.tokensRemaining,
        plan: {
          id: subByKey.plan.id,
          vendorId: subByKey.plan.vendorId,
          validityAmount: subByKey.plan.validityAmount,
          validityUnit: subByKey.plan.validityUnit,
          tokens: subByKey.plan.tokens,
          cost: subByKey.plan.cost,
          costUnit: subByKey.plan.costUnit,
          status: subByKey.plan.status,
        },
      },
      consumerSubscription: {
        id: consumerSub.id,
        tenantId: consumerSub.tenantId,
        consumerId: consumerSub.consumerId,
        status: consumerSub.status,
        validTill: consumerSub.validTill,
        tokensGranted: consumerSub.tokensGranted,
        tokensRemaining: consumerSub.tokensRemaining,
      },
    }

    if (subByKey.validTill.getTime() <= Date.now()) {
      res.status(403).json({
        ok: false,
        provider,
        timestamp: new Date().toISOString(),
        error: { code: 'SUBSCRIPTION_EXPIRED', message: 'Tenant subscription expired', retryAfterMs: null },
        latencyMs: null,
        plan: planDetails,
      })
      return
    }

    if (consumerSub.validTill.getTime() <= Date.now()) {
      res.status(403).json({
        ok: false,
        provider,
        timestamp: new Date().toISOString(),
        error: { code: 'CONSUMER_SUBSCRIPTION_EXPIRED', message: 'Consumer subscription expired', retryAfterMs: null },
        latencyMs: null,
        plan: planDetails,
      })
      return
    }

    const body = inferSchema.parse(req.body)
    if (body.dataType === 'AUDIO' && !body.audioS3Key) {
      throw new HttpError(400, 'MISSING_AUDIO_S3_KEY', 'audioS3Key is required when dataType is AUDIO')
    }

    if (body.agentId) {
      const agent = await prisma.tenantAgent.findFirst({
        where: { id: body.agentId, tenantId: subByKey.tenantId, status: 'ACTIVE' },
        select: { id: true, vendorSubscriptionId: true },
      })

      if (!agent) {
        res.status(404).json({
          ok: false,
          provider,
          timestamp: new Date().toISOString(),
          error: { code: 'AGENT_NOT_FOUND', message: 'Agent not found for tenant', retryAfterMs: null },
          latencyMs: null,
          plan: planDetails,
        })
        return
      }

      if (agent.vendorSubscriptionId && agent.vendorSubscriptionId !== subByKey.id) {
        res.status(403).json({
          ok: false,
          provider,
          timestamp: new Date().toISOString(),
          error: {
            code: 'AGENT_SUBSCRIPTION_NOT_ALLOWED',
            message: 'Agent is not allowed to use this tenant subscription api key',
            retryAfterMs: null,
          },
          latencyMs: null,
          plan: planDetails,
        })
        return
      }
    }

    const result = await mockMcpInfer({
      provider,
      agentType: body.agentType as McpAgentType,
      prompt: body.prompt,
    })

    const now = new Date().toISOString()

    if (!result.ok) {
      res.status(result.httpStatus).json({
        ok: false,
        provider,
        timestamp: now,
        error: {
          code: result.errorCode,
          message: result.errorMessage,
          retryAfterMs: result.retryAfterMs ?? null,
        },
        latencyMs: result.latencyMs,
        tokensLeft: {
          vendor: null,
          tenantSubscription: null,
          consumerSubscription: consumerSub.tokensRemaining,
        },
        plan: planDetails,
      })
      return
    }

    // Real token checks + debits happen here. Only response generation is mocked.
    // Rules:
    // - Check ONLY the tenant subscription referenced by x-tenant-api-key (no spillover)
    // - Check ACTIVE + unexpired tenant-consumer subscription
    // - Require enough tokens in both buckets
    const tokensRequired = result.tokensUsed

    const debit = await prisma.$transaction(async (db) => {
      const vendor = await db.vendorAccount.findUnique({ where: { id: subByKey.vendorId } })
      if (!vendor || vendor.status !== 'ACTIVE') {
        return { ok: false as const, httpStatus: 403, code: 'VENDOR_DISABLED', message: 'Vendor account disabled' }
      }

      const freshTenantSub = await db.vendorTenantSubscription.findUnique({ where: { id: subByKey.id } })
      if (!freshTenantSub || freshTenantSub.status !== 'ACTIVE') {
        return {
          ok: false as const,
          httpStatus: 403,
          code: 'NO_ACTIVE_SUBSCRIPTION',
          message: 'No active tenant subscription for this vendor',
        }
      }
      if (freshTenantSub.validTill.getTime() <= Date.now()) {
        return { ok: false as const, httpStatus: 403, code: 'SUBSCRIPTION_EXPIRED', message: 'Tenant subscription expired' }
      }

      const freshConsumerSub = await db.tenantConsumerSubscription.findFirst({
        where: { tenantId: subByKey.tenantId, consumerId: consumer.id, status: 'ACTIVE', validTill: { gt: new Date() } },
      })
      if (!freshConsumerSub) {
        return {
          ok: false as const,
          httpStatus: 403,
          code: 'CONSUMER_NOT_SUBSCRIBED',
          message: 'Consumer is not subscribed to this tenant',
        }
      }

      // Optional idempotency at the vendor boundary: if x-request-id is supplied and already completed, do not debit again.
      if (requestId) {
        const tx = await db.agentConsumerTransaction.findUnique({ where: { id: requestId } })
        if (tx && tx.status === 'COMPLETED' && tx.tokensUsed > 0) {
          return {
            ok: true as const,
            effectiveTokensUsed: tx.tokensUsed,
            tenantRemaining: freshTenantSub.tokensRemaining,
            consumerRemaining: freshConsumerSub.tokensRemaining,
            idempotentHit: true,
          }
        }
      }

      // Fast-fail checks (for nicer error messages)
      if (freshTenantSub.tokensRemaining < tokensRequired) {
        return {
          ok: false as const,
          httpStatus: 429,
          code: 'TENANT_SUBSCRIPTION_RATE_LIMITED',
          message: 'Tenant subscription token bucket depleted',
          tokensRequired,
          tokensRemaining: freshTenantSub.tokensRemaining,
        }
      }
      if (freshConsumerSub.tokensRemaining < tokensRequired) {
        return {
          ok: false as const,
          httpStatus: 429,
          code: 'CONSUMER_SUBSCRIPTION_RATE_LIMITED',
          message: 'Consumer subscription token bucket depleted',
          tokensRequired,
          tokensRemaining: freshConsumerSub.tokensRemaining,
        }
      }

      // Debit tenant subscription (ONLY this keyed plan)
      const tenantUpdated = await db.vendorTenantSubscription.updateMany({
        where: { id: freshTenantSub.id, status: 'ACTIVE', validTill: { gt: new Date() }, tokensRemaining: { gte: tokensRequired } },
        data: { tokensRemaining: { decrement: tokensRequired } },
      })
      if (tenantUpdated.count !== 1) {
        return {
          ok: false as const,
          httpStatus: 409,
          code: 'SUBSCRIPTION_TOKENS_RACE',
          message: 'Subscription token balance changed; retry',
        }
      }

      // Debit consumer subscription
      const consumerUpdated = await db.tenantConsumerSubscription.updateMany({
        where: { id: freshConsumerSub.id, status: 'ACTIVE', validTill: { gt: new Date() }, tokensRemaining: { gte: tokensRequired } },
        data: { tokensRemaining: { decrement: tokensRequired } },
      })
      if (consumerUpdated.count !== 1) {
        return {
          ok: false as const,
          httpStatus: 409,
          code: 'CONSUMER_TOKENS_RACE',
          message: 'Consumer token balance changed; retry',
        }
      }

      const tenantAfter = await db.vendorTenantSubscription.findUnique({ where: { id: freshTenantSub.id } })
      const consumerAfter = await db.tenantConsumerSubscription.findUnique({ where: { id: freshConsumerSub.id } })

      return {
        ok: true as const,
        effectiveTokensUsed: tokensRequired,
        tenantRemaining: tenantAfter?.tokensRemaining ?? null,
        consumerRemaining: consumerAfter?.tokensRemaining ?? null,
        idempotentHit: false,
      }
    })

    if (!debit.ok) {
      res.status(debit.httpStatus).json({
        ok: false,
        provider,
        timestamp: now,
        error: {
          code: debit.code,
          message: debit.message,
          retryAfterMs: null,
          ...(typeof (debit as any).tokensRequired === 'number' ? { tokensRequired: (debit as any).tokensRequired } : {}),
          ...(typeof (debit as any).tokensRemaining === 'number' ? { tokensRemaining: (debit as any).tokensRemaining } : {}),
        },
        latencyMs: result.latencyMs,
        tokensLeft: {
          vendor: null,
          tenantSubscription: null,
          consumerSubscription: null,
        },
        plan: planDetails,
      })
      return
    }

    res.json({
      ok: true,
      provider,
      timestamp: now,
      agentType: body.agentType,
      dataType: body.dataType,
      audioS3Key: body.dataType === 'AUDIO' ? body.audioS3Key : null,
      response: {
        text: result.responseText,
        mode: result.mode,
      },
      usage: {
        tokensIn: result.tokensIn,
        tokensOut: result.tokensOut,
        tokensUsed: debit.effectiveTokensUsed,
        tokensRequired,
        partial: false,
      },
      tokensLeft: {
        vendor: null,
        tenantSubscription: debit.tenantRemaining,
        consumerSubscription: debit.consumerRemaining,
      },
      latencyMs: result.latencyMs,
      plan: planDetails,
      debug: {
        tenantSubscriptionId: subByKey.id,
        tenantId: subByKey.tenantId,
        vendorId: subByKey.vendorId,
        consumerId: consumer.id,
        idempotentHit: debit.idempotentHit,
      },
    })
  } catch (e) {
    return next(e)
  }
}
