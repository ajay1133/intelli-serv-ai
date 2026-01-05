import { Router } from 'express'
import { requireTenant } from '../middleware/tenantAuth.js'
import { createConsumer, listConsumers } from '../controllers/tenantConsumersController.js'

export const tenantConsumersRoutes = Router()

tenantConsumersRoutes.use(requireTenant)

tenantConsumersRoutes.get('/', listConsumers)
tenantConsumersRoutes.post('/', createConsumer)
