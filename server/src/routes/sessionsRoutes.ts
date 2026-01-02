import { Router } from 'express'
import { requireTenant } from '../middleware/tenantAuth.js'
import {
  createSession,
  getSessionTranscript,
  getUsageRollup,
  sendMessage,
} from '../controllers/sessionsController.js'

export const sessionsRoutes = Router()

sessionsRoutes.use(requireTenant)

  sessionsRoutes.get('/usage/rollup', getUsageRollup)

sessionsRoutes.post('/', createSession)
sessionsRoutes.get('/:sessionId', getSessionTranscript)
sessionsRoutes.post('/:sessionId/messages', sendMessage)

