import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { randomBytes } from 'node:crypto'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'

const createConsumerSchema = z.object({
  name: z.string().min(1),
})

function generateConsumerApiKey(): string {
  return `consumer_${randomBytes(16).toString('hex')}`
}

export async function listConsumers(req: Request, res: Response) {
  const tenantId = req.tenant!.tenantId
  const consumers = await prisma.consumer.findMany({ where: { tenantId }, orderBy: { createdAt: 'asc' } })
  res.json({ consumers })
}

export async function createConsumer(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenant!.tenantId
    const body = createConsumerSchema.parse(req.body)

    const consumer = await prisma.consumer.create({
      data: {
        tenantId,
        name: body.name,
        apiKey: generateConsumerApiKey(),
        status: 'ACTIVE',
      },
    })

    res.status(201).json({ consumer })
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return next(new HttpError(409, 'CONSUMER_CONFLICT', 'Consumer conflict'))
    }
    return next(err)
  }
}
