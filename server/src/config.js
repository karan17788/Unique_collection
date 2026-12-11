import dotenv from 'dotenv'
dotenv.config()

const required = ['MONGODB_URI', 'JWT_SECRET']
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`)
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

export const config = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  publicSiteUrl: process.env.PUBLIC_SITE_URL || '',
  returnWindowDays,
  loyaltyPointsPerRupee,
  referralRewardPoints,
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    from: process.env.SMTP_FROM || '',
  },
}
