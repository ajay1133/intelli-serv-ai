import { Router } from 'express'
import { requireTenant } from '../middleware/tenantAuth.js'
import { createAgent, listAgents, updateAgent } from '../controllers/agentsController.js'

export const agentsRoutes = Router()

agentsRoutes.use(requireTenant)

agentsRoutes.get('/', listAgents)
agentsRoutes.post('/', createAgent)
agentsRoutes.put('/:agentId', updateAgent)
