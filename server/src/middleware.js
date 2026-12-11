import jwt from 'jsonwebtoken'
import { config } from './config.js'
import { User } from './models.js'

async function authenticateUser(req, res, next, required) {
  const cookieToken = req.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith('uc_auth='))?.slice('uc_auth='.length)
  const bearerToken = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : null
  const token = cookieToken ? decodeURIComponent(cookieToken) : bearerToken
  if (!token) {
    if (required) return res.status(401).json({ message: 'Please sign in to continue.' })
    return next()
  }
  let payload
  try {
    payload = jwt.verify(token, config.jwtSecret)
  } catch {
    return res.status(401).json({ message: 'Your session has expired. Please sign in again.' })
  }
  const user = await User.findById(payload.sub).select('_id name email mobile profileImage addresses wishlist role referralCode')
  if (!user) return res.status(401).json({ message: 'Your session is no longer valid. Please sign in again.' })
  req.user = user
  next()
}

export async function authenticate(req, res, next) {
  return authenticateUser(req, res, next, true)
}

export async function optionalAuthenticate(req, res, next) {
  return authenticateUser(req, res, next, false)
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ message: 'Administrator access is required.' })
  next()
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error)
  if (error?.name === 'ValidationError') {
    return res.status(400).json({ message: Object.values(error.errors).map((item) => item.message).join(', ') })
  }
  if (error?.code === 11000) return res.status(409).json({ message: 'A record with that value already exists.' })
  if (error?.name === 'CastError') return res.status(400).json({ message: 'The requested record is invalid.' })
  console.error(error)
  return res.status(error.status || 500).json({ message: error.status ? error.message : 'Something went wrong on our end.' })
}
