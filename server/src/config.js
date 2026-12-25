import dotenv from 'dotenv'
import { isIP } from 'node:net'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const serverDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
dotenv.config({ path: path.resolve(serverDirectory, '.env') })

const required = ['MONGODB_URI', 'JWT_SECRET']
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`)
}

const nodeEnv = process.env.NODE_ENV || 'development'
if (!/^mongodb(?:\+srv)?:\/\//.test(process.env.MONGODB_URI)) throw new Error('MONGODB_URI must use mongodb:// or mongodb+srv://.')
const mongoDnsServersValue = process.env.MONGODB_DNS_SERVERS || ''
const mongoDnsServers = mongoDnsServersValue ? mongoDnsServersValue.split(',').map((server) => server.trim()) : []
if (mongoDnsServers.some((server) => !server || !isIP(server))) {
  throw new Error('MONGODB_DNS_SERVERS must be a comma-separated list of DNS server IP addresses.')
}
if (nodeEnv === 'production' && (process.env.JWT_SECRET.length < 32 || /replace|change.?me|example/i.test(process.env.JWT_SECRET))) {
  throw new Error('Production JWT_SECRET must be a strong, unique value with at least 32 characters.')
}
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'
for (const origin of clientOrigin.split(',').map((value) => value.trim())) {
  let parsedOrigin
  try { parsedOrigin = new URL(origin) } catch { throw new Error('CLIENT_ORIGIN must contain valid frontend origins.') }
  if (parsedOrigin.origin !== origin || (nodeEnv === 'production' && parsedOrigin.protocol !== 'https:')) {
    throw new Error('CLIENT_ORIGIN must contain exact origins and use HTTPS in production.')
  }
}
const publicSiteUrl = process.env.PUBLIC_SITE_URL || ''
if (publicSiteUrl) {
  let parsedSiteUrl
  try { parsedSiteUrl = new URL(publicSiteUrl) } catch { throw new Error('PUBLIC_SITE_URL must be a valid storefront origin.') }
  if (parsedSiteUrl.origin !== publicSiteUrl || (nodeEnv === 'production' && parsedSiteUrl.protocol !== 'https:')) {
    throw new Error('PUBLIC_SITE_URL must be an exact origin and use HTTPS in production.')
  }
}

function nonNegativeAmount(name, fallback) {
  const value = Number(process.env[name] ?? fallback)
  if (!Number.isFinite(value) || value < 0 || value > 10000000) throw new Error(`${name} must be a non-negative amount no greater than 10000000.`)
  return Math.round(value * 100) / 100
}

const returnWindowDays = Number(process.env.RETURN_WINDOW_DAYS || 7)
if (!Number.isInteger(returnWindowDays) || returnWindowDays < 1 || returnWindowDays > 365) {
  throw new Error('RETURN_WINDOW_DAYS must be a whole number between 1 and 365.')
}
const loyaltyPointsPerRupee = Number(process.env.LOYALTY_POINTS_PER_RUPEE || 0)
const referralRewardPoints = Number(process.env.REFERRAL_REWARD_POINTS || 0)
if (!Number.isInteger(loyaltyPointsPerRupee) || loyaltyPointsPerRupee < 0 || !Number.isInteger(referralRewardPoints) || referralRewardPoints < 0) {
  throw new Error('Loyalty and referral point settings must be non-negative whole numbers.')
}

const port = Number(process.env.PORT || 5000)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port.')
const razorpayConfigured = Boolean(process.env.RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_SECRET)
if (razorpayConfigured && (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET)) {
  throw new Error('Set both RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or leave both unset.')
}
const cloudinaryConfigured = Boolean(process.env.CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_API_KEY || process.env.CLOUDINARY_API_SECRET)
if (cloudinaryConfigured && !['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].every((key) => process.env[key])) {
  throw new Error('Set all Cloudinary credentials, or leave all three unset.')
}
const smtpConfigured = Boolean(process.env.SMTP_HOST || process.env.SMTP_USER || process.env.SMTP_PASSWORD || process.env.SMTP_FROM)
if (smtpConfigured && !['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM'].every((key) => process.env[key])) {
  throw new Error('Set SMTP_HOST, SMTP_USER, SMTP_PASSWORD, and SMTP_FROM together.')
}
const smtpPort = Number(process.env.SMTP_PORT || 587)
if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) throw new Error('SMTP_PORT must be a valid TCP port.')
let trustProxy = false
if (process.env.TRUST_PROXY) {
  trustProxy = Number(process.env.TRUST_PROXY)
  if (!Number.isInteger(trustProxy) || trustProxy < 1 || trustProxy > 5) throw new Error('TRUST_PROXY must be a whole number between 1 and 5.')
}

export const config = {
  port,
  nodeEnv,
  mongoUri: process.env.MONGODB_URI,
  mongoDnsServers,
  seedProducts: process.env.SEED_PRODUCTS
    ? process.env.SEED_PRODUCTS.toLowerCase() === 'true'
    : !process.env.MONGODB_URI.startsWith('mongodb+srv://'),
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin,
  publicSiteUrl,
  returnWindowDays,
  loyaltyPointsPerRupee,
  referralRewardPoints,
  deliveryStandardCharge: nonNegativeAmount('DELIVERY_STANDARD_CHARGE', 0),
  freeDeliveryThreshold: nonNegativeAmount('FREE_DELIVERY_THRESHOLD', 0),
  deliveryPolicyText: process.env.DELIVERY_POLICY_TEXT || '',
  trustProxy,
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: smtpPort,
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    from: process.env.SMTP_FROM || '',
  },
}
