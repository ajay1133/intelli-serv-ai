import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'
import { fetchAndValidateManifest } from './mcpManifestController.js'

const createCustomMcpServerSchema = z.object({
  manifestUrl: z.string().min(1),
  baseUrl: z.string().url().optional(),
})

export async function listTenantMcpServers(req: Request, res: Response) {
  const tenantId = req.tenant!.tenantId
  const servers = await prisma.mcpServer.findMany({
    where: {
      OR: [{ tenantId: null }, { tenantId }],
      status: 'ACTIVE',
    },
    orderBy: [{ tenantId: 'asc' }, { name: 'asc' }],
  })
  res.json({ servers })
}

export async function createTenantMcpServer(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenant!.tenantId
    const body = createCustomMcpServerSchema.parse(req.body)
    const manifest = await fetchAndValidateManifest(body.manifestUrl)

    const server = await prisma.mcpServer.create({
      data: {
        tenantId,
        name: manifest.name,
        description: manifest.description ?? '',
        manifestUrl: body.manifestUrl,
        baseUrl: body.baseUrl ?? manifest.baseUrl ?? null,
        tools: manifest.tools,
        status: 'ACTIVE',
      },
    })

    res.status(201).json({ server })
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return next(new HttpError(409, 'MCP_SERVER_CONFLICT', 'MCP server already exists'))
    }
    return next(err)
  }
}
