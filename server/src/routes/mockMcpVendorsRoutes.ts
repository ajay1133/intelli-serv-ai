import { Router } from 'express'
import { mcpInfer } from '../controllers/mockMcpVendorsController.js'
import { requireConsumer } from '../middleware/consumerAuth.js'
import { requireTenantSubscription } from '../middleware/tenantSubscriptionKey.js'
import { requireRateLimitForConsumer, requireRateLimitForTenantSubscription } from '../middleware/v2/rateLimit.js'

export const mockMcpVendorsRoutes = Router()

// Mock "MCP vendor server" endpoint.
// Includes randomized slow/fail behavior and expects headers:
// - x-tenant-api-key (or x_tenant_api_key)
// - x-consumer-api-key (or x_consumer_api_key)
mockMcpVendorsRoutes.post(
	'/:provider/infer',
	requireConsumer,
	requireRateLimitForConsumer,
	requireTenantSubscription,
	requireRateLimitForTenantSubscription,
	mcpInfer,
)
