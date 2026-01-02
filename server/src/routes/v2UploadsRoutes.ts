import { Router } from 'express'
import { createPresignedUploadUrlV2 } from '../controllers/uploadsController.js'
import { requireTenantSubscription } from '../middleware/tenantSubscriptionKey.js'
import { requireRateLimitForTenantSubscription } from '../middleware/v2/rateLimit.js'

export const v2UploadsRoutes = Router()

v2UploadsRoutes.use(requireTenantSubscription)
v2UploadsRoutes.use(requireRateLimitForTenantSubscription)

// Creates a presigned S3 PUT URL. Client uploads bytes directly to S3.
v2UploadsRoutes.post('/presign', createPresignedUploadUrlV2)
