import { Worker } from 'bullmq'
import { createRedisConnection } from './queue/redis.js'
import { CONSUMER_QUEUE_NAME, type ConsumerMessageJob } from './queue/consumerQueue.js'
import { prisma } from './db.js'

// Worker: consumes queued consumer prompts and processes them.
// For now, this is a safe scaffold so docker-compose can run a dedicated worker service.

async function main() {
  const connection = createRedisConnection()

  // eslint-disable-next-line no-console
  console.log(`[worker] starting; queue=${CONSUMER_QUEUE_NAME}`)

  const worker = new Worker<ConsumerMessageJob>(
    CONSUMER_QUEUE_NAME,
    async (job) => {
      const transactionId = job.data.transactionId

      // eslint-disable-next-line no-console
      console.log('[worker] received job', { id: job.id, transactionId })

      const claimed = await prisma.agentTransaction.updateMany({
        where: { id: transactionId, status: 'QUEUED' },
        data: { status: 'IN_PROGRESS' },
      })

      if (claimed.count === 0) {
        // Already processing, completed, failed, or missing.
        return { ok: true, skipped: true }
      }

      const txRow = await prisma.agentTransaction.findUnique({
        where: { id: transactionId },
        include: {
          agent: {
            include: {
              accessKey: { include: { vendor: true } },
              mcpServers: { include: { mcpServer: true } },
            },
          },
          consumer: true,
        },
      })

      if (!txRow) {
        return { ok: true, skipped: true }
      }

      try {
        if (!txRow.consumer || txRow.consumer.status !== 'ACTIVE') throw new Error('Consumer disabled')
        if (txRow.agent.status !== 'ACTIVE') throw new Error('Agent disabled')

        const startedAt = Date.now()
        // Placeholder execution: wire LangChain planning + MCP tool calls next.
        const responseText = `SYSTEM:\n${txRow.agent.systemPrompt}\n\nUSER:\n${job.data.prompt}`
        const latencyMs = Date.now() - startedAt

        const updated = await prisma.agentTransaction.updateMany({
          where: { id: txRow.id, status: 'IN_PROGRESS' },
          data: {
            status: 'COMPLETED',
            responseText,
            vendorHttpStatus: 200,
            latencyMs,
            errorCode: null,
            errorMessage: null,
          },
        })

        if (updated.count !== 1) throw new Error('Transaction status changed')

        return { ok: true }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        await prisma.agentTransaction.updateMany({
          where: { id: transactionId, status: 'IN_PROGRESS' },
          data: {
            status: 'FAILED',
            vendorHttpStatus: null,
            latencyMs: null,
            errorCode: 'WORKER_FAILED',
            errorMessage: message,
            responseText: `Error: ${message}`,
          },
        })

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
