import { Router } from 'express'
import { requireAdmin } from '../middleware/adminAuth.js'
import { createTenant } from '../controllers/tenantsAdminController.js'

export const adminRoutes = Router()

adminRoutes.use(requireAdmin)

adminRoutes.post('/tenants', createTenant)
