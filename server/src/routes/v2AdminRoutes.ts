import { Router } from 'express'
import {
  getAdminOverview,
  createTenantAccount,
  createVendorAccount,
  createVendorPlan,
  createTenantConsumerForAdmin,
  createTenantAgentForAdmin,
  createVendorTenantSubscription,
  disableTenantAccount,
  disableVendorAccount,
  disableConsumerAccount,
  disableTenantAgent,
  listAdminUsageHistory,
  listMockEmails,
  listDefaultRateLimits,
  createDefaultRateLimit,
  updateDefaultRateLimit,
  deleteDefaultRateLimit,
  listAdminConsumers,
  listAdminSubscriptions,
  listAdminTenants,
  listAdminTenantAgents,
  listAdminVendors,
  listAdminVendorPlans,
} from '../controllers/v2/v2AdminController.js'
import { requireAdminJwt } from '../middleware/v2/jwtAuth.js'

export const v2AdminRoutes = Router()

v2AdminRoutes.use(requireAdminJwt)

v2AdminRoutes.get('/overview', getAdminOverview)
v2AdminRoutes.get('/tenants', listAdminTenants)
v2AdminRoutes.get('/vendors', listAdminVendors)
v2AdminRoutes.get('/consumers', listAdminConsumers)
v2AdminRoutes.get('/agents', listAdminTenantAgents)
v2AdminRoutes.get('/subscriptions', listAdminSubscriptions)

v2AdminRoutes.get('/vendor-plans', listAdminVendorPlans)

v2AdminRoutes.get('/usage', listAdminUsageHistory)

v2AdminRoutes.get('/rate-limits/defaults', listDefaultRateLimits)
v2AdminRoutes.post('/rate-limits/defaults', createDefaultRateLimit)
v2AdminRoutes.put('/rate-limits/defaults/:userType', updateDefaultRateLimit)
v2AdminRoutes.delete('/rate-limits/defaults/:userType', deleteDefaultRateLimit)

v2AdminRoutes.post('/vendors', createVendorAccount)
v2AdminRoutes.delete('/vendors/:vendorId', disableVendorAccount)
v2AdminRoutes.post('/tenants', createTenantAccount)
v2AdminRoutes.delete('/tenants/:tenantId', disableTenantAccount)

v2AdminRoutes.post('/consumers', createTenantConsumerForAdmin)
v2AdminRoutes.delete('/consumers/:consumerId', disableConsumerAccount)

v2AdminRoutes.post('/agents', createTenantAgentForAdmin)
v2AdminRoutes.delete('/agents/:agentId', disableTenantAgent)

v2AdminRoutes.post('/vendor-plans', createVendorPlan)
v2AdminRoutes.post('/subscriptions', createVendorTenantSubscription)
v2AdminRoutes.get('/mock-emails', listMockEmails)
