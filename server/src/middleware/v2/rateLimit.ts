import type { NextFunction, Request, Response } from 'express'
import { prisma } from '../../db.js'
import { HttpError } from '../../lib/httpErrors.js'

function floorToSecond(date: Date): Date {
  return new Date(Math.floor(date.getTime() / 1000) * 1000)
}

async function ensureRateLimitRow(apiKey: string, userType: 'VENDOR' | 'TENANT' | 'CONSUMER'): Promise<number> {
  const defaults = await prisma.defaultRateLimitForUserType.findUnique({ where: { userType } })
  const max = defaults?.maxRequestsLimitPerSecond ?? (userType === 'CONSUMER' ? 10 : 1000)

  const rl = await prisma.rateLimit.upsert({
    where: { apiKey },
    update: { userType, maxRequestsAllowedPerSecond: max },
    create: {
      apiKey,
      userType,
      maxRequestsAllowedPerSecond: max,
    },
  })

  return rl.maxRequestsAllowedPerSecond
}

async function incrementAndCheck(apiKey: string, maxPerSecond: number): Promise<void> {
  const nowWindow = floorToSecond(new Date())

  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await prisma.requestLimit.findUnique({ where: { apiKey } })

    if (!current) {
      if (maxPerSecond < 1) throw new HttpError(429, 'RATE_LIMIT_EXCEEDED', 'Rate limit exceeded')
      try {
        await prisma.requestLimit.create({
          data: {
            apiKey,
            lastTrackedPerSecondRequestsIsoTime: nowWindow,
            lastTrackedPerSecondRequestsCount: 1,
          },
        })
        return
      } catch {
        continue
      }
    }

    const sameWindow = current.lastTrackedPerSecondRequestsIsoTime.getTime() === nowWindow.getTime()

    if (!sameWindow) {
      const updated = await prisma.requestLimit.updateMany({
        where: {
          apiKey,
          lastTrackedPerSecondRequestsIsoTime: current.lastTrackedPerSecondRequestsIsoTime,
          lastTrackedPerSecondRequestsCount: current.lastTrackedPerSecondRequestsCount,
        },
        data: {
          lastTrackedPerSecondRequestsIsoTime: nowWindow,
          lastTrackedPerSecondRequestsCount: 1,
        },
      })
      if (updated.count === 1) return
      continue
    }

    if (current.lastTrackedPerSecondRequestsCount + 1 > maxPerSecond) {
      throw new HttpError(429, 'RATE_LIMIT_EXCEEDED', 'Rate limit exceeded')
    }

    const updated = await prisma.requestLimit.updateMany({
      where: {
        apiKey,
        lastTrackedPerSecondRequestsIsoTime: nowWindow,
        lastTrackedPerSecondRequestsCount: current.lastTrackedPerSecondRequestsCount,
      },
      data: { lastTrackedPerSecondRequestsCount: { increment: 1 } },
    })

    if (updated.count === 1) return
  }

  throw new HttpError(503, 'RATE_LIMIT_TRY_AGAIN', 'Rate limit service busy, try again')
}

export function requireRateLimitForVendor(req: Request, _res: Response, next: NextFunction) {
  ;(async () => {
    const apiKey = req.vendorAuth?.apiKey
    if (!apiKey) throw new HttpError(500, 'RATE_LIMIT_MISSING_KEY', 'Missing vendor api key for rate limiting')

    const max = await ensureRateLimitRow(apiKey, 'VENDOR')
    await incrementAndCheck(apiKey, max)
    next()
  })().catch(next)
}

export function requireRateLimitForTenantSubscription(req: Request, _res: Response, next: NextFunction) {
  ;(async () => {
    const apiKey = req.tenantSubscription?.apiKey
    if (!apiKey) throw new HttpError(500, 'RATE_LIMIT_MISSING_KEY', 'Missing tenant api key for rate limiting')

    const max = await ensureRateLimitRow(apiKey, 'TENANT')
    await incrementAndCheck(apiKey, max)
    next()
  })().catch(next)
}

export function requireRateLimitForTenantJwt(req: Request, _res: Response, next: NextFunction) {
  ;(async () => {
    const tenantId = req.tenantAuth?.tenantId
    if (!tenantId) throw new HttpError(500, 'RATE_LIMIT_MISSING_KEY', 'Missing tenant auth for rate limiting')

    // Stable synthetic key so tenant billing still works even if subscription keys rotate/expire.
    const apiKey = `tenant_jwt_${tenantId}`
    const max = await ensureRateLimitRow(apiKey, 'TENANT')
    await incrementAndCheck(apiKey, max)
    next()
  })().catch(next)
}

export function requireRateLimitForConsumer(req: Request, _res: Response, next: NextFunction) {
  ;(async () => {
    const apiKey = req.consumer?.apiKey
    if (!apiKey) throw new HttpError(500, 'RATE_LIMIT_MISSING_KEY', 'Missing consumer api key for rate limiting')

    const max = await ensureRateLimitRow(apiKey, 'CONSUMER')
    await incrementAndCheck(apiKey, max)
    next()
  })().catch(next)
}
