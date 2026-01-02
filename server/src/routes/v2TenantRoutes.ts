import { Router } from 'express'
import {
	createTenantAgent,
	createTenantConsumer,
	disableTenantAgent,
	disableTenantConsumer,
	getTenantOverview,
	getTenantBillingOptions,
	getTenantBilling,
	getTenantSubscription,
	listTenantSubscriptions,
	listTenantUsageHistory,
	listTenantAgents,
} from '../controllers/v2/v2TenantController.js'
import { requireTenantSubscription } from '../middleware/tenantSubscriptionKey.js'
import { requireTenantJwt } from '../middleware/v2/jwtAuth.js'
import { requireRateLimitForTenantJwt, requireRateLimitForTenantSubscription } from '../middleware/v2/rateLimit.js'

export const v2TenantRoutes = Router()

v2TenantRoutes.use(requireTenantJwt)

// Billing is tenant-wide and does not require a specific subscription key.
v2TenantRoutes.get('/billing/options', requireRateLimitForTenantJwt, getTenantBillingOptions)
v2TenantRoutes.get('/billing', requireRateLimitForTenantJwt, getTenantBilling)

// Tenant dashboard counts
v2TenantRoutes.get('/overview', requireRateLimitForTenantJwt, getTenantOverview)

// Tenant usage history is tenant-wide (JWT scoped), with vendor filters limited to subscribed vendors.
v2TenantRoutes.get('/usage', requireRateLimitForTenantJwt, listTenantUsageHistory)

// Subscriptions are tenant-wide (JWT scoped)
v2TenantRoutes.get('/subscriptions', requireRateLimitForTenantJwt, listTenantSubscriptions)

// Agents/consumers are tenant-wide (JWT scoped)
v2TenantRoutes.get('/agents', requireRateLimitForTenantJwt, listTenantAgents)
v2TenantRoutes.post('/agents', requireRateLimitForTenantJwt, createTenantAgent)
v2TenantRoutes.post('/consumers', requireRateLimitForTenantJwt, createTenantConsumer)

// Soft-delete (status = DISABLED)
v2TenantRoutes.delete('/agents/:agentId', requireRateLimitForTenantJwt, disableTenantAgent)
v2TenantRoutes.delete('/consumers/:consumerId', requireRateLimitForTenantJwt, disableTenantConsumer)

// Legacy: still allow fetching a concrete subscription by API key
v2TenantRoutes.get('/subscription', requireTenantSubscription, requireRateLimitForTenantSubscription, getTenantSubscription)
