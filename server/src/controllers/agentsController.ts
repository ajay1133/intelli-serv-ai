import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'

const agentCreateSchema = z.object({
  name: z.string().min(1),
  systemPrompt: z.string().min(1),
  accessKeyId: z.string().min(1),
  mcpServerIds: z.array(z.string().min(1)).optional().default([]),
})

const agentUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  systemPrompt: z.string().min(1).optional(),
  accessKeyId: z.string().min(1).optional(),
  mcpServerIds: z.array(z.string().min(1)).optional(),
})

export async function listAgents(req: Request, res: Response) {
  const tenantId = req.tenant!.tenantId
  const agents = await prisma.agent.findMany({
    where: { tenantId },
    include: {
      accessKey: { include: { vendor: true } },
      mcpServers: { include: { mcpServer: true }, orderBy: { createdAt: 'asc' } },
    },
    orderBy: { createdAt: 'asc' },
  })
  res.json({ agents })
}

export async function createAgent(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenant!.tenantId
    const body = agentCreateSchema.parse(req.body)

    const accessKey = await prisma.tenantAccessKey.findFirst({
      where: { id: body.accessKeyId, tenantId, status: 'ACTIVE' },
    })
    if (!accessKey) throw new HttpError(400, 'INVALID_ACCESS_KEY', 'Invalid access key')

    if (body.mcpServerIds.length) {
      const count = await prisma.mcpServer.count({
        where: {
          id: { in: body.mcpServerIds },
          status: 'ACTIVE',
          OR: [{ tenantId: null }, { tenantId }],
        },
      })
      if (count !== body.mcpServerIds.length) throw new HttpError(400, 'INVALID_MCP_SERVER', 'Invalid MCP server')
    }

    const created = await prisma.agent.create({
      data: {
        tenantId,
        name: body.name,
        systemPrompt: body.systemPrompt,
        accessKeyId: body.accessKeyId,
        mcpServers: {
          create: body.mcpServerIds.map((mcpServerId) => ({ mcpServerId })),
        },
        status: 'ACTIVE',
      },
      include: {
        accessKey: { include: { vendor: true } },
        mcpServers: { include: { mcpServer: true }, orderBy: { createdAt: 'asc' } },
      },
    })

    res.status(201).json({ agent: created })
  } catch (err: any) {
    // Prisma unique violation
    if (err?.code === 'P2002') {
      return next(new HttpError(409, 'AGENT_NAME_TAKEN', 'Agent name already exists'))
    }
    return next(err)
  }
}

export async function updateAgent(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenant!.tenantId
    const agentId = req.params.agentId
    const body = agentUpdateSchema.parse(req.body)

    const existing = await prisma.agent.findFirst({ where: { id: agentId, tenantId } })
    if (!existing) {
      throw new HttpError(404, 'NOT_FOUND', 'Agent not found')
    }

    if (body.accessKeyId) {
      const accessKey = await prisma.tenantAccessKey.findFirst({
        where: { id: body.accessKeyId, tenantId, status: 'ACTIVE' },
      })
      if (!accessKey) throw new HttpError(400, 'INVALID_ACCESS_KEY', 'Invalid access key')
    }

    if (body.mcpServerIds) {
      const count = await prisma.mcpServer.count({
        where: {
          id: { in: body.mcpServerIds },
          status: 'ACTIVE',
          OR: [{ tenantId: null }, { tenantId }],
        },
      })
      if (count !== body.mcpServerIds.length) throw new HttpError(400, 'INVALID_MCP_SERVER', 'Invalid MCP server')
    }

    const updated = await prisma.agent.update({
      where: { id: existing.id },
      data: {
        name: body.name ?? undefined,
        systemPrompt: body.systemPrompt ?? undefined,
        accessKeyId: body.accessKeyId ?? undefined,
        mcpServers: body.mcpServerIds
          ? {
              deleteMany: {},
              create: body.mcpServerIds.map((mcpServerId) => ({ mcpServerId })),
            }
          : undefined,
      },
      include: {
        accessKey: { include: { vendor: true } },
        mcpServers: { include: { mcpServer: true }, orderBy: { createdAt: 'asc' } },
      },
    })

    res.json({ agent: updated })
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return next(new HttpError(409, 'AGENT_NAME_TAKEN', 'Agent name already exists'))
    }
    return next(err)
  }
}
