import type { NextFunction, Request, Response } from 'express'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'

export type TenantContext = {
  tenantId: string
  apiKey: string
}

declare global {
  namespace Express {
    interface Request {
      tenant?: TenantContext
    }
  }
}

export async function requireTenant(req: Request, _res: Response, next: NextFunction) {
  const apiKey = (req.header('x-api-key') ?? '').trim()
  if (!apiKey) {
    return next(new HttpError(401, 'MISSING_API_KEY', 'Missing x-api-key header'))
  }

  const tenant = await prisma.tenant.findUnique({ where: { apiKey } })
  if (!tenant) {
    return next(new HttpError(401, 'INVALID_API_KEY', 'Invalid API key'))
  }

  req.tenant = { tenantId: tenant.id, apiKey }
  return next()
}
