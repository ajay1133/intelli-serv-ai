import { Router } from 'express'
import {
	createVendorPlan,
	createVendorTenantSubscription,
	getVendorMe,
	listVendorPlans,
	listVendorSubscriptions,
	listVendorTenants,
	listVendorUsageHistory,
	updateVendorMe,
	updateVendorPlan,
} from '../controllers/v2/v2VendorController.js'
import { requireVendorJwt } from '../middleware/v2/jwtAuth.js'
import { requireRateLimitForVendor } from '../middleware/v2/rateLimit.js'

export const v2VendorRoutes = Router()

v2VendorRoutes.use(requireVendorJwt)
v2VendorRoutes.use(requireRateLimitForVendor)

v2VendorRoutes.get('/me', getVendorMe)
v2VendorRoutes.patch('/me', updateVendorMe)

v2VendorRoutes.get('/plans', listVendorPlans)
v2VendorRoutes.post('/plans', createVendorPlan)
v2VendorRoutes.patch('/plans/:planId', updateVendorPlan)

v2VendorRoutes.get('/tenants', listVendorTenants)

v2VendorRoutes.get('/subscriptions', listVendorSubscriptions)
v2VendorRoutes.post('/subscriptions', createVendorTenantSubscription)

v2VendorRoutes.get('/usage', listVendorUsageHistory)
