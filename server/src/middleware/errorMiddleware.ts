import type { NextFunction, Request, Response } from 'express'
import { HttpError, type ApiErrorResponse } from '../lib/httpErrors.js'

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response<ApiErrorResponse>,
  _next: NextFunction,
) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    })
  }

  // Zod errors (avoid leaking stack traces)
  if (typeof err === 'object' && err && 'name' in err && (err as any).name === 'ZodError') {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        details: { issues: (err as any).issues },
      },
    })
  }

  // body-parser invalid JSON
  if (
    typeof err === 'object' &&
    err &&
    'type' in err &&
    (err as any).type === 'entity.parse.failed' &&
    ('status' in err || 'statusCode' in err)
  ) {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body is not valid JSON',
      },
    })
  }

  // eslint-disable-next-line no-console
  console.error('Unhandled error', err)

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    },
  })
}
