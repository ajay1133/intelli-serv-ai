import { Router } from 'express'
import { mockVendorsRoutes } from './mockVendorsRoutes.js'
import { mockMcpVendorsRoutes } from './mockMcpVendorsRoutes.js'
import { adminRoutes } from './adminRoutes.js'
import { agentsRoutes } from './agentsRoutes.js'
import { sessionsRoutes } from './sessionsRoutes.js'
import { uploadsRoutes } from './uploadsRoutes.js'
import { v2UploadsRoutes } from './v2UploadsRoutes.js'
import { v2ConsumerRequestsRoutes } from './v2ConsumerRequestsRoutes.js'
import { v2AuthRoutes } from './v2AuthRoutes.js'
import { v2TenantRoutes } from './v2TenantRoutes.js'
import { v2VendorRoutes } from './v2VendorRoutes.js'
import { v2AdminRoutes } from './v2AdminRoutes.js'

export const routes = Router()

routes.get('/health', (_req, res) => {
  res.json({ ok: true })
})

// Mocked vendor APIs (used by provider adapters)
routes.use('/mock/vendors', mockVendorsRoutes)

// Mocked MCP vendor server (V2)
routes.use('/mock/mcp/vendors', mockMcpVendorsRoutes)

// V2 Auth (JWT)
routes.use('/v2/auth', v2AuthRoutes)

// Admin
routes.use('/admin', adminRoutes)

// Tenant-scoped API
routes.use('/v1/agents', agentsRoutes)
routes.use('/v1/sessions', sessionsRoutes)
routes.use('/v1/uploads', uploadsRoutes)

// V2 uploads (tenant-subscription scoped)
routes.use('/v2/uploads', v2UploadsRoutes)

// V2 consumer API (async queue)
routes.use('/v2/consumer', v2ConsumerRequestsRoutes)

// V2 tenant API (subscription-key scoped)
routes.use('/v2/tenant', v2TenantRoutes)

// V2 vendor API (JWT)
routes.use('/v2/vendor', v2VendorRoutes)

// V2 admin API (JWT)
routes.use('/v2/admin', v2AdminRoutes)
