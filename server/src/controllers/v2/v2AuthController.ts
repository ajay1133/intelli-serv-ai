import type { Request, Response } from 'express'
import bcrypt from 'bcryptjs'
import { prisma } from '../../db.js'
import { HttpError } from '../../lib/httpErrors.js'
import { sha256Hex } from '../../lib/hash.js'
import { refreshTokenTtlSeconds, signAccessToken, signRefreshToken, verifyJwt } from '../../lib/jwt.js'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { sendMockEmail } from '../../lib/mockEmail.js'

type PasswordResetTokenDelegate = {
  create: (args: any) => Promise<any>
  findUnique: (args: any) => Promise<any>
  update: (args: any) => Promise<any>
}

function passwordResetTokenDelegate(): PasswordResetTokenDelegate {
  const delegate = (prisma as any).passwordResetToken ?? (prisma as any).passwordResetTokens
  if (!delegate) {
    throw new HttpError(500, 'PRISMA_MODEL_MISSING', 'PasswordResetToken model is not available on Prisma client')
  }
  return delegate as PasswordResetTokenDelegate
}

function readNewPassword(req: Request): { newPassword: string; confirmPassword: string } {
  const body = requireBody(req)
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : ''
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : ''
  if (!newPassword || !confirmPassword) {
    throw new HttpError(400, 'MISSING_PASSWORD', 'Missing newPassword/confirmPassword')
  }
  if (newPassword !== confirmPassword) {
    throw new HttpError(400, 'PASSWORD_MISMATCH', 'Passwords do not match')
  }
  if (newPassword.length < 8) {
    throw new HttpError(400, 'WEAK_PASSWORD', 'Password must be at least 8 characters')
  }
  return { newPassword, confirmPassword }
}

function requireBody(req: Request): Record<string, unknown> {
  if (!req.body || typeof req.body !== 'object') throw new HttpError(400, 'INVALID_BODY', 'Invalid request body')
  return req.body as Record<string, unknown>
}

function readEmailPassword(req: Request): { email: string; password: string } {
  const body = requireBody(req)
  const email = typeof body.email === 'string' ? body.email.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!email || !password) throw new HttpError(400, 'MISSING_CREDENTIALS', 'Missing email/password')
  return { email, password }
}

const providerSchema = z.enum(['vendorA', 'vendorB'])
const accountTypeSchema = z.enum(['INDIVIDUAL', 'ORGANIZATION'])

const registerVendorSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  provider: providerSchema.optional().default('vendorA'),
  totalTokens: z.number().int().min(0),
})

const registerTenantSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  accountType: accountTypeSchema,
  organizationName: z.string().min(1).optional(),
  organizationAddress: z.string().min(1).optional(),
})

const passwordResetRequestSchema = z.object({
  userType: z.enum(['VENDOR', 'TENANT']),
  email: z.string().email(),
})

const passwordResetConfirmSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8),
  confirmPassword: z.string().min(8),
})

function generateTempPassword(): string {
  return `Temp-${randomBytes(8).toString('hex')}`
}

function generateVendorApiKey(): string {
  return `vendor_key_${randomBytes(16).toString('hex')}`
}

async function createPasswordResetToken(params: { userType: 'VENDOR' | 'TENANT'; userId: string }) {
  const rawToken = randomBytes(32).toString('hex')
  const tokenHash = sha256Hex(rawToken)
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000)

  await passwordResetTokenDelegate().create({
    data: {
      userType: params.userType,
      userId: params.userId,
      tokenHash,
      expiresAt,
    },
  })

  return { rawToken, expiresAt }
}

function resetLinkForToken(rawToken: string) {
  return `http://localhost:5173/reset-password?token=${encodeURIComponent(rawToken)}`
}

async function issueTokens(userType: 'ADMIN' | 'VENDOR' | 'TENANT', userId: string): Promise<{ accessToken: string; refreshToken: string }>{
  const accessToken = signAccessToken({ userType, userId })

  const session = await prisma.authSession.create({
    data: {
      userType,
      userId,
      refreshTokenHash: 'pending',
      expiresAt: new Date(Date.now() + refreshTokenTtlSeconds() * 1000),
    },
  })

  const refreshToken = signRefreshToken({ sessionId: session.id, userType, userId })

  await prisma.authSession.update({
    where: { id: session.id },
    data: { refreshTokenHash: sha256Hex(refreshToken) },
  })

  return { accessToken, refreshToken }
}

export async function adminLogin(req: Request, res: Response) {
  const { email, password } = readEmailPassword(req)

  const admin = await prisma.adminAccount.findUnique({ where: { email } })
  if (!admin || admin.status !== 'ACTIVE') throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid credentials')

  const ok = await bcrypt.compare(password, admin.passwordHash)
  if (!ok) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid credentials')

  const tokens = await issueTokens('ADMIN', admin.id)
  return res.json(tokens)
}

export async function vendorLogin(req: Request, res: Response) {
  const { email, password } = readEmailPassword(req)

  const vendor = await prisma.vendorAccount.findUnique({ where: { email } })
  if (!vendor || vendor.status !== 'ACTIVE') throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid credentials')

  const ok = await bcrypt.compare(password, vendor.passwordHash)
  if (!ok) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid credentials')

  const tokens = await issueTokens('VENDOR', vendor.id)
  return res.json(tokens)
}

export async function tenantLogin(req: Request, res: Response) {
  const { email, password } = readEmailPassword(req)

  const tenant = await prisma.tenantAccount.findUnique({ where: { email } })
  if (!tenant || tenant.status !== 'ACTIVE') throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid credentials')

  const ok = await bcrypt.compare(password, tenant.passwordHash)
  if (!ok) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid credentials')

  const tokens = await issueTokens('TENANT', tenant.id)
  return res.json(tokens)
}

export async function unifiedLogin(req: Request, res: Response) {
  const { email, password } = readEmailPassword(req)

  // Try admin first, then vendor, then tenant. Email uniqueness is enforced within each table,
  // but not necessarily across tables.
  const admin = await prisma.adminAccount.findUnique({ where: { email } })
  if (admin && admin.status === 'ACTIVE') {
    const ok = await bcrypt.compare(password, admin.passwordHash)
    if (ok) {
      const tokens = await issueTokens('ADMIN', admin.id)
      return res.json({ role: 'ADMIN', ...tokens })
    }
  }

  const vendor = await prisma.vendorAccount.findUnique({ where: { email } })
  if (vendor && vendor.status === 'ACTIVE') {
    const ok = await bcrypt.compare(password, vendor.passwordHash)
    if (ok) {
      const tokens = await issueTokens('VENDOR', vendor.id)
      return res.json({ role: 'VENDOR', ...tokens })
    }
  }

  const tenant = await prisma.tenantAccount.findUnique({ where: { email } })
  if (tenant && tenant.status === 'ACTIVE') {
    const ok = await bcrypt.compare(password, tenant.passwordHash)
    if (ok) {
      const tokens = await issueTokens('TENANT', tenant.id)
      return res.json({ role: 'TENANT', ...tokens })
    }
  }

  throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid credentials')
}

function expectObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object') throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token')
  return value as Record<string, unknown>
}

async function rotateRefreshToken(refreshToken: string, expectedUserType: 'ADMIN' | 'VENDOR' | 'TENANT') {
  const decoded = expectObject(verifyJwt(refreshToken))

  if (
    decoded.typ !== 'refresh' ||
    decoded.userType !== expectedUserType ||
    typeof decoded.sessionId !== 'string' ||
    typeof decoded.userId !== 'string'
  ) {
    throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token')
  }

  const session = await prisma.authSession.findUnique({ where: { id: decoded.sessionId } })
  if (!session) throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token')
  if (session.userType !== expectedUserType) throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token')
  if (session.userId !== decoded.userId) throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token')
  if (session.revokedAt) throw new HttpError(401, 'SESSION_REVOKED', 'Session revoked')
  if (session.expiresAt.getTime() <= Date.now()) throw new HttpError(401, 'SESSION_EXPIRED', 'Session expired')

  const incomingHash = sha256Hex(refreshToken)
  if (incomingHash !== session.refreshTokenHash) throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token')

  const accessToken = signAccessToken({ userType: expectedUserType, userId: decoded.userId })
  const newRefreshToken = signRefreshToken({ sessionId: session.id, userType: expectedUserType, userId: decoded.userId })

  await prisma.authSession.update({
    where: { id: session.id },
    data: {
      refreshTokenHash: sha256Hex(newRefreshToken),
      expiresAt: new Date(Date.now() + refreshTokenTtlSeconds() * 1000),
    },
  })

  return { accessToken, refreshToken: newRefreshToken }
}

export async function adminRefresh(req: Request, res: Response) {
  const body = requireBody(req)
  const refreshToken = typeof body.refreshToken === 'string' ? body.refreshToken.trim() : ''
  if (!refreshToken) throw new HttpError(400, 'MISSING_REFRESH_TOKEN', 'Missing refreshToken')
  return res.json(await rotateRefreshToken(refreshToken, 'ADMIN'))
}

export async function vendorRefresh(req: Request, res: Response) {
  const body = requireBody(req)
  const refreshToken = typeof body.refreshToken === 'string' ? body.refreshToken.trim() : ''
  if (!refreshToken) throw new HttpError(400, 'MISSING_REFRESH_TOKEN', 'Missing refreshToken')
  return res.json(await rotateRefreshToken(refreshToken, 'VENDOR'))
}

export async function tenantRefresh(req: Request, res: Response) {
  const body = requireBody(req)
  const refreshToken = typeof body.refreshToken === 'string' ? body.refreshToken.trim() : ''
  if (!refreshToken) throw new HttpError(400, 'MISSING_REFRESH_TOKEN', 'Missing refreshToken')
  return res.json(await rotateRefreshToken(refreshToken, 'TENANT'))
}

export async function logout(req: Request, res: Response) {
  const body = requireBody(req)
  const refreshToken = typeof body.refreshToken === 'string' ? body.refreshToken.trim() : ''
  if (!refreshToken) throw new HttpError(400, 'MISSING_REFRESH_TOKEN', 'Missing refreshToken')

  const decoded = expectObject(verifyJwt(refreshToken))
  if (decoded.typ !== 'refresh' || typeof decoded.sessionId !== 'string') {
    throw new HttpError(400, 'INVALID_REFRESH_TOKEN', 'Invalid refreshToken')
  }

  await prisma.authSession.updateMany({ where: { id: decoded.sessionId }, data: { revokedAt: new Date() } })
  return res.json({ ok: true })
}

export async function changePassword(req: Request, res: Response) {
  const { newPassword } = readNewPassword(req)

  const auth = req.anyAuth
  if (!auth) throw new HttpError(401, 'UNAUTHORIZED', 'Unauthorized')

  const passwordHash = await bcrypt.hash(newPassword, 10)

  if (auth.userType === 'ADMIN') {
    await prisma.adminAccount.update({ where: { id: auth.userId }, data: { passwordHash } })
  } else if (auth.userType === 'VENDOR') {
    await prisma.vendorAccount.update({ where: { id: auth.userId }, data: { passwordHash } })
  } else if (auth.userType === 'TENANT') {
    await prisma.tenantAccount.update({ where: { id: auth.userId }, data: { passwordHash } })
  }

  return res.json({ ok: true })
}

export async function registerVendor(req: Request, res: Response) {
  const body = registerVendorSchema.parse(req.body)

  const tempPassword = generateTempPassword()
  const passwordHash = await bcrypt.hash(tempPassword, 10)
  const apiKey = generateVendorApiKey()

  let created: { id: string; name: string; email: string }
  try {
    created = await prisma.vendorAccount.create({
      data: {
        name: body.name,
        email: body.email,
        passwordHash,
        provider: body.provider,
        apiKey,
        totalTokens: body.totalTokens,
        remainingTokens: body.totalTokens,
        status: 'ACTIVE',
      },
      select: { id: true, name: true, email: true },
    })
  } catch (e: any) {
    if (e?.code === 'P2002') throw new HttpError(409, 'EMAIL_IN_USE', 'Email is already registered')
    throw e
  }

  const reset = await createPasswordResetToken({ userType: 'VENDOR', userId: created.id })

  await sendMockEmail({
    toEmail: created.email,
    subject: 'Welcome! Your vendor account password',
    bodyText: `Hello ${created.name},\n\nYour vendor account has been created.\n\nTemporary password: ${tempPassword}\n\nSet a new password using this link (recommended):\n${resetLinkForToken(reset.rawToken)}\n\nIf the link expires, request a new reset link from the login page.`,
  })

  return res.status(201).json({ ok: true })
}

export async function registerTenant(req: Request, res: Response) {
  const body = registerTenantSchema.parse(req.body)

  if (body.accountType === 'ORGANIZATION') {
    if (!body.organizationName || !body.organizationAddress) {
      throw new HttpError(400, 'MISSING_ORG_FIELDS', 'organizationName and organizationAddress are required for ORGANIZATION')
    }
  }

  const tempPassword = generateTempPassword()
  const passwordHash = await bcrypt.hash(tempPassword, 10)

  let created: { id: string; name: string; email: string }
  try {
    created = await prisma.tenantAccount.create({
      data: {
        name: body.name,
        email: body.email,
        passwordHash,
        accountType: body.accountType,
        organizationName: body.organizationName,
        organizationAddress: body.organizationAddress,
        status: 'ACTIVE',
      },
      select: { id: true, name: true, email: true },
    })
  } catch (e: any) {
    if (e?.code === 'P2002') throw new HttpError(409, 'EMAIL_IN_USE', 'Email is already registered')
    throw e
  }

  const reset = await createPasswordResetToken({ userType: 'TENANT', userId: created.id })

  await sendMockEmail({
    toEmail: created.email,
    subject: 'Welcome! Your tenant account password',
    bodyText: `Hello ${created.name},\n\nYour tenant account has been created.\n\nTemporary password: ${tempPassword}\n\nSet a new password using this link (recommended):\n${resetLinkForToken(reset.rawToken)}\n\nIf the link expires, request a new reset link from the login page.`,
  })

  return res.status(201).json({ ok: true })
}

export async function requestPasswordReset(req: Request, res: Response) {
  const body = passwordResetRequestSchema.parse(req.body)
  const email = body.email.trim()

  // Avoid account enumeration.
  let user: { id: string; name: string; email: string } | null = null
  if (body.userType === 'VENDOR') {
    user = await prisma.vendorAccount.findUnique({ where: { email }, select: { id: true, name: true, email: true } })
  } else if (body.userType === 'TENANT') {
    user = await prisma.tenantAccount.findUnique({ where: { email }, select: { id: true, name: true, email: true } })
  }

  if (user) {
    const reset = await createPasswordResetToken({ userType: body.userType, userId: user.id })
    await sendMockEmail({
      toEmail: user.email,
      subject: 'Password reset link',
      bodyText: `Hello ${user.name},\n\nReset your password using this link:\n${resetLinkForToken(reset.rawToken)}\n\nThis link expires in 1 hour.`,
    })
  }

  return res.json({ ok: true })
}

export async function confirmPasswordReset(req: Request, res: Response) {
  const body = passwordResetConfirmSchema.parse(req.body)
  if (body.newPassword !== body.confirmPassword) {
    throw new HttpError(400, 'PASSWORD_MISMATCH', 'Passwords do not match')
  }
  if (body.newPassword.length < 8) {
    throw new HttpError(400, 'WEAK_PASSWORD', 'Password must be at least 8 characters')
  }

  const tokenHash = sha256Hex(body.token)
  const record = await passwordResetTokenDelegate().findUnique({ where: { tokenHash } })
  if (!record) throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token')
  if (record.usedAt) throw new HttpError(401, 'TOKEN_USED', 'Invalid or expired token')
  if (record.expiresAt.getTime() <= Date.now()) throw new HttpError(401, 'TOKEN_EXPIRED', 'Invalid or expired token')

  const passwordHash = await bcrypt.hash(body.newPassword, 10)
  if (record.userType === 'VENDOR') {
    await prisma.vendorAccount.update({ where: { id: record.userId }, data: { passwordHash } })
  } else if (record.userType === 'TENANT') {
    await prisma.tenantAccount.update({ where: { id: record.userId }, data: { passwordHash } })
  } else {
    throw new HttpError(400, 'INVALID_USER_TYPE', 'Invalid password reset token')
  }

  await passwordResetTokenDelegate().update({ where: { tokenHash }, data: { usedAt: new Date() } })
  return res.json({ ok: true })
}
