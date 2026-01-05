import { Router } from 'express'
import { requireTenant } from '../middleware/tenantAuth.js'
import { listActiveVendors } from '../controllers/vendorsController.js'

export const vendorsRoutes = Router()

vendorsRoutes.use(requireTenant)

vendorsRoutes.get('/', listActiveVendors)
