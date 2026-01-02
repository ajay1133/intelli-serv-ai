// Deprecated: vendor endpoints now use JWT via `requireVendorJwt`.
// This file is kept only for reference/backwards-compat during local development.

import type { NextFunction, Request, Response } from 'express'
import bcrypt from 'bcryptjs'
import { prisma } from '../../db.js'
import { HttpError } from '../../lib/httpErrors.js'

function parseBasicAuth(header: string): { email: string; password: string } | null {
  const trimmed = header.trim()
  if (!trimmed.toLowerCase().startsWith('basic ')) return null
  const encoded = trimmed.slice(6).trim()
  if (!encoded) return null

  let decoded = ''
  try {
    decoded = Buffer.from(encoded, 'base64').toString('utf8')
  } catch {
    return null
  }

  const idx = decoded.indexOf(':')
  if (idx <= 0) return null
  const email = decoded.slice(0, idx).trim()
  const password = decoded.slice(idx + 1)
  if (!email || !password) return null
  return { email, password }
}

export async function requireVendorBasicAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.header('authorization') ?? ''
  const creds = parseBasicAuth(header)
  if (!creds) return next(new HttpError(401, 'MISSING_VENDOR_AUTH', 'Missing Authorization: Basic header'))

  const vendor = await prisma.vendorAccount.findUnique({ where: { email: creds.email } })
  if (!vendor || vendor.status !== 'ACTIVE') {
    return next(new HttpError(401, 'INVALID_VENDOR_AUTH', 'Invalid vendor credentials'))
  }

  const ok = await bcrypt.compare(creds.password, vendor.passwordHash)
  if (!ok) return next(new HttpError(401, 'INVALID_VENDOR_AUTH', 'Invalid vendor credentials'))

  return next()
}
