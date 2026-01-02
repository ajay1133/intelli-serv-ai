import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { HttpError } from '../lib/httpErrors.js'

const providerSchema = z.enum(['vendorA', 'vendorB'])

const agentCreateSchema = z.object({
  name: z.string().min(1),
  primaryProvider: providerSchema,
  fallbackProvider: providerSchema.optional().nullable(),
  systemPrompt: z.string().min(1),
  enabledTools: z.array(z.string()).optional().default([]),
})

const agentUpdateSchema = agentCreateSchema.partial().extend({
  name: z.string().min(1).optional(),
})

export async function listAgents(req: Request, res: Response) {
  const tenantId = req.tenant!.tenantId
  const agents = await prisma.agent.findMany({
    where: { tenantId },
    orderBy: { createdAt: 'asc' },
  })
  res.json({ agents })
}

export async function createAgent(req: Request, res: Response, next: NextFunction) {
  try {
    const tenantId = req.tenant!.tenantId
    const body = agentCreateSchema.parse(req.body)

    const created = await prisma.agent.create({
      data: {
        tenantId,
        name: body.name,
        primaryProvider: body.primaryProvider,
        fallbackProvider: body.fallbackProvider ?? null,
        systemPrompt: body.systemPrompt,
        enabledTools: body.enabledTools ?? [],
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

    const updated = await prisma.agent.update({
      where: { id: existing.id },
      data: {
        name: body.name ?? undefined,
        primaryProvider: body.primaryProvider ?? undefined,
        fallbackProvider: body.fallbackProvider === undefined ? undefined : body.fallbackProvider,
        systemPrompt: body.systemPrompt ?? undefined,
        enabledTools: body.enabledTools ?? undefined,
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
