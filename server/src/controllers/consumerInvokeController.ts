import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'
import { getConsumerQueue } from '../queue/consumerQueue.js'

const invokeSchema = z.object({
  agentId: z.string().min(1),
  prompt: z.string().min(1),
})

export async function invokeAgent(req: Request, res: Response, next: NextFunction) {
  try {
    const consumer = req.consumer!
    const body = invokeSchema.parse(req.body)

    const agent = await prisma.agent.findFirst({ where: { id: body.agentId, tenantId: consumer.tenantId, status: 'ACTIVE' } })
    if (!agent) throw new HttpError(404, 'AGENT_NOT_FOUND', 'Agent not found')

    const tx = await prisma.agentTransaction.create({
      data: {
        tenantId: consumer.tenantId,
        consumerId: consumer.consumerId,
        agentId: agent.id,
        requestText: body.prompt,
        status: 'QUEUED',
      },
    })

    const queue = getConsumerQueue()
    await queue.add('invoke', {
      agentId: agent.id,
      transactionId: tx.id,
      tenantId: consumer.tenantId,
      consumerId: consumer.consumerId,
      prompt: body.prompt,
    })

    res.status(202).json({ requestId: tx.id, status: tx.status })
  } catch (err) {
    return next(err)
  }
}

export async function getInvokeStatus(req: Request, res: Response) {
  const consumer = req.consumer!
  const requestId = String(req.params.requestId || '')
  if (!requestId) throw new HttpError(400, 'MISSING_REQUEST_ID', 'Missing requestId')

  const tx = await prisma.agentTransaction.findFirst({
    where: { id: requestId, tenantId: consumer.tenantId, consumerId: consumer.consumerId },
  })

  if (!tx) throw new HttpError(404, 'NOT_FOUND', 'Request not found')

  res.json({
    requestId: tx.id,
    status: tx.status,
    responseText: tx.responseText ?? null,
    errorCode: tx.errorCode ?? null,
    errorMessage: tx.errorMessage ?? null,
  })
}
