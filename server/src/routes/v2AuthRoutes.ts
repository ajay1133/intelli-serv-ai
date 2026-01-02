import { Router } from 'express'
import {
  adminLogin,
  adminRefresh,
  changePassword,
  confirmPasswordReset,
  logout,
  registerTenant,
  registerVendor,
  requestPasswordReset,
  tenantLogin,
  tenantRefresh,
  unifiedLogin,
  vendorLogin,
  vendorRefresh,
} from '../controllers/v2/v2AuthController.js'
import { requireAnyJwt } from '../middleware/v2/jwtAuth.js'

export const v2AuthRoutes = Router()

// Unified login: returns role + JWT tokens (admin/vendor/tenant).
v2AuthRoutes.post('/login', unifiedLogin)

v2AuthRoutes.post('/admin/login', adminLogin)
v2AuthRoutes.post('/admin/refresh', adminRefresh)

v2AuthRoutes.post('/vendor/login', vendorLogin)
v2AuthRoutes.post('/vendor/refresh', vendorRefresh)

v2AuthRoutes.post('/vendor/register', registerVendor)

v2AuthRoutes.post('/tenant/login', tenantLogin)
v2AuthRoutes.post('/tenant/refresh', tenantRefresh)

v2AuthRoutes.post('/tenant/register', registerTenant)

v2AuthRoutes.post('/logout', logout)

v2AuthRoutes.post('/password-reset/request', requestPasswordReset)
v2AuthRoutes.post('/password-reset/confirm', confirmPasswordReset)

v2AuthRoutes.post('/change-password', requireAnyJwt, changePassword)
