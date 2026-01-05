import { Router } from 'express'
import { requireTenant } from '../middleware/tenantAuth.js'
import { createAccessKey, listAccessKeys } from '../controllers/tenantAccessKeysController.js'

export const tenantAccessKeysRoutes = Router()

tenantAccessKeysRoutes.use(requireTenant)

tenantAccessKeysRoutes.get('/', listAccessKeys)
tenantAccessKeysRoutes.post('/', createAccessKey)
