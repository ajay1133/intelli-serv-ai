import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'

const createVendorSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1).optional(),
})

function slugify(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')
}

export async function listVendors(_req: Request, res: Response) {
  const vendors = await prisma.vendor.findMany({ orderBy: { name: 'asc' } })
  res.json({ vendors })
}

export async function createVendor(req: Request, res: Response, next: NextFunction) {
  try {
    const body = createVendorSchema.parse(req.body)
    const slug = slugify(body.slug ?? body.name)
    if (!slug) throw new HttpError(400, 'INVALID_SLUG', 'Invalid vendor slug')

    const vendor = await prisma.vendor.create({
      data: {
        name: body.name,
        slug,
        status: 'ACTIVE',
      },
    })

    res.status(201).json({ vendor })
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return next(new HttpError(409, 'VENDOR_CONFLICT', 'Vendor name/slug already exists'))
    }
    return next(err)
  }
}

export async function deleteVendor(req: Request, res: Response) {
  const vendorId = String(req.params.vendorId || '')
  if (!vendorId) throw new HttpError(400, 'MISSING_VENDOR_ID', 'Missing vendorId')

  await prisma.vendor.delete({ where: { id: vendorId } })
  res.json({ ok: true })
}
