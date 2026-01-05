import type { NextFunction, Request, Response } from 'express'
import { HttpError } from '../lib/httpErrors.js'

declare global {
	namespace Express {
		interface Request {
			admin?: { ok: true }
		}
	}
}

export async function requireAdmin(req: Request, _res: Response, next: NextFunction) {
	const configured = (process.env.ADMIN_API_KEY ?? '').trim()
	if (!configured) {
		return next(new HttpError(500, 'ADMIN_API_KEY_NOT_CONFIGURED', 'Missing ADMIN_API_KEY env var'))
	}

	const incoming = (req.header('x-admin-api-key') ?? '').trim()
	if (!incoming) {
		return next(new HttpError(401, 'MISSING_ADMIN_KEY', 'Missing x-admin-api-key header'))
	}
	if (incoming !== configured) {
		return next(new HttpError(401, 'INVALID_ADMIN_KEY', 'Invalid admin API key'))
	}

	req.admin = { ok: true }
	return next()
}
