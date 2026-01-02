import type { NextFunction, Request, Response } from 'express'
import { prisma } from '../../db.js'
import { HttpError } from '../../lib/httpErrors.js'
import { readBearerToken, verifyJwt } from '../../lib/jwt.js'

export type AdminAuthContext = { adminId: string }
export type VendorAuthContext = { vendorId: string; apiKey: string }
export type TenantAuthContext = { tenantId: string }
export type AnyAuthContext = { userType: 'ADMIN' | 'VENDOR' | 'TENANT'; userId: string }

declare global {
  namespace Express {
    interface Request {
      adminAuth?: AdminAuthContext
      vendorAuth?: VendorAuthContext
      tenantAuth?: TenantAuthContext
      anyAuth?: AnyAuthContext
    }
  }
}

function expectObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object') throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token')
  return value as Record<string, unknown>
}

export async function requireAdminJwt(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = readBearerToken(req.header('authorization'))
    const decoded = expectObject(verifyJwt(token))

    if (decoded.typ !== 'access' || decoded.userType !== 'ADMIN' || typeof decoded.userId !== 'string') {
      throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token')
    }

    const admin = await prisma.adminAccount.findUnique({ where: { id: decoded.userId } })
    if (!admin || admin.status !== 'ACTIVE') throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')

    req.adminAuth = { adminId: admin.id }
    return next()
  } catch (err) {
    return next(err)
  }
}

export async function requireVendorJwt(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = readBearerToken(req.header('authorization'))
    const decoded = expectObject(verifyJwt(token))

    if (decoded.typ !== 'access' || decoded.userType !== 'VENDOR' || typeof decoded.userId !== 'string') {
      throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token')
    }

    const vendor = await prisma.vendorAccount.findUnique({ where: { id: decoded.userId } })
    if (!vendor || vendor.status !== 'ACTIVE') throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')

    req.vendorAuth = { vendorId: vendor.id, apiKey: vendor.apiKey }
    return next()
  } catch (err) {
    return next(err)
  }
}

export async function requireTenantJwt(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = readBearerToken(req.header('authorization'))
    const decoded = expectObject(verifyJwt(token))

    if (decoded.typ !== 'access' || decoded.userType !== 'TENANT' || typeof decoded.userId !== 'string') {
      throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token')
    }

    const tenant = await prisma.tenantAccount.findUnique({ where: { id: decoded.userId } })
    if (!tenant || tenant.status !== 'ACTIVE') throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')

    req.tenantAuth = { tenantId: tenant.id }
    return next()
  } catch (err) {
    return next(err)
  }
}

export async function requireAnyJwt(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = readBearerToken(req.header('authorization'))
    const decoded = expectObject(verifyJwt(token))

    if (decoded.typ !== 'access' || typeof decoded.userType !== 'string' || typeof decoded.userId !== 'string') {
      throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token')
    }

    if (decoded.userType !== 'ADMIN' && decoded.userType !== 'VENDOR' && decoded.userType !== 'TENANT') {
      throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token')
    }

    // Verify user exists and is active.
    if (decoded.userType === 'ADMIN') {
      const admin = await prisma.adminAccount.findUnique({ where: { id: decoded.userId } })
      if (!admin || admin.status !== 'ACTIVE') throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')
    }

    if (decoded.userType === 'VENDOR') {
      const vendor = await prisma.vendorAccount.findUnique({ where: { id: decoded.userId } })
      if (!vendor || vendor.status !== 'ACTIVE') throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')
    }

    if (decoded.userType === 'TENANT') {
      const tenant = await prisma.tenantAccount.findUnique({ where: { id: decoded.userId } })
      if (!tenant || tenant.status !== 'ACTIVE') throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')
    }

    req.anyAuth = { userType: decoded.userType, userId: decoded.userId }
    return next()
  } catch (err) {
    return next(err)
  }
}
