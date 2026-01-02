import { Router } from 'express'
import { enqueueConsumerRequest, getConsumerRequest, listConsumerUsageHistory } from '../controllers/v2ConsumerRequestsController.js'
import { listAccessibleAgentsForConsumer } from '../controllers/v2ConsumerAgentsController.js'
import { requireConsumer } from '../middleware/consumerAuth.js'
import { requireTenantSubscription } from '../middleware/tenantSubscriptionKey.js'
import { requireRateLimitForConsumer, requireRateLimitForTenantSubscription } from '../middleware/v2/rateLimit.js'

export const v2ConsumerRequestsRoutes = Router()

// Consumer-facing async API
v2ConsumerRequestsRoutes.post(
	'/requests',
	requireConsumer,
	requireRateLimitForConsumer,
	requireTenantSubscription,
	requireRateLimitForTenantSubscription,
	enqueueConsumerRequest,
)

// List agents this consumer can access for the tenant+vendor context.
v2ConsumerRequestsRoutes.get(
	'/agents',
	requireConsumer,
	requireRateLimitForConsumer,
	requireTenantSubscription,
	requireRateLimitForTenantSubscription,
	listAccessibleAgentsForConsumer,
)

// Poll current request status/result
v2ConsumerRequestsRoutes.get('/requests/:requestId', requireConsumer, requireRateLimitForConsumer, getConsumerRequest)

// Paginated usage history for the authenticated consumer
v2ConsumerRequestsRoutes.get('/usage', requireConsumer, requireRateLimitForConsumer, listConsumerUsageHistory)
