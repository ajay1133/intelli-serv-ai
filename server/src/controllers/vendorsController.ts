import type { Request, Response } from 'express'
import { prisma } from '../db.js'

export async function listActiveVendors(_req: Request, res: Response) {
  const vendors = await prisma.vendor.findMany({ where: { status: 'ACTIVE' }, orderBy: { name: 'asc' } })
  res.json({ vendors })
}
