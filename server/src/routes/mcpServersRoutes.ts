import { Router } from 'express'
import { requireTenant } from '../middleware/tenantAuth.js'
import { createTenantMcpServer, listTenantMcpServers } from '../controllers/tenantMcpServersController.js'

export const mcpServersRoutes = Router()

mcpServersRoutes.use(requireTenant)

mcpServersRoutes.get('/', listTenantMcpServers)

// Tenant can add a custom MCP server by providing a manifest URL.
mcpServersRoutes.post('/', createTenantMcpServer)
