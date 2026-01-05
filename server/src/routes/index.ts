import { Router } from 'express'
import { adminRoutes } from './adminRoutes.js'
import { agentsRoutes } from './agentsRoutes.js'
import { tenantAccessKeysRoutes } from './tenantAccessKeysRoutes.js'
import { tenantConsumersRoutes } from './tenantConsumersRoutes.js'
import { mcpServersRoutes } from './mcpServersRoutes.js'
import { consumerInvokeRoutes } from './consumerInvokeRoutes.js'
import { vendorsRoutes } from './vendorsRoutes.js'

export const routes = Router()

routes.get('/health', (_req, res) => {
  res.json({ ok: true })
})

// Admin
routes.use('/admin', adminRoutes)

// Tenant-scoped API
routes.use('/v1/agents', agentsRoutes)
routes.use('/v1/access-keys', tenantAccessKeysRoutes)
routes.use('/v1/consumers', tenantConsumersRoutes)
routes.use('/v1/mcp-servers', mcpServersRoutes)
routes.use('/v1/vendors', vendorsRoutes)

// Consumer API (async queue)
routes.use('/v1/consumer', consumerInvokeRoutes)
