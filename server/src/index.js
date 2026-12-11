import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import mongoose from 'mongoose'
import { config } from './config.js'
import router from './routes.js'
import { errorHandler } from './middleware.js'
import { seedProducts } from './seed.js'

const app = express()
app.disable('x-powered-by')
app.use(helmet())
const clientOrigins = new Set(config.clientOrigin.split(',').map((origin) => origin.trim()))
if (config.nodeEnv !== 'production') {
  for (const origin of [...clientOrigins]) {
    const url = new URL(origin)
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
      url.hostname = url.hostname === 'localhost' ? '127.0.0.1' : 'localhost'
      clientOrigins.add(url.origin)
    }
  }
}
app.use(cors({ origin: [...clientOrigins], credentials: true }))
app.use(express.json({ limit: '100kb' }))
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false }))
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }))
app.use('/api', router)
app.use((req, res) => res.status(404).json({ message: 'That API route does not exist.' }))
app.use(errorHandler)

mongoose.connect(config.mongoUri)
  .then(async () => {
    console.log('Connected to MongoDB.')
    await seedProducts()
    app.listen(config.port, () => console.log(`UNIQUE COLLECTION API listening on port ${config.port}.`))
  })
  .catch((error) => {
    console.error('Could not connect to MongoDB:', error.message)
    process.exitCode = 1
  })
