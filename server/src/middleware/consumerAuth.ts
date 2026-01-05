import type { NextFunction, Request, Response } from 'express'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'

export type ConsumerContext = {
  consumerId: string
  tenantId: string
}

declare global {
  namespace Express {
    interface Request {
      consumer?: ConsumerContext
    }
  }
}

export async function requireConsumer(req: Request, _res: Response, next: NextFunction) {
  const apiKey = (req.header('x-consumer-api-key') ?? '').trim()
  if (!apiKey) return next(new HttpError(401, 'MISSING_CONSUMER_API_KEY', 'Missing x-consumer-api-key header'))

  const consumer = await prisma.consumer.findUnique({ where: { apiKey } })
  if (!consumer || consumer.status !== 'ACTIVE') {
    return next(new HttpError(401, 'INVALID_CONSUMER_API_KEY', 'Invalid consumer API key'))
  }

  req.consumer = { consumerId: consumer.id, tenantId: consumer.tenantId }
  return next()
}
