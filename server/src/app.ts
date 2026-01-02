import express from 'express'
import cors from 'cors'
import { routes } from './routes/index.js'
import { errorMiddleware } from './middleware/errorMiddleware.js'

export const app = express()

app.use(cors())
app.use(express.json({ limit: '1mb' }))

app.use(routes)

app.use(errorMiddleware)
