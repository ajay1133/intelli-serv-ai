import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'

const createAccessKeySchema = z.object({
  vendorId: z.string().min(1),
  name: z.string().min(1),
  secretArn: z.string().min(1).optional(),
})

export async function listAccessKeys(req: Request, res: Response) {
  const tenantId = req.tenant!.tenantId
  const accessKeys = await prisma.tenantAccessKey.findMany({
    where: { tenantId },
    include: { vendor: true },
    orderBy: { createdAt: 'asc' },
  })
  res.json({ accessKeys })
}

export async function createAccessKey(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenant!.tenantId
    const body = createAccessKeySchema.parse(req.body)

    const vendor = await prisma.vendor.findUnique({ where: { id: body.vendorId } })
    if (!vendor || vendor.status !== 'ACTIVE') throw new HttpError(400, 'INVALID_VENDOR', 'Invalid vendor')

    // AWS Secrets Manager integration will be added in the next slice.
    // For now, require caller to provide a secret ARN so we never store raw keys.
    const secretArn = (body.secretArn ?? '').trim()
    if (!secretArn) {
      throw new HttpError(400, 'MISSING_SECRET_ARN', 'Missing secretArn (AWS Secrets Manager)')
    }

    const accessKey = await prisma.tenantAccessKey.create({
      data: {
        tenantId,
        vendorId: vendor.id,
        name: body.name,
        secretArn,
        status: 'ACTIVE',
      },
      include: { vendor: true },
    })

    res.status(201).json({ accessKey })
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return next(new HttpError(409, 'ACCESS_KEY_CONFLICT', 'Access key name already exists'))
    }
    return next(err)
  }
}
