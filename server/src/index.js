import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import dns from 'node:dns'
import mongoose from 'mongoose'
import { config } from './config.js'
import router from './routes.js'
import { errorHandler } from './middleware.js'
import { seedProducts } from './seed.js'

const app = express()
let server

app.disable('x-powered-by')
if (config.trustProxy) app.set('trust proxy', config.trustProxy)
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
if (config.nodeEnv === 'production') {
  app.use((req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next()
    if (!clientOrigins.has(req.get('Origin'))) {
      return res.status(403).json({ message: 'This request origin is not allowed.' })
    }
    next()
  })
}
app.use(express.json({ limit: '100kb' }))
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false }))
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }))
app.use('/api', router)
app.use((req, res) => res.status(404).json({ message: 'That API route does not exist.' }))
app.use(errorHandler)

const mongoOptions = {
  serverSelectionTimeoutMS: 10000,
  socketTimeoutMS: 45000,
}

function formatMongoConnectionError(error) {
  const message = typeof error?.message === 'string' ? error.message : ''
  const lowerMessage = message.toLowerCase()
  if (error?.name === 'MongoParseError' || lowerMessage.includes('connection string')) {
    return 'Invalid MONGODB_URI connection string.'
  }
  if (error?.code === 'EBADNAME') {
    return 'MongoDB DNS lookup failed (EBADNAME). Check that MONGODB_URI contains the exact Atlas SRV hostname.'
  }
  if (lowerMessage.includes('authentication failed') || lowerMessage.includes('bad auth') || error?.code === 18) {
    return 'MongoDB authentication failed. Check the Atlas database username and password.'
  }
  if (lowerMessage.includes('not allowed') || lowerMessage.includes('ip address') || lowerMessage.includes('access list')) {
    return 'MongoDB access denied. Add this deployment IP address to the Atlas Network Access list.'
  }
  if (lowerMessage.includes('enotfound') || lowerMessage.includes('querysrv') || lowerMessage.includes('dns')) {
    return 'MongoDB Atlas DNS/network lookup failed. Check the cluster hostname and network connection.'
  }
  if (lowerMessage.includes('econnrefused') || lowerMessage.includes('server selection timeout') || lowerMessage.includes('could not connect') || lowerMessage.includes('timed out')) {
    return 'MongoDB server is unavailable. Check Atlas cluster status and network access.'
  }
  return 'Could not connect to MongoDB. Check MONGODB_URI and Atlas network settings.'
}

let hasConnected = false

mongoose.connection.on('connected', () => {
  hasConnected = true
  console.log('Mongoose connected to MongoDB.')
})
mongoose.connection.on('disconnected', () => {
  if (!hasConnected) return
  console.error('MongoDB connection disconnected unexpectedly.')
  if (server?.listening) {
    server.close(() => {
      process.exitCode = 1
    })
  } else {
    process.exitCode = 1
  }
})
mongoose.connection.on('reconnected', () => {
  hasConnected = true
  console.log('Mongoose reconnected to MongoDB.')
})
mongoose.connection.on('error', (error) => {
  if (hasConnected) console.error(formatMongoConnectionError(error))
})

async function startServer() {
  if (config.mongoDnsServers.length && config.mongoUri.startsWith('mongodb+srv://')) {
    try {
      // The driver uses Node's process-wide resolver for SRV discovery; apply this only when explicitly configured.
      dns.setServers(config.mongoDnsServers)
    } catch {
      console.error('Could not configure MongoDB DNS resolvers. Check MONGODB_DNS_SERVERS.')
      process.exitCode = 1
      return
    }
  }

  try {
    await mongoose.connect(config.mongoUri, mongoOptions)
    console.log('Connected to MongoDB.')
    if (config.seedProducts) await seedProducts()
    server = app.listen(config.port, () => console.log(`UNIQUE COLLECTION API listening on port ${config.port}.`))
  } catch (error) {
    console.error(formatMongoConnectionError(error))
    process.exitCode = 1
  }
}

await startServer()
