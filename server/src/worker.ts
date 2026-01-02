import { Worker } from 'bullmq'
import { Prisma } from '@prisma/client'
import { createRedisConnection } from './queue/redis.js'
import { CONSUMER_QUEUE_NAME, type ConsumerMessageJob } from './queue/consumerQueue.js'
import { prisma } from './db.js'
import { callMockMcpVendorServer } from './vendors/mockMcpVendorServer.js'
import { HttpError } from './lib/httpErrors.js'

// V2 worker: consumes queued consumer prompts and processes them.
// For now, this is a safe scaffold so docker-compose can run a dedicated worker service.

async function main() {
  const connection = createRedisConnection()

  // eslint-disable-next-line no-console
  console.log(`[worker] starting; queue=${CONSUMER_QUEUE_NAME}`)

  const worker = new Worker<ConsumerMessageJob>(
    CONSUMER_QUEUE_NAME,
    async (job) => {
      const requestId = job.data.requestId

      // eslint-disable-next-line no-console
      console.log('[worker] received job', { id: job.id, requestId })

      // Acquire the transaction for processing (avoid double-processing).
      const claimed = await prisma.agentConsumerTransaction.updateMany({
        where: { id: requestId, status: 'QUEUED' },
        data: { status: 'IN_PROGRESS' },
      })

      if (claimed.count === 0) {
        // Already processing, completed, failed, or missing.
        return { ok: true, skipped: true }
      }

      const txRow = await prisma.agentConsumerTransaction.findUnique({
        where: { id: requestId },
        include: {
          agent: {
            include: {
              subscriptionKeys: {
                orderBy: { priority: 'asc' },
                include: {
                  subscription: {
                    include: {
                      vendor: true,
                      plan: true,
                    },
                  },
                },
              },
              vendorSubscription: { include: { vendor: true, plan: true } },
            },
          },
          vendor: true,
          subscription: { include: { vendor: true, plan: true } },
        },
      })

      if (!txRow) {
        return { ok: true, skipped: true }
      }

      try {
        const consumer = await prisma.consumer.findUnique({ where: { id: txRow.consumerId } })
        if (!consumer || consumer.status !== 'ACTIVE') throw new Error('Consumer disabled')

        const consumerSub = await prisma.tenantConsumerSubscription.findFirst({
          where: { tenantId: txRow.tenantId, consumerId: txRow.consumerId, status: 'ACTIVE' },
        })

        if (!consumerSub) throw new Error('Consumer not subscribed to tenant')
        if (consumerSub.validTill.getTime() <= Date.now()) throw new Error('Consumer subscription expired')

        const candidates = txRow.agent.subscriptionKeys.length
          ? txRow.agent.subscriptionKeys.map((k) => k.subscription)
          : txRow.agent.vendorSubscription
            ? [txRow.agent.vendorSubscription]
            : [txRow.subscription]

        const preferredKey = job.data.tenantApiKey
        const preferred = candidates.find((s) => s.apiKey === preferredKey) ?? null
        const ordered = preferred ? [preferred, ...candidates.filter((s) => s.apiKey !== preferredKey)] : candidates

        let vendorResult:
          | {
              responseText: string
              tokensIn: number
              tokensOut: number
              latencyMs: number
              tokensUsed: number
              usedSubscriptionId: string
              usedVendorId: string
              usedProvider: any
              usedTenantApiKey: string
            }
          | null = null

        let lastErr: unknown = null

        for (const sub of ordered) {
          if (sub.status !== 'ACTIVE') {
            lastErr = new Error('Tenant subscription disabled')
            continue
          }
          if (sub.validTill.getTime() <= Date.now()) {
            lastErr = new Error('Tenant subscription expired')
            continue
          }
          if (sub.vendor.status !== 'ACTIVE') {
            lastErr = new Error('Vendor account disabled')
            continue
          }

          for (let attempt = 0; attempt <= 2; attempt++) {
            try {
              const r = await callMockMcpVendorServer({
                provider: sub.vendor.provider,
                tenantApiKey: sub.apiKey,
                consumerApiKey: job.data.consumerApiKey,
                agentId: txRow.agentId,
                systemPrompt: txRow.agent.systemPrompt,
                prompt: job.data.prompt,
                agentType: txRow.agent.agentType,
                dataType: job.data.dataType,
                audioS3Key: job.data.audioS3Key,
                requestId: txRow.id,
              })

              vendorResult = {
                ...r,
                usedSubscriptionId: sub.id,
                usedVendorId: sub.vendorId,
                usedProvider: sub.vendor.provider,
                usedTenantApiKey: sub.apiKey,
              }
              break
            } catch (e) {
              lastErr = e
              // retry up to 2 times; then fall back to next subscription key
              if (attempt >= 2) break
            }
          }

          if (vendorResult) break
        }

        if (!vendorResult) {
          const message = lastErr instanceof Error ? lastErr.message : String(lastErr)
          throw new Error(message)
        }

        // Tokens are debited inside the mock MCP endpoint (to keep behavior identical to Postman calls).
        const tokensUsed = vendorResult.tokensUsed

        const usedSub = ordered.find((s) => s.id === vendorResult!.usedSubscriptionId) ?? null
        if (!usedSub) {
          throw new HttpError(500, 'USED_SUBSCRIPTION_NOT_FOUND', 'Internal error: used subscription not found in candidates')
        }

        // Usage cost is derived from the prepaid plan: (plan.cost / plan.tokens) * tokensUsed
        const planTokens = Math.max(1, usedSub.plan.tokens)
        const unitCost = new Prisma.Decimal(usedSub.plan.cost.toString()).div(planTokens)
        const incurredCost = unitCost.mul(tokensUsed)
        const incurredCostRounded = new Prisma.Decimal(incurredCost.toFixed(9))
        const incurredCostUnit = usedSub.plan.costUnit

        await prisma.$transaction(async (db) => {
          await db.tenantAgent.update({
            where: { id: txRow.agentId },
            data: {
              tokensUsed: { increment: tokensUsed },
              incurredCost: { increment: incurredCostRounded },
              incurredCostUnit,
            },
          })

          const updated = await db.agentConsumerTransaction.updateMany({
            where: { id: txRow.id, status: 'IN_PROGRESS' },
            data: {
              status: 'COMPLETED',
              vendorId: vendorResult.usedVendorId,
              subscriptionId: vendorResult.usedSubscriptionId,
              tokensUsed,
              incurredCost: incurredCostRounded,
              incurredCostUnit,
              responseText: vendorResult.responseText,
            },
          })

          if (updated.count !== 1) throw new Error('Transaction status changed')

          if (txRow.idempotencyKey) {
            const payload = {
              requestId: txRow.id,
              status: 'COMPLETED',
              result: {
                responseText: vendorResult.responseText,
                tokensUsed,
                  incurredCost: incurredCostRounded,
                  incurredCostUnit,
              },
            }

            await db.v2IdempotencyRecord.updateMany({
              where: { consumerId: txRow.consumerId, idempotencyKey: txRow.idempotencyKey },
              data: { status: 'COMPLETED', responseJson: payload },
            })
          }
        })

        return { ok: true }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)

        await prisma.agentConsumerTransaction.updateMany({
          where: { id: requestId, status: 'IN_PROGRESS' },
          data: {
            status: 'FAILED',
            responseText: `Error: ${message}`,
          },
        })

        if (txRow.idempotencyKey) {
          await prisma.v2IdempotencyRecord.updateMany({
            where: { consumerId: txRow.consumerId, idempotencyKey: txRow.idempotencyKey },
            data: { status: 'FAILED', responseJson: { requestId, status: 'FAILED', error: { message } } },
          })
        }

        throw err
      }
    },
    { connection },
  )

  worker.on('failed', (job, err) => {
    // eslint-disable-next-line no-console
    console.error('[worker] job failed', { id: job?.id, err: err?.message })
  })

  worker.on('completed', (job) => {
    // eslint-disable-next-line no-console
    console.log('[worker] job completed', { id: job.id })
  })
}

void main()
