import { Router } from 'express'
import { vendorAChat, vendorBChat } from '../controllers/mockVendorsController.js'

export const mockVendorsRoutes = Router()

mockVendorsRoutes.post('/vendorA/chat', vendorAChat)
mockVendorsRoutes.post('/vendorB/chat', vendorBChat)
