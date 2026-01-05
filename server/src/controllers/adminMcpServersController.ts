import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'
import { fetchAndValidateManifest } from './mcpManifestController.js'

const createMcpServerSchema = z.object({
  manifestUrl: z.string().min(1),
  baseUrl: z.string().url().optional(),
})

export async function listMcpServers(_req: Request, res: Response) {
  const servers = await prisma.mcpServer.findMany({
    where: { tenantId: null },
    orderBy: { name: 'asc' },
  })
  res.json({ servers })
}

export async function createMcpServer(req: Request, res: Response, next: NextFunction) {
  try {
    const body = createMcpServerSchema.parse(req.body)
    const manifest = await fetchAndValidateManifest(body.manifestUrl)

    const server = await prisma.mcpServer.create({
      data: {
        tenantId: null,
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

export async function deleteMcpServer(req: Request, res: Response) {
  const serverId = String(req.params.serverId || '')
  if (!serverId) throw new HttpError(400, 'MISSING_SERVER_ID', 'Missing serverId')

  await prisma.mcpServer.delete({ where: { id: serverId } })
  res.json({ ok: true })
}

export async function validateMcpManifest(req: Request, res: Response) {
  const body = z.object({ manifestUrl: z.string().min(1) }).parse(req.body)
  const manifest = await fetchAndValidateManifest(body.manifestUrl)
  res.json({ manifest })
}
