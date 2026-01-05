import { Router } from 'express'
import { requireAdmin } from '../middleware/adminAuth.js'
import { createTenant } from '../controllers/tenantsAdminController.js'
import { createVendor, deleteVendor, listVendors } from '../controllers/adminVendorsController.js'
import {
	createMcpServer,
	deleteMcpServer,
	listMcpServers,
	validateMcpManifest,
} from '../controllers/adminMcpServersController.js'

export const adminRoutes = Router()

adminRoutes.use(requireAdmin)

adminRoutes.post('/tenants', createTenant)

adminRoutes.get('/vendors', listVendors)
adminRoutes.post('/vendors', createVendor)
adminRoutes.delete('/vendors/:vendorId', deleteVendor)

adminRoutes.get('/mcp-servers', listMcpServers)
adminRoutes.post('/mcp-servers', createMcpServer)
adminRoutes.delete('/mcp-servers/:serverId', deleteMcpServer)
adminRoutes.post('/mcp-servers/validate', validateMcpManifest)
