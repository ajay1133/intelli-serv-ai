import jwt from 'jsonwebtoken'
import { HttpError } from './httpErrors.js'

export type AccessTokenPayload = {
  typ: 'access'
  userType: 'ADMIN' | 'VENDOR' | 'TENANT'
  userId: string
}

export type RefreshTokenPayload = {
  typ: 'refresh'
  sessionId: string
  userType: 'ADMIN' | 'VENDOR' | 'TENANT'
  userId: string
}

function requireJwtSecret(): string {
  const secret = (process.env.JWT_SECRET ?? '').trim()
  if (!secret) throw new HttpError(500, 'JWT_SECRET_NOT_CONFIGURED', 'JWT_SECRET not configured')
  return secret
}

function parsePositiveInt(name: string, fallback: number): number {
  const raw = (process.env[name] ?? '').trim()
  if (!raw) return fallback
  const val = Number.parseInt(raw, 10)
  return Number.isFinite(val) && val > 0 ? val : fallback
}

export function accessTokenTtlSeconds(): number {
  return parsePositiveInt('JWT_ACCESS_TTL_SECONDS', 15 * 60)
}

export function refreshTokenTtlSeconds(): number {
  return parsePositiveInt('JWT_REFRESH_TTL_SECONDS', 30 * 24 * 3600)
}

export function signAccessToken(payload: Omit<AccessTokenPayload, 'typ'>): string {
  const secret = requireJwtSecret()
  return jwt.sign({ ...payload, typ: 'access' } satisfies AccessTokenPayload, secret, {
    expiresIn: accessTokenTtlSeconds(),
  })
}

export function signRefreshToken(payload: Omit<RefreshTokenPayload, 'typ'>): string {
  const secret = requireJwtSecret()
  return jwt.sign({ ...payload, typ: 'refresh' } satisfies RefreshTokenPayload, secret, {
    expiresIn: refreshTokenTtlSeconds(),
  })
}

export function verifyJwt(token: string): unknown {
  const secret = requireJwtSecret()
  try {
    return jwt.verify(token, secret)
  } catch {
    throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token')
  }
}

export function readBearerToken(headerValue: string | undefined | null): string {
  const raw = (headerValue ?? '').trim()
  const prefix = 'Bearer '
  if (!raw.toLowerCase().startsWith(prefix.toLowerCase())) {
    throw new HttpError(401, 'MISSING_BEARER_TOKEN', 'Missing Authorization: Bearer token')
  }
  const token = raw.slice(prefix.length).trim()
  if (!token) throw new HttpError(401, 'MISSING_BEARER_TOKEN', 'Missing Authorization: Bearer token')
  return token
}
