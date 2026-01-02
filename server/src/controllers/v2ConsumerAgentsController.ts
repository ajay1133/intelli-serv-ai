import type { Request, Response } from 'express'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'

export async function listAccessibleAgentsForConsumer(req: Request, res: Response) {
  const consumerId = req.consumer!.consumerId
  const tenantSub = req.tenantSubscription!

  const consumerSub = await prisma.tenantConsumerSubscription.findFirst({
    where: {
      tenantId: tenantSub.tenantId,
      consumerId,
      status: 'ACTIVE',
    },
  })

  if (!consumerSub) throw new HttpError(403, 'CONSUMER_NOT_SUBSCRIBED', 'Consumer is not subscribed to this tenant')
  if (consumerSub.validTill.getTime() <= Date.now()) {
    throw new HttpError(403, 'CONSUMER_SUBSCRIPTION_EXPIRED', 'Consumer subscription expired')
  }

  const agents = await prisma.tenantAgent.findMany({
    where: {
      tenantId: tenantSub.tenantId,
      status: 'ACTIVE',
      vendors: { some: { status: 'ACTIVE' } },
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      name: true,
      agentType: true,
      status: true,
      createdAt: true,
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
