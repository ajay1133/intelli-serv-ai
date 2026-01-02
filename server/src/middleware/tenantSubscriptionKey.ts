import type { NextFunction, Request, Response } from 'express'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'

export type TenantSubscriptionContext = {
  subscriptionId: string
  tenantId: string
  vendorId: string
  apiKey: string
}

declare global {
  namespace Express {
    interface Request {
      tenantSubscription?: TenantSubscriptionContext
    }
  }
}

export async function requireTenantSubscription(req: Request, _res: Response, next: NextFunction) {
  const apiKey = (req.header('x-tenant-api-key') ?? '').trim()
  if (!apiKey) return next(new HttpError(401, 'MISSING_TENANT_API_KEY', 'Missing x-tenant-api-key header'))

  const sub = await prisma.vendorTenantSubscription.findUnique({ where: { apiKey } })
  if (!sub || sub.status !== 'ACTIVE') {
    return next(new HttpError(401, 'INVALID_TENANT_API_KEY', 'Invalid tenant API key'))
  }

  // If the caller is an authenticated tenant, the subscription key must belong to that tenant.
  if (req.tenantAuth?.tenantId && sub.tenantId !== req.tenantAuth.tenantId) {
    return next(new HttpError(403, 'FORBIDDEN', 'Subscription key does not belong to this tenant'))
  }

  if (sub.validTill.getTime() <= Date.now()) {
    return next(new HttpError(403, 'SUBSCRIPTION_EXPIRED', 'Tenant subscription expired'))
  }

  req.tenantSubscription = {
    subscriptionId: sub.id,
    tenantId: sub.tenantId,
    vendorId: sub.vendorId,
    apiKey,
  }

  return next()
}
