import { Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { mockVendorAChat, mockVendorBChat } from '../vendors/mockVendors.js'
import { HttpError } from '../lib/httpErrors.js'

const messageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string(),
})

const chatBodySchema = z.object({
  systemPrompt: z.string().optional(),
  messages: z.array(messageSchema).min(1),
})

export async function vendorAChat(req: Request, res: Response, next: NextFunction) {
  try {
    const body = chatBodySchema.parse(req.body)
    const data = await mockVendorAChat(body)
    res.json(data)
  } catch (err: any) {
    const status = Number(err?.httpStatus)
    if (status === 500) {
      return next(new HttpError(500, 'VENDOR_A_500', 'VendorA failed'))
    }
    return next(err)
  }
}

export async function vendorBChat(req: Request, res: Response, next: NextFunction) {
  try {
    const body = chatBodySchema.parse(req.body)
    const data = await mockVendorBChat(body)
    res.json(data)
  } catch (err: any) {
    const status = Number(err?.httpStatus)
    if (status === 429) {
      return next(
        new HttpError(429, 'VENDOR_B_429', 'VendorB rate limited', {
          retryAfterMs: err?.retryAfterMs,
        }),
      )
    }
    return next(err)
  }
}
