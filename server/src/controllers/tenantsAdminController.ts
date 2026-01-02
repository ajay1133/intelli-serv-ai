import type { Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { randomBytes } from 'node:crypto'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'

const createTenantSchema = z.object({
  name: z.string().min(1),
})

function generateApiKey(): string {
  return `tenant_${randomBytes(16).toString('hex')}`
}

export async function createTenant(req: Request, res: Response, next: NextFunction) {
  try {
    const body = createTenantSchema.parse(req.body)
    const apiKey = generateApiKey()

    const tenant = await prisma.tenant.create({
      data: {
        name: body.name,
        apiKey,
      },
    })

    res.status(201).json({ tenantId: tenant.id, apiKey: tenant.apiKey })
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return next(new HttpError(409, 'TENANT_CONFLICT', 'Tenant conflict'))
    }
    return next(err)
  }
}
