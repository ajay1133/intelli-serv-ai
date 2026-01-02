import { Router } from 'express'
import { requireTenant } from '../middleware/tenantAuth.js'
import { createPresignedUploadUrl } from '../controllers/uploadsController.js'

export const uploadsRoutes = Router()

uploadsRoutes.use(requireTenant)

// Creates a presigned S3 PUT URL. Client uploads bytes directly to S3.
uploadsRoutes.post('/presign', createPresignedUploadUrl)
