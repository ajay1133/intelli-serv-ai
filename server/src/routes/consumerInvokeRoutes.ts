import { Router } from 'express'
import { requireConsumer } from '../middleware/consumerAuth.js'
import { getInvokeStatus, invokeAgent } from '../controllers/consumerInvokeController.js'

export const consumerInvokeRoutes = Router()

consumerInvokeRoutes.use(requireConsumer)

consumerInvokeRoutes.post('/invoke', invokeAgent)
consumerInvokeRoutes.get('/invoke/:requestId', getInvokeStatus)
