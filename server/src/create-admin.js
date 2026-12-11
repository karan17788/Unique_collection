import mongoose from 'mongoose'
import { config } from './config.js'
import { User } from './models.js'

const name = process.env.ADMIN_NAME?.trim()
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
const password = process.env.ADMIN_PASSWORD

if (!name || !email || !password || password.length < 12) {
  throw new Error('Set ADMIN_NAME, ADMIN_EMAIL, and an ADMIN_PASSWORD with at least 12 characters before creating an administrator.')
}

try {
  await mongoose.connect(config.mongoUri)
  let user = await User.findOne({ email }).select('+password')
  if (!user) user = new User({ name, email, password, role: 'admin' })
  else {
    user.name = name
    user.password = password
    user.role = 'admin'
  }
  await user.save()
  console.log(`Administrator account ready for ${email}.`)
} finally {
  await mongoose.disconnect()
}
