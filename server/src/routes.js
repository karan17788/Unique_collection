import { Router } from 'express'
import crypto from 'node:crypto'
import jwt from 'jsonwebtoken'
import Razorpay from 'razorpay'
import { v2 as cloudinary } from 'cloudinary'
import nodemailer from 'nodemailer'
import mongoose from 'mongoose'
import PDFDocument from 'pdfkit'
import QRCode from 'qrcode'
import { z } from 'zod'
import { config } from './config.js'
import { Banner, Coupon, DeliveryPolicy, LoyaltyTransaction, NewsletterSubscriber, Notification, Offer, Order, Product, ProductReview, QrCampaign, QrScan, ReturnRequest, SizeGuide, StockMovement, User } from './models.js'
import { authenticate, optionalAuthenticate, requireAdmin } from './middleware.js'

const router = Router()
const authLimitSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  mobile: z.string().trim().regex(/^[0-9+ ()-]{10,16}$/).optional(),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128).optional(),
  confirmPassword: z.string().min(8).max(128).optional(),
  rememberMe: z.boolean().optional(),
  referralCode: z.string().trim().max(24).optional(),
})
const orderSchema = z.object({
  customer: z.object({
    name: z.string().trim().min(2).max(100),
    mobile: z.string().trim().regex(/^[0-9+ ()-]{10,16}$/),
    whatsapp: z.string().trim().regex(/^[0-9+ ()-]{10,16}$/),
    address: z.string().trim().min(8).max(500),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    pincode: z.string().regex(/^[0-9]{6}$/),
    notes: z.string().max(1000).optional().default(''),
  }),
  items: z.array(z.object({
    product: z.string().refine(mongoose.isObjectIdOrHexString, 'A cart item has an invalid product reference. Remove it and add the product again.'),
    quantity: z.number().int().min(1).max(20),
    size: z.string().trim().min(1).max(20),
    color: z.string().trim().min(1).max(40),
  })).min(1).max(50),
  paymentMethod: z.enum(['cod', 'upi', 'razorpay']),
  couponCode: z.string().trim().max(40).optional().default(''),
  idempotencyKey: z.string().trim().min(16).max(100).optional(),
})
const whatsappOrderSchema = orderSchema.omit({ paymentMethod: true })
const rejectionSchema = z.object({ reason: z.string().trim().min(3).max(500) })
const refundOrderSchema = z.object({ reason: z.string().trim().min(3).max(500) })
const refundReconciliationSchema = z.object({ refundId: z.string().trim().min(5).max(100) })
const couponSchema = z.object({
  code: z.string().trim().min(3).max(40).regex(/^[A-Za-z0-9_-]+$/, 'Coupon codes can only contain letters, numbers, underscores, and hyphens.'),
  discountType: z.enum(['percentage', 'fixed']),
  discountValue: z.number().positive(),
  minimumOrder: z.number().nonnegative().optional().default(0),
  validUntil: z.string().datetime().nullable().optional(),
  usageLimit: z.number().int().nonnegative().optional().default(0),
  categories: z.array(z.string().trim().min(1).max(60)).optional().default([]),
  products: z.array(z.string().refine(mongoose.isValidObjectId)).optional().default([]),
  active: z.boolean().optional().default(true),
})
const bannerSchema = z.object({
  title: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().max(240).optional().default(''),
  image: z.string().url().max(2048),
  buttonText: z.string().trim().max(40).optional().default(''),
  targetPath: z.string().trim().min(1).max(300),
  sortOrder: z.number().int().nonnegative().optional().default(0),
  active: z.boolean().optional().default(true),
})
const deliveryPolicySchema = z.object({
  standardCharge: z.number().nonnegative().max(10000000),
  freeDeliveryThreshold: z.number().nonnegative().max(10000000),
  policyText: z.string().trim().max(500).optional().default(''),
})
const returnSchema = z.object({
  orderItemIndex: z.number().int().nonnegative(),
  requestType: z.enum(['return', 'exchange']),
  quantity: z.number().int().positive().max(20),
  reason: z.string().trim().min(3).max(120),
  description: z.string().trim().max(1000).optional().default(''),
  imageUrls: z.array(z.string().url()).max(4).optional().default([]),
  exchangeProduct: z.string().refine(mongoose.isValidObjectId).optional(),
  exchangeSize: z.string().trim().max(20).optional().default(''),
})

function createToken(user, rememberMe = false) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, config.jwtSecret, { expiresIn: rememberMe ? '30d' : config.jwtExpiresIn })
}

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    mobile: user.mobile || '',
    profileImage: user.profileImage || '',
    addresses: user.addresses || [],
    wishlist: (user.wishlist || []).map((id) => id.toString()),
    referralCode: user.referralCode || '',
    role: user.role,
  }
}

function createReferralCode() {
  return `UC${crypto.randomBytes(5).toString('hex').toUpperCase()}`
}

async function ensureReferralCode(user) {
  if (user.referralCode) return user.referralCode
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const updated = await User.findOneAndUpdate(
        { _id: user._id, $or: [{ referralCode: { $exists: false } }, { referralCode: null }, { referralCode: '' }] },
        { $set: { referralCode: createReferralCode() } },
        { returnDocument: 'after' },
      )
      if (updated?.referralCode) return updated.referralCode
      const current = await User.findById(user._id).select('referralCode')
      if (current?.referralCode) return current.referralCode
    } catch (error) {
      if (error.code !== 11000) throw error
    }
  }
  throw orderError(503, 'A referral code could not be generated. Please try again later.')
}

function setAuthCookie(res, token, rememberMe = false) {
  const secure = config.nodeEnv === 'production'
  const sameSite = secure ? 'none' : 'lax'
  const maxAge = rememberMe ? 30 * 24 * 60 * 60 * 1000 : undefined
  res.cookie('uc_auth', token, {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
    ...(maxAge ? { maxAge } : {}),
  })
}

async function changeProductStock(item, delta, requireAvailable = false) {
  const product = await Product.findById(item.product).select('stock stockByVariant active')
  if (!product || (delta < 0 && !product.active)) return false
  const hasVariants = product.stockByVariant?.length > 0
  let filter = { _id: item.product }
  if (delta < 0) filter.active = true
  if (hasVariants) {
    filter.stockByVariant = { $elemMatch: { size: item.size, color: item.color, stock: { $gte: -delta } } }
    if (delta >= 0) filter.stockByVariant = { $elemMatch: { size: item.size, color: item.color } }
    if (requireAvailable) filter.stock = { $gte: -delta }
    const result = await Product.updateOne(filter, { $inc: { 'stockByVariant.$.stock': delta, stock: delta } })
    return result.modifiedCount === 1
  }
  if (requireAvailable || delta < 0) filter.stock = { $gte: -delta }
  const result = await Product.updateOne(filter, { $inc: { stock: delta } })
  return result.modifiedCount === 1
}

async function reserveStock(items, orderId = null, changedBy = null) {
  const reserved = []
  try {
    for (const item of items) {
      const updated = await changeProductStock(item, -item.quantity, true)
      if (!updated) {
        await releaseStock(reserved, orderId, changedBy, 'Reservation rollback')
        return false
      }
      reserved.push(item)
    }
    if (reserved.length) await StockMovement.insertMany(reserved.map((item) => ({
      product: item.product, size: item.size, color: item.color, delta: -item.quantity,
      reason: 'Order stock reserved', order: orderId, changedBy,
    })))
  } catch (error) {
    await releaseStock(reserved, orderId, changedBy, 'Reservation rollback')
    throw error
  }
  return true
}

async function releaseStock(items, orderId = null, changedBy = null, reason = 'Order stock released') {
  for (const item of items) {
    const updated = await changeProductStock(item, item.quantity)
    if (!updated) throw orderError(409, `Could not restore stock for ${item.name || 'an order item'}.`)
  }
  if (items.length) await StockMovement.insertMany(items.map((item) => ({
    product: item.product, size: item.size, color: item.color, delta: item.quantity,
    reason, order: orderId, changedBy,
  })))
}

function orderError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

async function buildOrderItems(items) {
  const productIds = [...new Set(items.map((item) => item.product))]
  const products = await Product.find({ _id: { $in: productIds }, active: true })
  const byId = new Map(products.map((product) => [product._id.toString(), product]))
  const orderItems = []
  const requestedByProduct = new Map()
  for (const item of items) {
    const product = byId.get(item.product)
    if (!product) throw orderError(400, 'One of the selected products is no longer available.')
    if (!product.sizes.includes(item.size)) throw orderError(400, `${product.name} is not available in size ${item.size}.`)
    if (!product.colors.includes(item.color)) throw orderError(400, `${product.name} is not available in ${item.color}.`)
    const variant = product.stockByVariant?.find((entry) => entry.size === item.size && entry.color === item.color)
    const available = product.stockByVariant?.length ? (variant?.stock || 0) : product.stock
    if (available < item.quantity) throw orderError(409, `Only ${available} ${product.name} available in size ${item.size} and ${item.color}.`)
    orderItems.push({ product: product._id, name: product.name, image: product.images[0] || '', price: product.price, costPrice: product.costPrice || 0, category: product.category, quantity: item.quantity, size: item.size, color: item.color })
    const stockKey = `${item.product}:${item.size}:${item.color}`
    requestedByProduct.set(stockKey, (requestedByProduct.get(stockKey) || 0) + item.quantity)
  }
  for (const [stockKey, quantity] of requestedByProduct) {
    const [productId, size, color] = stockKey.split(':')
    const product = byId.get(productId)
    const variant = product.stockByVariant?.find((entry) => entry.size === size && entry.color === color)
    const available = product.stockByVariant?.length ? (variant?.stock || 0) : product.stock
    if (available < quantity) throw orderError(409, `There are not enough units of ${product.name} available in size ${size} and ${color}.`)
  }
  return orderItems
}

async function calculateCoupon(code, orderItems, userId) {
  if (!code) return { coupon: null, discount: 0 }
  const coupon = await Coupon.findOne({ code: code.toUpperCase(), active: true })
  if (!coupon) throw orderError(400, 'This coupon code is invalid or inactive.')
  if (coupon.validUntil && coupon.validUntil <= new Date()) throw orderError(400, 'This coupon has expired.')
  if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) throw orderError(409, 'This coupon has reached its usage limit.')
  if (userId && coupon.usedBy.some((id) => id.toString() === userId.toString())) throw orderError(409, 'You have already used this coupon.')
  const eligible = orderItems.filter((item) => (
    (!coupon.products.length && !coupon.categories.length)
    || coupon.products.some((productId) => productId.toString() === item.product.toString())
    || coupon.categories.includes(item.category)
  ))
  const eligibleTotal = eligible.reduce((sum, item) => sum + item.price * item.quantity, 0)
  if (!eligible.length || eligibleTotal < coupon.minimumOrder) throw orderError(400, 'Your order does not meet the requirements for this coupon.')
  const rawDiscount = coupon.discountType === 'percentage' ? eligibleTotal * coupon.discountValue / 100 : coupon.discountValue
  return { coupon, discount: Math.min(eligibleTotal, Math.round(rawDiscount * 100) / 100) }
}

async function getDeliveryPolicy() {
  const saved = await DeliveryPolicy.findOne({ key: 'default' }).lean()
  return {
    standardCharge: saved?.standardCharge ?? config.deliveryStandardCharge,
    freeDeliveryThreshold: saved?.freeDeliveryThreshold ?? config.freeDeliveryThreshold,
    policyText: saved?.policyText ?? config.deliveryPolicyText,
  }
}

function calculateDeliveryCharge(subtotal, policy) {
  return policy.freeDeliveryThreshold > 0 && subtotal >= policy.freeDeliveryThreshold
    ? 0
    : policy.standardCharge
}

async function claimCoupon(coupon, userId) {
  if (!coupon) return true
  const filter = { _id: coupon._id, active: true }
  if (coupon.usageLimit > 0) filter.usedCount = { $lt: coupon.usageLimit }
  if (userId) filter.usedBy = { $ne: userId }
  const update = { $inc: { usedCount: 1 } }
  if (userId) update.$addToSet = { usedBy: userId }
  const claimed = await Coupon.updateOne(filter, update)
  return claimed.modifiedCount === 1
}

async function releaseCoupon(coupon, userId) {
  if (!coupon) return
  const update = { $inc: { usedCount: -1 } }
  if (userId) update.$pull = { usedBy: userId }
  await Coupon.updateOne({ _id: coupon._id, usedCount: { $gt: 0 } }, update)
}

async function releaseOrderCoupon(order) {
  if (!order.couponCode) return
  const coupon = await Coupon.findOne({ code: order.couponCode })
  if (coupon) await releaseCoupon(coupon, order.user)
}

async function notifyUser(userId, type, title, message, link = '') {
  if (!userId) return
  try {
    await Notification.create({ user: userId, type, title, message, link })
  } catch (error) {
    console.error('Could not save customer notification:', error)
  }
}

async function addLoyaltyTransaction(userId, orderId, points, reason, idempotencyKey) {
  if (!points) return false
  try {
    const result = await LoyaltyTransaction.updateOne(
      { idempotencyKey },
      { $setOnInsert: { user: userId, order: orderId, points, reason, idempotencyKey } },
      { upsert: true },
    )
    return result.upsertedCount === 1
  } catch (error) {
    if (error.code === 11000) return false
    throw error
  }
}

async function awardLoyaltyForDeliveredOrder(order) {
  if (!order.user) return { earnedPoints: 0, referralPoints: 0 }
  const customer = await User.findById(order.user).select('_id name mobile referredBy')
  if (!customer) return { earnedPoints: 0, referralPoints: 0 }
  const earnedPoints = Math.floor(Math.max(0, order.total || 0) * config.loyaltyPointsPerRupee)
  let newCustomerPoints = 0
  if (earnedPoints && await addLoyaltyTransaction(customer._id, order._id, earnedPoints, 'Delivered order rewards', `order:${order._id}:earned:${customer._id}`)) {
    newCustomerPoints += earnedPoints
    await notifyUser(customer._id, 'loyalty_earned', 'Loyalty points earned', `${earnedPoints} points were added for delivered order ${order.orderNumber}.`, '/account')
  }
  let referralPoints = 0
  if (config.referralRewardPoints && customer.referredBy) {
    const firstDeliveredOrder = await Order.findOne({ user: customer._id, status: 'delivered' }).sort({ deliveredAt: 1, createdAt: 1 }).select('_id').lean()
    if (firstDeliveredOrder?._id.toString() === order._id.toString()) {
      const referrer = await User.findOne({ _id: customer.referredBy, role: 'customer' }).select('_id mobile')
      const normalizePhone = (value) => String(value || '').replace(/\D/g, '')
      if (referrer && normalizePhone(referrer.mobile) !== normalizePhone(customer.mobile)) {
        const rewardForReferrer = await addLoyaltyTransaction(referrer._id, order._id, config.referralRewardPoints, 'Referral reward', `referral:${customer._id}:referrer:${referrer._id}`)
        const rewardForCustomer = await addLoyaltyTransaction(customer._id, order._id, config.referralRewardPoints, 'Welcome referral reward', `referral:${customer._id}:customer`)
        if (rewardForReferrer) {
          referralPoints += config.referralRewardPoints
          await notifyUser(referrer._id, 'referral_reward', 'Referral reward earned', `You earned ${config.referralRewardPoints} points for a referred customer’s first delivered order.`, '/account')
        }
        if (rewardForCustomer) {
          referralPoints += config.referralRewardPoints
          await notifyUser(customer._id, 'referral_reward', 'Welcome reward earned', `You earned ${config.referralRewardPoints} referral points.`, '/account')
        }
      }
    }
  }
  return { earnedPoints: newCustomerPoints, referralPoints }
}

function sendInvoice(order, res) {
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${order.orderNumber}.pdf"`)
  const document = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `Invoice ${order.orderNumber}`, Author: 'UNIQUE COLLECTION' } })
  document.pipe(res)
  document.fontSize(22).fillColor('#24352D').text('UNIQUE COLLECTION')
  document.fontSize(10).fillColor('#555555').text('Your Style, Your Collection')
  document.moveDown()
  document.fontSize(16).fillColor('#242824').text('INVOICE')
  document.fontSize(10).text(`Invoice / Order: ${order.orderNumber}`)
  document.text(`Date: ${new Date(order.createdAt).toLocaleDateString('en-IN')}`)
  document.moveDown()
  document.text(`Bill to: ${order.customer.name}`)
  document.text(`${order.customer.mobile} · ${order.customer.address}`)
  document.text(`${order.customer.city}, ${order.customer.state} ${order.customer.pincode}`)
  document.moveDown()
  for (const item of order.items) {
    document.text(`${item.name} | ${item.size} / ${item.color} | Qty ${item.quantity} | ₹${item.price.toFixed(2)} each | ₹${(item.price * item.quantity).toFixed(2)}`)
  }
  document.moveDown()
  document.text(`Subtotal: ₹${order.subtotal.toFixed(2)}`)
  if (order.discount) document.text(`Discount (${order.couponCode}): -₹${order.discount.toFixed(2)}`)
  document.text(`Delivery: ₹${(order.deliveryCharges || 0).toFixed(2)}`)
  document.fontSize(13).text(`Total: ₹${order.total.toFixed(2)}`)
  document.fontSize(10).text(`Payment: ${order.paymentMethod.toUpperCase()} · ${order.paymentStatus.toUpperCase()}`)
  document.text('Tax details are not included; configure applicable tax handling for your business.')
  document.end()
}

function createOrderNumber() {
  return `UC${Date.now().toString().slice(-8)}${crypto.randomBytes(6).toString('hex').toUpperCase()}`
}

function orderResponse(order) {
  return {
    id: order._id,
    _id: order._id,
    orderNumber: order.orderNumber,
    items: order.items,
    subtotal: order.subtotal,
    discount: order.discount,
    deliveryCharges: order.deliveryCharges,
    total: order.total,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    status: order.status,
  }
}

async function applyRazorpayRefund(order, refund, reason, changedBy) {
  const updated = await Order.findOneAndUpdate(
    {
      _id: order._id,
      razorpayRefundStatus: 'pending',
      $or: [{ razorpayRefundId: '' }, { razorpayRefundId: refund.id }],
    },
    refund.status === 'failed'
      ? { $set: { razorpayRefundId: refund.id, razorpayRefundStatus: 'failed' } }
      : {
          $set: {
            razorpayRefundId: refund.id,
            razorpayRefundStatus: refund.status,
            paymentStatus: refund.status === 'processed' ? 'refunded' : 'paid',
            status: 'cancelled',
            inventoryIssue: '',
          },
          $push: { statusHistory: { status: 'cancelled', note: `Razorpay refund ${refund.status}: ${reason}` } },
        },
    { returnDocument: 'after' },
  )
  if (!updated) return null
  if (refund.status === 'failed') return { order: updated, refundStatus: refund.status }
  let inventoryWarning = ''
  if (order.inventoryReserved) {
    try {
      await releaseStock(order.items, order._id, changedBy, 'Razorpay refund cancelled order')
      await Order.updateOne({ _id: order._id }, { $set: { inventoryReserved: false } })
      updated.inventoryReserved = false
    } catch (error) {
      console.error(`Could not restore inventory for refunded order ${order.orderNumber}:`, error)
      inventoryWarning = 'The refund was confirmed, but inventory needs manual reconciliation.'
      await Order.updateOne({ _id: order._id }, { $set: { inventoryIssue: inventoryWarning } })
    }
  }
  if (!['cancelled', 'rejected'].includes(order.status)) await releaseOrderCoupon(order)
  await notifyUser(order.user, 'order_cancelled', 'Order cancelled and refund requested', `Order ${order.orderNumber} was cancelled. Razorpay refund status: ${refund.status}.`, `/orders?order=${order._id}`)
  return { order: updated, refundStatus: refund.status, inventoryWarning }
}

router.get('/health', (req, res) => res.json({ status: 'ok' }))

router.post('/newsletter', async (req, res) => {
  const parsed = z.object({ email: z.string().trim().email().max(254) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Please enter a valid email address.' })
  let subscriber
  try {
    subscriber = await NewsletterSubscriber.findOneAndUpdate(
      { email: parsed.data.email },
      { $set: { active: true }, $setOnInsert: { unsubscribeToken: crypto.randomBytes(24).toString('hex') } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    )
  } catch (error) {
    if (error.code !== 11000) throw error
    subscriber = await NewsletterSubscriber.findOne({ email: parsed.data.email })
  }
  if (!subscriber) return res.status(409).json({ message: 'We could not confirm your subscription. Please try again.' })
  const siteUrl = (config.publicSiteUrl || config.clientOrigin.split(',')[0]).replace(/\/$/, '')
  const unsubscribeUrl = `${siteUrl}/newsletter/unsubscribe?token=${encodeURIComponent(subscriber.unsubscribeToken)}`
  res.status(201).json({ message: 'Thank you for joining our notes from UNIQUE COLLECTION.', unsubscribeUrl })
})

router.post('/newsletter/unsubscribe', async (req, res) => {
  const parsed = z.object({ token: z.string().min(32).max(100) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'A valid unsubscribe link is required.' })
  const subscriber = await NewsletterSubscriber.findOneAndUpdate(
    { unsubscribeToken: parsed.data.token, active: true },
    { $set: { active: false } },
    { returnDocument: 'after' },
  ).select('_id')
  if (!subscriber) return res.status(404).json({ message: 'This unsubscribe link is invalid or has already been used.' })
  res.json({ message: 'You have been unsubscribed from UNIQUE COLLECTION updates.' })
})

router.post('/coupons/validate', authenticate, async (req, res) => {
  const parsed = z.object({
    code: z.string().trim().min(3).max(40),
    items: orderSchema.shape.items,
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Enter a valid coupon code and bag contents.' })
  const items = await buildOrderItems(parsed.data.items)
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const { coupon, discount } = await calculateCoupon(parsed.data.code, items, req.user._id)
  const deliveryPolicy = await getDeliveryPolicy()
  const deliveryCharges = calculateDeliveryCharge(subtotal - discount, deliveryPolicy)
  res.json({ coupon: { code: coupon.code, discountType: coupon.discountType, discountValue: coupon.discountValue }, subtotal, discount, deliveryCharges, deliveryPolicy, total: subtotal - discount + deliveryCharges })
})

router.post('/checkout/quote', authenticate, async (req, res) => {
  const parsed = z.object({ items: orderSchema.shape.items, couponCode: z.string().trim().max(40).optional().default('') }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Enter valid bag contents before checkout.' })
  const items = await buildOrderItems(parsed.data.items)
  const subtotal = Math.round(items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100
  const { discount } = await calculateCoupon(parsed.data.couponCode, items, req.user._id)
  const deliveryPolicy = await getDeliveryPolicy()
  const deliveryCharges = calculateDeliveryCharge(subtotal - discount, deliveryPolicy)
  res.json({ subtotal, discount, deliveryCharges, deliveryPolicy, total: Math.round((subtotal - discount + deliveryCharges) * 100) / 100 })
})

router.get('/products', async (req, res) => {
  const filter = { active: true }
  if (req.query.category) filter.category = new RegExp(`^${String(req.query.category).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
  if (req.query.sale === 'true') filter.$expr = { $gt: ['$originalPrice', '$price'] }
  const searchTerm = String(req.query.q || '').trim().slice(0, 100)
  if (searchTerm) filter.$text = { $search: searchTerm }
  const sort = searchTerm ? { score: { $meta: 'textScore' } } : req.query.sort === 'price-low' ? { price: 1 } : req.query.sort === 'price-high' ? { price: -1 } : { createdAt: -1 }
  const query = Product.find(filter)
  if (searchTerm) query.select({ score: { $meta: 'textScore' } })
  const products = await query.sort(sort).limit(100).lean()
  res.json({ products })
})

router.get('/banners', async (req, res) => {
  const banners = await Banner.find({ active: true }).sort({ sortOrder: 1, createdAt: -1 }).lean()
  res.json({ banners })
})

router.get('/delivery-policy', async (req, res) => {
  res.json({ policy: await getDeliveryPolicy() })
})

router.get('/products/best-sellers', async (req, res) => {
  const ranked = await Order.aggregate([
    { $match: { status: { $ne: 'cancelled' } } },
    { $unwind: '$items' },
    { $group: { _id: '$items.product', unitsSold: { $sum: '$items.quantity' } } },
    { $sort: { unitsSold: -1 } },
    { $limit: 8 },
  ])
  const products = await Product.find({ _id: { $in: ranked.map((item) => item._id) }, active: true }).lean()
  const byId = new Map(products.map((product) => [product._id.toString(), product]))
  res.json({ products: ranked.map((item) => byId.get(item._id.toString())).filter(Boolean) })
})

router.get('/products/:id/reviews', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product.' })
  const [reviews, summary] = await Promise.all([
    ProductReview.find({ product: req.params.id, approved: true }).populate('user', 'name').sort({ createdAt: -1 }).limit(100).lean(),
    ProductReview.aggregate([{ $match: { product: new mongoose.Types.ObjectId(req.params.id), approved: true } }, { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } }]),
  ])
  res.json({ reviews, averageRating: summary[0]?.average || 0, reviewCount: summary[0]?.count || 0 })
})

router.get('/reviews/mine', authenticate, async (req, res) => {
  const parsed = z.object({ product: z.string().refine(mongoose.isValidObjectId) }).safeParse(req.query)
  if (!parsed.success) return res.status(400).json({ message: 'A valid product is required.' })
  const reviews = await ProductReview.find({ user: req.user._id, product: parsed.data.product }).select('order rating title body approved createdAt').lean()
  res.json({ reviews })
})

router.post('/products/:id/reviews', authenticate, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product.' })
  const parsed = z.object({ orderId: z.string().refine(mongoose.isValidObjectId), rating: z.number().int().min(1).max(5), title: z.string().trim().max(100).optional().default(''), body: z.string().trim().min(5).max(2000) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Add a rating and review for a valid order.' })
  const order = await Order.findOne({ _id: parsed.data.orderId, user: req.user._id, status: 'delivered' })
  if (!order || !order.items.some((item) => item.product.toString() === req.params.id)) return res.status(403).json({ message: 'Only customers who received this product can review it.' })
  try {
    const review = await ProductReview.create({ product: req.params.id, user: req.user._id, order: order._id, ...parsed.data })
    res.status(201).json({ review })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'You have already reviewed this product for that order.' })
    throw error
  }
})

router.get('/size-guides', async (req, res) => {
  const guides = await SizeGuide.find().sort({ category: 1 }).lean()
  res.json({ guides })
})

router.get('/products/:id/recommendations', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product.' })
  const product = await Product.findOne({ _id: req.params.id, active: true }).select('category').lean()
  if (!product) return res.status(404).json({ message: 'We could not find that product.' })
  const recommendations = await Product.find({ _id: { $ne: product._id }, category: product.category, active: true }).sort({ featured: -1, createdAt: -1 }).limit(8).lean()
  res.json({ products: recommendations })
})

router.get('/offers', async (req, res) => {
  const now = new Date()
  const offers = await Offer.find({ active: true, startsAt: { $lte: now }, endsAt: { $gte: now } }).populate('products', 'name slug images price originalPrice category').sort({ endsAt: 1 }).lean()
  res.json({ offers })
})

router.get('/qr/:slug/visit', async (req, res) => {
  const campaign = await QrCampaign.findOne({ slug: req.params.slug, active: true }).select('targetPath').lean()
  if (!campaign) return res.status(404).json({ message: 'This QR campaign is no longer available.' })
  const day = new Date().toISOString().slice(0, 10)
  const visitorHash = crypto.createHmac('sha256', config.jwtSecret)
    .update(`${day}|${req.ip || req.socket.remoteAddress || ''}|${req.get('user-agent') || ''}`)
    .digest('hex')
  try {
    await QrScan.updateOne(
      { campaign: campaign._id, day, visitorHash },
      { $setOnInsert: { campaign: campaign._id, day, visitorHash } },
      { upsert: true },
    )
  } catch (error) {
    if (error.code !== 11000) throw error
  }
  res.json({ targetPath: campaign.targetPath })
})

router.get('/products/:id', async (req, res) => {
  const identifier = String(req.params.id)
  const query = mongoose.isValidObjectId(identifier) ? { _id: identifier } : { slug: identifier }
  const product = await Product.findOne({ ...query, active: true }).lean()
  if (!product) return res.status(404).json({ message: 'We could not find that product.' })
  res.json({ product })
})

router.post('/auth/register', async (req, res) => {
  const parsed = authLimitSchema.safeParse(req.body)
  if (!parsed.success || !parsed.data.name || !parsed.data.mobile || !parsed.data.password || parsed.data.confirmPassword !== parsed.data.password) {
    return res.status(400).json({ message: 'Please complete all fields and make sure both passwords match.' })
  }
  if (await User.findOne({ email: parsed.data.email })) {
    return res.status(409).json({ message: 'An account with this email already exists.' })
  }
  let referrer = null
  const referralCode = parsed.data.referralCode?.trim().toUpperCase()
  if (referralCode) {
    if (!/^[A-Z0-9]{6,24}$/.test(referralCode)) return res.status(400).json({ message: 'That referral code is not valid.' })
    referrer = await User.findOne({ referralCode, role: 'customer' }).select('_id mobile')
    if (!referrer) return res.status(400).json({ message: 'That referral code could not be found.' })
    if (String(referrer.mobile || '').replace(/\D/g, '') === String(parsed.data.mobile).replace(/\D/g, '')) return res.status(400).json({ message: 'You cannot use your own referral code.' })
  }
  const user = await User.create({
    name: parsed.data.name,
    mobile: parsed.data.mobile,
    email: parsed.data.email,
    password: parsed.data.password,
    referralCode: createReferralCode(),
    referredBy: referrer?._id || null,
  })
  const token = createToken(user, parsed.data.rememberMe)
  setAuthCookie(res, token, parsed.data.rememberMe)
  res.status(201).json({ token, user: publicUser(user) })
})

router.post('/auth/login', async (req, res) => {
  const parsed = authLimitSchema.safeParse(req.body)
  if (!parsed.success || !parsed.data.password) return res.status(400).json({ message: 'Please enter a valid email and password.' })
  const user = await User.findOne({ email: parsed.data.email }).select('+password')
  if (!user || !(await user.comparePassword(parsed.data.password))) return res.status(401).json({ message: 'Email or password is incorrect.' })
  const token = createToken(user, parsed.data.rememberMe)
  setAuthCookie(res, token, parsed.data.rememberMe)
  res.json({ token, user: publicUser(user) })
})

router.post('/auth/logout', (req, res) => {
  res.clearCookie('uc_auth', { httpOnly: true, secure: config.nodeEnv === 'production', sameSite: config.nodeEnv === 'production' ? 'none' : 'lax', path: '/' })
  res.json({ message: 'You have logged out successfully.' })
})

router.post('/auth/forgot-password', async (req, res) => {
  const parsed = authLimitSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Please provide a valid email address.' })
  const { host, port, user, password, from } = config.smtp
  if (!host || !user || !password || !from) return res.status(503).json({ message: 'Password reset email is not configured yet. Please contact the shop on WhatsApp for account help.' })
  const account = await User.findOne({ email: parsed.data.email })
  if (account) {
    const resetToken = crypto.randomBytes(32).toString('hex')
    account.passwordResetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex')
    account.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000)
    await account.save()
    const transport = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass: password } })
    await transport.sendMail({ from, to: account.email, subject: 'Reset your UNIQUE COLLECTION password', text: `Use this link within one hour to reset your password: ${config.clientOrigin.split(',')[0]}/login?reset=${resetToken}` })
  }
  res.json({ message: 'If an account exists for that email, a password reset link is on its way.' })
})

router.post('/auth/reset-password', async (req, res) => {
  const parsed = z.object({ token: z.string().length(64), password: z.string().min(8).max(128) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Please use a valid reset link and a password of at least 8 characters.' })
  const tokenHash = crypto.createHash('sha256').update(parsed.data.token).digest('hex')
  const user = await User.findOne({ passwordResetTokenHash: tokenHash, passwordResetExpires: { $gt: new Date() } })
  if (!user) return res.status(400).json({ message: 'That password reset link is invalid or has expired.' })
  user.password = parsed.data.password
  user.passwordResetTokenHash = undefined
  user.passwordResetExpires = undefined
  await user.save()
  res.json({ message: 'Password updated. You can now sign in.' })
})

router.get('/auth/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }))

router.patch('/auth/profile', authenticate, async (req, res) => {
  const parsed = z.object({
    name: z.string().trim().min(2).max(100),
    mobile: z.string().trim().regex(/^[0-9+ ()-]{10,16}$/),
    profileImage: z.string().trim().url().or(z.literal('')).optional(),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Please check your profile details.' })
  req.user.name = parsed.data.name
  req.user.mobile = parsed.data.mobile
  if (parsed.data.profileImage !== undefined) req.user.profileImage = parsed.data.profileImage
  await req.user.save()
  res.json({ user: publicUser(req.user) })
})

router.patch('/auth/password', authenticate, async (req, res) => {
  const parsed = z.object({
    currentPassword: z.string().min(8).max(128),
    newPassword: z.string().min(8).max(128),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Please enter a valid current password and a new password of at least 8 characters.' })
  const user = await User.findById(req.user._id).select('+password')
  if (!user || !(await user.comparePassword(parsed.data.currentPassword))) return res.status(400).json({ message: 'Your current password is incorrect.' })
  user.password = parsed.data.newPassword
  await user.save()
  res.json({ message: 'Password changed successfully.' })
})

router.get('/auth/addresses', authenticate, (req, res) => res.json({ addresses: req.user.addresses || [] }))

router.post('/auth/addresses', authenticate, async (req, res) => {
  const addressSchema = z.object({
    label: z.string().trim().max(30).optional().default('Home'),
    fullName: z.string().trim().min(2).max(100),
    mobile: z.string().trim().regex(/^[0-9+ ()-]{10,16}$/),
    house: z.string().trim().min(1).max(120),
    street: z.string().trim().max(160).optional().default(''),
    area: z.string().trim().max(160).optional().default(''),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    pincode: z.string().regex(/^[0-9]{6}$/),
    isDefault: z.boolean().optional().default(false),
  })
  const parsed = addressSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Please check the address details.' })
  if (parsed.data.isDefault) req.user.addresses.forEach((address) => { address.isDefault = false })
  req.user.addresses.push(parsed.data)
  if (req.user.addresses.length === 1) req.user.addresses[0].isDefault = true
  await req.user.save()
  res.status(201).json({ addresses: req.user.addresses })
})

router.patch('/auth/addresses/:addressId', authenticate, async (req, res) => {
  const address = req.user.addresses.id(req.params.addressId)
  if (!address) return res.status(404).json({ message: 'Address not found.' })
  const parsed = z.object({
    label: z.string().trim().max(30).optional(),
    fullName: z.string().trim().min(2).max(100).optional(),
    mobile: z.string().trim().regex(/^[0-9+ ()-]{10,16}$/).optional(),
    house: z.string().trim().min(1).max(120).optional(),
    street: z.string().trim().max(160).optional(),
    area: z.string().trim().max(160).optional(),
    city: z.string().trim().min(2).max(100).optional(),
    state: z.string().trim().min(2).max(100).optional(),
    pincode: z.string().regex(/^[0-9]{6}$/).optional(),
    isDefault: z.boolean().optional(),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Please check the address details.' })
  if (parsed.data.isDefault) req.user.addresses.forEach((item) => { item.isDefault = false })
  Object.assign(address, parsed.data)
  await req.user.save()
  res.json({ addresses: req.user.addresses })
})

router.delete('/auth/addresses/:addressId', authenticate, async (req, res) => {
  const address = req.user.addresses.id(req.params.addressId)
  if (!address) return res.status(404).json({ message: 'Address not found.' })
  address.deleteOne()
  if (req.user.addresses.length && !req.user.addresses.some((item) => item.isDefault)) req.user.addresses[0].isDefault = true
  await req.user.save()
  res.json({ addresses: req.user.addresses })
})

router.put('/auth/wishlist', authenticate, async (req, res) => {
  const parsed = z.object({ productIds: z.array(z.string()).max(500) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Could not update the wishlist.' })
  const validIds = parsed.data.productIds.filter((id) => mongoose.isValidObjectId(id))
  req.user.wishlist = [...new Set(validIds)]
  await req.user.save()
  res.json({ wishlist: req.user.wishlist.map((id) => id.toString()) })
})

router.post('/orders', authenticate, async (req, res) => {
  const parsed = orderSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Please check the order details.' })
  if (parsed.data.idempotencyKey) {
    const existing = await Order.findOne({ idempotencyKey: parsed.data.idempotencyKey })
    if (existing) {
      if (existing.user?.toString() !== req.user._id.toString()) return res.status(409).json({ message: 'This checkout retry key has already been used.' })
      return res.json({ order: orderResponse(existing) })
    }
  }
  const orderItems = await buildOrderItems(parsed.data.items)
  const subtotal = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const { coupon, discount } = await calculateCoupon(parsed.data.couponCode, orderItems, req.user._id)
  const deliveryPolicy = await getDeliveryPolicy()
  const deliveryCharges = calculateDeliveryCharge(subtotal - discount, deliveryPolicy)
  const total = Math.round((subtotal - discount + deliveryCharges) * 100) / 100
  const orderNumber = createOrderNumber()
  const shouldReserve = parsed.data.paymentMethod !== 'razorpay'
  const couponClaimed = await claimCoupon(coupon, req.user._id)
  if (!couponClaimed) {
    const existing = parsed.data.idempotencyKey ? await Order.findOne({ idempotencyKey: parsed.data.idempotencyKey }) : null
    if (existing?.user?.toString() === req.user._id.toString()) return res.json({ order: orderResponse(existing) })
    return res.status(409).json({ message: 'This coupon was just used or is no longer available.' })
  }
  let stockReserved = false
  let order
  try {
    order = new Order({
      orderNumber,
      user: req.user._id,
      customer: parsed.data.customer,
      items: orderItems,
      subtotal,
      discount,
      couponCode: coupon?.code || '',
      deliveryCharges,
      total,
      paymentMethod: parsed.data.paymentMethod,
      idempotencyKey: parsed.data.idempotencyKey,
      inventoryReserved: shouldReserve,
      status: 'pending',
      paymentStatus: 'pending',
      statusHistory: [{ status: 'pending', note: 'Order placed' }],
    })
    if (shouldReserve) {
      stockReserved = await reserveStock(orderItems, order._id, req.user._id)
      if (!stockReserved) {
        await releaseCoupon(coupon, req.user._id)
        return res.status(409).json({ message: 'A selected item just sold out. Please refresh your bag and try again.' })
      }
    }
    await order.save()
  } catch (error) {
    if (stockReserved) await releaseStock(orderItems, null, req.user._id, 'Order creation rollback')
    if (couponClaimed) await releaseCoupon(coupon, req.user._id)
    if (error.code === 11000 && parsed.data.idempotencyKey) {
      const existing = await Order.findOne({ idempotencyKey: parsed.data.idempotencyKey })
      if (existing?.user?.toString() === req.user._id.toString()) return res.json({ order: orderResponse(existing) })
    }
    throw error
  }
  await notifyUser(req.user._id, 'order_placed', 'Order received', `Order ${order.orderNumber} is pending review.`, `/orders?order=${order._id}`)
  res.status(201).json({ order: orderResponse(order) })
})

router.post('/orders/whatsapp', optionalAuthenticate, async (req, res) => {
  const parsed = whatsappOrderSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Please check the order details.' })
  if (parsed.data.idempotencyKey) {
    const existing = await Order.findOne({ idempotencyKey: parsed.data.idempotencyKey })
    if (existing) {
      const sameOwner = req.user
        ? existing.user?.toString() === req.user._id.toString()
        : !existing.user && existing.customer.mobile === parsed.data.customer.mobile
      if (!sameOwner) return res.status(409).json({ message: 'This checkout retry key has already been used.' })
      return res.json({ order: orderResponse(existing) })
    }
  }
  const orderItems = await buildOrderItems(parsed.data.items)
  const subtotal = Math.round(orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100
  const deliveryPolicy = await getDeliveryPolicy()
  const deliveryCharges = calculateDeliveryCharge(subtotal, deliveryPolicy)
  let order
  try {
    order = await Order.create({
      orderNumber: createOrderNumber(),
      user: req.user?._id || null,
      customer: parsed.data.customer,
      items: orderItems,
      subtotal,
      deliveryCharges,
      total: Math.round((subtotal + deliveryCharges) * 100) / 100,
      paymentMethod: 'whatsapp',
      paymentStatus: 'pending',
      idempotencyKey: parsed.data.idempotencyKey,
      inventoryReserved: false,
      status: 'pending',
      statusHistory: [{ status: 'pending', note: 'WhatsApp order placed' }],
    })
  } catch (error) {
    if (error.code === 11000 && parsed.data.idempotencyKey) {
      const existing = await Order.findOne({ idempotencyKey: parsed.data.idempotencyKey })
      const sameOwner = req.user
        ? existing?.user?.toString() === req.user._id.toString()
        : !existing?.user && existing?.customer.mobile === parsed.data.customer.mobile
      if (sameOwner) return res.json({ order: orderResponse(existing) })
    }
    throw error
  }
  await notifyUser(order.user, 'order_placed', 'Order received', `WhatsApp order ${order.orderNumber} is pending review.`, `/order-confirmation/${order.orderNumber}`)
  res.status(201).json({ order: orderResponse(order) })
})

router.get('/orders/mine', authenticate, async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 }).lean()
  res.json({ orders })
})

router.get('/orders/mine/:id', authenticate, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order.' })
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id }).lean()
  if (!order) return res.status(404).json({ message: 'Order not found.' })
  res.json({ order })
})

router.get('/orders/mine/:id/invoice', authenticate, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order.' })
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id }).lean()
  if (!order) return res.status(404).json({ message: 'Order not found.' })
  sendInvoice(order, res)
})

router.post('/orders/mine/:id/returns', authenticate, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order.' })
  const parsed = returnSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Check the return or exchange details and try again.' })
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id })
  if (!order) return res.status(404).json({ message: 'Order not found.' })
  const deliveredAt = order.deliveredAt || order.createdAt
  const eligibleUntil = new Date(deliveredAt.getTime() + config.returnWindowDays * 86400000)
  if (order.status !== 'delivered' || eligibleUntil < new Date()) return res.status(409).json({ message: `Returns and exchanges are available within ${config.returnWindowDays} days of delivery.` })
  const item = order.items[parsed.data.orderItemIndex]
  if (!item || parsed.data.quantity > item.quantity) return res.status(400).json({ message: 'The selected product or quantity is not valid for this order.' })
  if (parsed.data.requestType === 'exchange') {
    const productId = parsed.data.exchangeProduct || item.product.toString()
    const product = await Product.findOne({ _id: productId, active: true })
    if (!product || !parsed.data.exchangeSize || !product.sizes.includes(parsed.data.exchangeSize)) return res.status(400).json({ message: 'Select an available product and size for the exchange.' })
  }
  try {
    const request = await ReturnRequest.create({
      user: req.user._id, order: order._id, orderItemIndex: parsed.data.orderItemIndex,
      requestType: parsed.data.requestType, quantity: parsed.data.quantity, reason: parsed.data.reason,
      description: parsed.data.description, imageUrls: parsed.data.imageUrls,
      refundStatus: parsed.data.requestType === 'return' ? 'pending' : 'not_applicable',
      exchangeProduct: parsed.data.exchangeProduct || null, exchangeSize: parsed.data.exchangeSize,
      history: [{ status: 'requested', note: 'Customer submitted request' }],
    })
    await notifyUser(req.user._id, 'return_requested', 'Return or exchange requested', `Request for order ${order.orderNumber} is under review.`, `/orders?order=${order._id}`)
    res.status(201).json({ request })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'A request already exists for this order item.' })
    throw error
  }
})

router.get('/returns/mine', authenticate, async (req, res) => {
  const requests = await ReturnRequest.find({ user: req.user._id }).populate('order', 'orderNumber createdAt').sort({ createdAt: -1 }).lean()
  res.json({ requests })
})

router.get('/notifications/mine', authenticate, async (req, res) => {
  const notifications = await Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(100).lean()
  res.json({ notifications })
})

router.patch('/notifications/mine/:id/read', authenticate, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid notification.' })
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id, readAt: null },
    { $set: { readAt: new Date() } },
    { returnDocument: 'after' },
  )
  if (!notification) return res.status(404).json({ message: 'Notification not found or already read.' })
  res.json({ notification })
})

router.post('/notifications/mine/read-all', authenticate, async (req, res) => {
  const result = await Notification.updateMany({ user: req.user._id, readAt: null }, { $set: { readAt: new Date() } })
  res.json({ updated: result.modifiedCount })
})

router.get('/loyalty/mine', authenticate, async (req, res) => {
  const referralCode = await ensureReferralCode(req.user)
  const [balance, transactions, referrals] = await Promise.all([
    LoyaltyTransaction.aggregate([{ $match: { user: req.user._id } }, { $group: { _id: null, points: { $sum: '$points' } } }]),
    LoyaltyTransaction.find({ user: req.user._id }).populate('order', 'orderNumber').sort({ createdAt: -1 }).limit(100).lean(),
    User.countDocuments({ referredBy: req.user._id, role: 'customer' }),
  ])
  const siteUrl = (config.publicSiteUrl || config.clientOrigin.split(',')[0]).replace(/\/$/, '')
  res.json({
    points: balance[0]?.points || 0,
    referralCode,
    referralUrl: `${siteUrl}/signup?ref=${encodeURIComponent(referralCode)}`,
    referrals,
    transactions,
    rewardSettings: { pointsPerRupee: config.loyaltyPointsPerRupee, referralPoints: config.referralRewardPoints },
  })
})

router.patch('/orders/mine/:id/cancel', authenticate, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order.' })
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id })
  if (!order) return res.status(404).json({ message: 'Order not found.' })
  if (order.paymentStatus === 'paid' || order.inventoryReservationInProgress) return res.status(409).json({ message: 'This order has an online payment. Contact the shop to process a refund before cancellation.' })
  if (!['pending', 'confirmed', 'processing'].includes(order.status)) return res.status(409).json({ message: 'This order can no longer be cancelled.' })
  const cancelled = await Order.findOneAndUpdate(
    { _id: order._id, user: req.user._id, status: { $in: ['pending', 'confirmed', 'processing'] }, inventoryReserved: order.inventoryReserved },
    { $set: { status: 'cancelled', inventoryReserved: false }, $push: { statusHistory: { status: 'cancelled', note: 'Cancelled by customer' } } },
    { returnDocument: 'after', runValidators: true },
  )
  if (!cancelled) return res.status(409).json({ message: 'This order has already been updated.' })
  if (order.inventoryReserved) await releaseStock(order.items, order._id, req.user._id, 'Customer cancelled order')
  await releaseOrderCoupon(order)
  await notifyUser(req.user._id, 'order_cancelled', 'Order cancelled', `Order ${order.orderNumber} was cancelled.`, `/orders?order=${order._id}`)
  res.json({ order: cancelled })
})

router.get('/orders/number/:orderNumber', async (req, res) => {
  const order = await Order.findOne({ orderNumber: req.params.orderNumber }).select('orderNumber status paymentStatus paymentMethod items subtotal discount couponCode deliveryCharges total createdAt confirmedAt deliveredAt rejectedAt rejectionReason statusHistory')
  if (!order) return res.status(404).json({ message: 'Order not found.' })
  res.json({ order })
})

router.post('/payments/razorpay/order', authenticate, async (req, res) => {
  if (!config.razorpayKeyId || !config.razorpayKeySecret) return res.status(503).json({ message: 'Online payment is not configured. Please choose another payment method.' })
  const order = await Order.findById(req.body.orderId)
  if (!order || order.user?.toString() !== req.user._id.toString()) return res.status(404).json({ message: 'Order not found.' })
  if (order.paymentMethod !== 'razorpay' || order.paymentStatus === 'paid') return res.status(400).json({ message: 'This order is not awaiting online payment.' })
  const gateway = new Razorpay({ key_id: config.razorpayKeyId, key_secret: config.razorpayKeySecret })
  const paymentResult = (razorpayOrder) => ({
    keyId: config.razorpayKeyId,
    razorpayOrderId: razorpayOrder.id,
    amount: razorpayOrder.amount,
    currency: razorpayOrder.currency,
  })
  if (order.razorpayOrderId) {
    const existing = await gateway.orders.fetch(order.razorpayOrderId)
    if (existing.amount !== Math.round(order.total * 100) || existing.currency !== 'INR') return res.status(409).json({ message: 'The existing payment session does not match this order.' })
    return res.json(paymentResult(existing))
  }
  const lockStartedAt = new Date()
  const lock = await Order.findOneAndUpdate({
    _id: order._id,
    user: req.user._id,
    paymentStatus: 'pending',
    razorpayOrderId: '',
    $or: [{ razorpayOrderCreatingAt: null }, { razorpayOrderCreatingAt: { $lt: new Date(Date.now() - 120000) } }],
  }, { $set: { razorpayOrderCreatingAt: lockStartedAt } }, { returnDocument: 'after' })
  if (!lock) {
    const latest = await Order.findOne({ _id: order._id, user: req.user._id })
    if (latest?.razorpayOrderId) {
      const existing = await gateway.orders.fetch(latest.razorpayOrderId)
      if (existing.amount === Math.round(latest.total * 100) && existing.currency === 'INR') return res.json(paymentResult(existing))
    }
    return res.status(409).json({ message: 'A payment session is already being created. Please retry in a moment.' })
  }
  let razorpayOrder
  try {
    razorpayOrder = await gateway.orders.create({ amount: Math.round(order.total * 100), currency: 'INR', receipt: order.orderNumber })
    const saved = await Order.findOneAndUpdate(
      { _id: order._id, user: req.user._id, razorpayOrderId: '', razorpayOrderCreatingAt: lockStartedAt },
      { $set: { razorpayOrderId: razorpayOrder.id, razorpayOrderCreatingAt: null } },
      { returnDocument: 'after' },
    )
    if (!saved) return res.status(409).json({ message: 'The payment session could not be attached to this order. Contact support before retrying payment.' })
  } catch (error) {
    await Order.updateOne({ _id: order._id, user: req.user._id, razorpayOrderCreatingAt: lockStartedAt }, { $set: { razorpayOrderCreatingAt: null } })
    throw error
  }
  res.json(paymentResult(razorpayOrder))
})

router.post('/payments/razorpay/verify', authenticate, async (req, res) => {
  const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body
  if (![orderId, razorpay_order_id, razorpay_payment_id].every((value) => typeof value === 'string' && value.length > 0 && value.length <= 100) || typeof razorpay_signature !== 'string' || !/^[a-f0-9]{64}$/i.test(razorpay_signature)) return res.status(400).json({ message: 'Payment verification details are incomplete.' })
  if (!config.razorpayKeyId || !config.razorpayKeySecret) return res.status(503).json({ message: 'Payment verification is unavailable.' })
  const expected = crypto.createHmac('sha256', config.razorpayKeySecret).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest('hex')
  const expectedBuffer = Buffer.from(expected)
  const providedBuffer = Buffer.from(razorpay_signature)
  if (expectedBuffer.length !== providedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, providedBuffer)) return res.status(400).json({ message: 'Payment signature could not be verified.' })
  let order = await Order.findById(orderId)
  if (!order || order.user?.toString() !== req.user._id.toString() || order.razorpayOrderId !== razorpay_order_id || order.paymentMethod !== 'razorpay') return res.status(400).json({ message: 'Payment does not match this order.' })
  const gateway = new Razorpay({ key_id: config.razorpayKeyId, key_secret: config.razorpayKeySecret })
  const payment = await gateway.payments.fetch(razorpay_payment_id)
  if (payment.order_id !== razorpay_order_id || payment.amount !== Math.round(order.total * 100) || payment.currency !== 'INR' || payment.status !== 'captured') {
    return res.status(409).json({ message: 'The payment is not captured or does not match this order.' })
  }
  if (order.paymentStatus === 'paid' || order.paymentStatus === 'refunded') {
    if (order.razorpayPaymentId === razorpay_payment_id) return res.json({ verified: true, inventoryIssue: Boolean(order.inventoryIssue), orderNumber: order.orderNumber })
    if (order.razorpayPaymentId !== razorpay_payment_id) {
      await Order.updateOne({ _id: order._id, duplicatePaymentId: '' }, { $set: { duplicatePaymentId: razorpay_payment_id } })
      return res.status(409).json({ message: 'A second captured payment was detected for this order. Contact support and provide your order ID so the duplicate can be reconciled.' })
    }
  }
  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, user: req.user._id, razorpayOrderId: razorpay_order_id, paymentStatus: { $nin: ['paid', 'refunded'] }, razorpayPaymentId: '' },
    { $set: { paymentStatus: 'paid', razorpayPaymentId: razorpay_payment_id, inventoryReservationInProgress: true } },
    { returnDocument: 'after' },
  )
  if (!claimed) {
    order = await Order.findById(order._id)
    if (order?.razorpayPaymentId === razorpay_payment_id && ['paid', 'refunded'].includes(order.paymentStatus)) {
      return res.json({ verified: true, inventoryIssue: Boolean(order.inventoryIssue || order.inventoryReservationInProgress), orderNumber: order.orderNumber })
    }
    if (order && order.paymentStatus === 'paid' && order.razorpayPaymentId !== razorpay_payment_id) {
      await Order.updateOne({ _id: order._id, duplicatePaymentId: '' }, { $set: { duplicatePaymentId: razorpay_payment_id } })
      return res.status(409).json({ message: 'A second captured payment was detected for this order. Contact support and provide your order ID so the duplicate can be reconciled.' })
    }
    return res.status(409).json({ message: 'This payment is already being verified or the order is no longer eligible for payment.' })
  }
  const cancelledOrder = ['cancelled', 'rejected'].includes(claimed.status)
  let reserved = false
  try {
    reserved = cancelledOrder ? false : await reserveStock(claimed.items, claimed._id, req.user._id)
  } catch (error) {
    await Order.updateOne(
      { _id: claimed._id, paymentStatus: 'paid', razorpayPaymentId: razorpay_payment_id },
      { $set: { inventoryReservationInProgress: false, inventoryIssue: 'Payment verified, but inventory reservation needs manual resolution.' } },
    )
    throw error
  }
  const inventoryIssue = cancelledOrder
    ? 'Payment was captured after this order was cancelled or rejected; administrator reconciliation is required.'
    : reserved ? '' : 'Payment verified, but stock reservation needs manual resolution.'
  await Order.updateOne(
    { _id: claimed._id, paymentStatus: 'paid', razorpayPaymentId: razorpay_payment_id },
    { $set: { inventoryReserved: reserved, inventoryReservationInProgress: false, inventoryIssue } },
  )
  await notifyUser(claimed.user, 'payment_received', 'Payment received', `Payment for order ${claimed.orderNumber} was verified.`, `/orders?order=${claimed._id}`)
  res.json({ verified: true, inventoryIssue: Boolean(inventoryIssue), orderNumber: claimed.orderNumber })
})

router.use('/admin', authenticate, requireAdmin)

function isSafeBannerPath(path) {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return false
  const destination = new URL(path, 'https://unique-collection.invalid')
  return destination.origin === 'https://unique-collection.invalid' && !/^\/(admin|api|qr)(\/|$)/i.test(destination.pathname)
}

router.get('/admin/banners', async (req, res) => {
  const banners = await Banner.find().sort({ sortOrder: 1, createdAt: -1 }).lean()
  res.json({ banners })
})

router.post('/admin/banners', async (req, res) => {
  const parsed = bannerSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Please check the banner details.' })
  if (!isSafeBannerPath(parsed.data.targetPath)) return res.status(400).json({ message: 'Banner destinations must be safe, same-site storefront paths.' })
  const banner = await Banner.create(parsed.data)
  res.status(201).json({ banner })
})

router.patch('/admin/banners/:id', async (req, res) => {
  const parsed = bannerSchema.partial().safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Please check the banner details.' })
  if (parsed.data.targetPath && !isSafeBannerPath(parsed.data.targetPath)) return res.status(400).json({ message: 'Banner destinations must be safe, same-site storefront paths.' })
  const banner = await Banner.findByIdAndUpdate(req.params.id, parsed.data, { returnDocument: 'after', runValidators: true })
  if (!banner) return res.status(404).json({ message: 'Banner not found.' })
  res.json({ banner })
})

router.delete('/admin/banners/:id', async (req, res) => {
  const banner = await Banner.findByIdAndDelete(req.params.id)
  if (!banner) return res.status(404).json({ message: 'Banner not found.' })
  res.json({ deleted: true })
})

router.get('/admin/delivery-policy', async (req, res) => {
  const [policy, saved] = await Promise.all([
    getDeliveryPolicy(),
    DeliveryPolicy.findOne({ key: 'default' }).select('updatedAt changedBy').lean(),
  ])
  res.json({ policy: { ...policy, updatedAt: saved?.updatedAt || null, changedBy: saved?.changedBy || null } })
})

router.patch('/admin/delivery-policy', async (req, res) => {
  const parsed = deliveryPolicySchema.partial().safeParse(req.body)
  if (!parsed.success || !Object.keys(parsed.data || {}).length) return res.status(400).json({ message: parsed.error?.issues[0]?.message || 'Provide at least one valid delivery policy setting.' })
  const current = await getDeliveryPolicy()
  const policy = { ...current, ...parsed.data }
  const saved = await DeliveryPolicy.findOneAndUpdate(
    { key: 'default' },
    { $set: { ...policy, changedBy: req.user._id } },
    { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true },
  ).lean()
  res.json({ policy: { standardCharge: saved.standardCharge, freeDeliveryThreshold: saved.freeDeliveryThreshold, policyText: saved.policyText, updatedAt: saved.updatedAt } })
})

router.get('/admin/notifications', async (req, res) => {
  const [pendingOrders, lowStockProducts, openReturns] = await Promise.all([
    Order.find({ status: 'pending' }).select('orderNumber customer total createdAt').sort({ createdAt: -1 }).limit(8).lean(),
    Product.find({ active: true, $expr: { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 5] }] } }).select('name stock lowStockThreshold').sort({ stock: 1 }).limit(8).lean(),
    ReturnRequest.find({ status: 'requested' }).populate('order', 'orderNumber').select('requestType order createdAt').sort({ createdAt: -1 }).limit(8).lean(),
  ])
  const alerts = [
    ...pendingOrders.map((order) => ({ id: `order-${order._id}`, type: 'order', priority: 'high', title: 'Order awaiting review', detail: `${order.orderNumber} · ${order.customer?.name || 'Customer'} · ₹${Number(order.total).toLocaleString('en-IN')}`, href: '/admin/orders', createdAt: order.createdAt })),
    ...lowStockProducts.map((product) => ({ id: `stock-${product._id}`, type: 'inventory', priority: product.stock === 0 ? 'high' : 'medium', title: product.stock === 0 ? 'Product out of stock' : 'Low stock alert', detail: `${product.name} · ${product.stock} left (alert at ${product.lowStockThreshold ?? 5})`, href: '/admin/inventory' })),
    ...openReturns.map((request) => ({ id: `return-${request._id}`, type: 'return', priority: 'medium', title: 'Return or exchange needs review', detail: `${request.requestType} · ${request.order?.orderNumber || 'Order'}`, href: '/admin/returns', createdAt: request.createdAt })),
  ].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
  res.json({ alerts })
})

router.get('/admin/loyalty', async (req, res) => {
  const [totals, balances, referredCustomers] = await Promise.all([
    LoyaltyTransaction.aggregate([{ $group: { _id: null, pointsIssued: { $sum: '$points' }, transactions: { $sum: 1 }, customers: { $addToSet: '$user' } } }, { $project: { _id: 0, pointsIssued: 1, transactions: 1, customersWithPoints: { $size: '$customers' } } }]),
    LoyaltyTransaction.aggregate([{ $group: { _id: '$user', points: { $sum: '$points' }, transactions: { $sum: 1 } } }, { $sort: { points: -1 } }, { $limit: 100 }]),
    User.countDocuments({ role: 'customer', referredBy: { $ne: null } }),
  ])
  const users = await User.find({ _id: { $in: balances.map((entry) => entry._id) } }).select('name email mobile').lean()
  const usersById = new Map(users.map((user) => [user._id.toString(), user]))
  res.json({
    metrics: { ...(totals[0] || { pointsIssued: 0, transactions: 0, customersWithPoints: 0 }), referredCustomers },
    customers: balances.map((entry) => ({ ...entry, customer: usersById.get(entry._id.toString()) || null })),
    rewardSettings: { pointsPerRupee: config.loyaltyPointsPerRupee, referralPoints: config.referralRewardPoints },
  })
})

router.get('/admin/settings', async (req, res) => {
  const cloudinary = config.cloudinary.cloudName && config.cloudinary.apiKey && config.cloudinary.apiSecret
  const payments = config.razorpayKeyId && config.razorpayKeySecret
  const email = config.smtp.host && config.smtp.user && config.smtp.password && config.smtp.from
  res.json({
    store: { name: 'UNIQUE COLLECTION', publicUrl: config.publicSiteUrl || config.clientOrigin.split(',')[0], publicUrlConfigured: Boolean(publicSiteOrigin()) },
    integrations: { cloudinaryConfigured: Boolean(cloudinary), onlinePaymentsConfigured: Boolean(payments), passwordResetEmailConfigured: Boolean(email) },
    policies: { returnWindowDays: config.returnWindowDays, loyaltyPointsPerRupee: config.loyaltyPointsPerRupee, referralRewardPoints: config.referralRewardPoints },
    management: 'Runtime settings are managed through the server environment and are not exposed for editing in the browser.',
  })
})

const qrCampaignSchema = z.object({
  name: z.string().trim().min(2).max(100),
  type: z.enum(['website', 'product', 'category', 'offer']),
  targetPath: z.string().trim().min(1).max(300),
  active: z.boolean().optional().default(true),
})

async function validateQrCampaignTarget(type, targetPath) {
  if (!targetPath.startsWith('/') || targetPath.startsWith('//') || targetPath.includes('\\') || /[\u0000-\u001f]/.test(targetPath)) return 'QR destinations must be safe, same-site paths.'
  let destination
  try { destination = new URL(targetPath, 'https://unique-collection.invalid') } catch { return 'QR destination is invalid.' }
  if (destination.origin !== 'https://unique-collection.invalid' || destination.pathname.startsWith('/api/') || destination.pathname.startsWith('/admin') || destination.pathname.startsWith('/qr/')) return 'QR destinations must be safe, same-site storefront paths.'
  if (type === 'product') {
    const match = destination.pathname.match(/^\/product\/([^/]+)$/)
    if (!match) return 'Product campaigns must point to a product page.'
    let identifier
    try { identifier = decodeURIComponent(match[1]) } catch { return 'Product destination is invalid.' }
    const query = mongoose.isValidObjectId(identifier) ? { _id: identifier } : { slug: identifier }
    if (!(await Product.exists({ ...query, active: true }))) return 'The selected product is not available.'
  }
  if (type === 'category' && !/^\/category\/[^/]+$/.test(destination.pathname)) return 'Category campaigns must point to a category page.'
  if (type === 'offer' && !['/shop', '/offers'].includes(destination.pathname)) return 'Offer campaigns must point to the shop or offers page.'
  return ''
}

function publicSiteOrigin() {
  let url
  try { url = new URL(config.publicSiteUrl) } catch { return '' }
  if (url.protocol !== 'https:' || !url.hostname || ['localhost', '127.0.0.1', '::1'].includes(url.hostname) || /\.(example|invalid)$/.test(url.hostname)) {
    return ''
  }
  return url.origin
}

function campaignQrUrl(slug) {
  const origin = publicSiteOrigin()
  if (!origin) throw orderError(503, 'Set PUBLIC_SITE_URL to the live HTTPS storefront domain before generating QR codes. Localhost and placeholder domains are not allowed.')
  return `${origin}/qr/${encodeURIComponent(slug)}`
}

router.get('/admin/qr-campaigns', async (req, res) => {
  const [campaigns, totals] = await Promise.all([
    QrCampaign.find().sort({ createdAt: -1 }).lean(),
    QrScan.aggregate([{ $group: { _id: '$campaign', total: { $sum: 1 }, lastSeen: { $max: '$createdAt' } } }]),
  ])
  const byCampaign = new Map(totals.map((entry) => [entry._id.toString(), entry]))
  res.json({ campaigns: campaigns.map((campaign) => ({ ...campaign, scans: byCampaign.get(campaign._id.toString())?.total || 0, lastScanAt: byCampaign.get(campaign._id.toString())?.lastSeen || null })) })
})

router.post('/admin/qr-campaigns', async (req, res) => {
  const parsed = qrCampaignSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Check the QR campaign details.' })
  campaignQrUrl('configuration-check')
  const destinationError = await validateQrCampaignTarget(parsed.data.type, parsed.data.targetPath)
  if (destinationError) return res.status(400).json({ message: destinationError })
  const slug = `${slugify(parsed.data.name) || 'campaign'}-${crypto.randomBytes(3).toString('hex')}`
  const campaign = await QrCampaign.create({ ...parsed.data, slug })
  res.status(201).json({ campaign })
})

router.patch('/admin/qr-campaigns/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid QR campaign.' })
  const parsed = qrCampaignSchema.partial().safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Check the QR campaign details.' })
  const campaign = await QrCampaign.findById(req.params.id)
  if (!campaign) return res.status(404).json({ message: 'QR campaign not found.' })
  const type = parsed.data.type || campaign.type
  const targetPath = parsed.data.targetPath || campaign.targetPath
  const destinationError = await validateQrCampaignTarget(type, targetPath)
  if (destinationError) return res.status(400).json({ message: destinationError })
  Object.assign(campaign, parsed.data)
  await campaign.save()
  res.json({ campaign })
})

router.delete('/admin/qr-campaigns/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid QR campaign.' })
  const campaign = await QrCampaign.findByIdAndDelete(req.params.id)
  if (!campaign) return res.status(404).json({ message: 'QR campaign not found.' })
  await QrScan.deleteMany({ campaign: campaign._id })
  res.json({ deleted: true })
})

router.get('/admin/qr-campaigns/:id/qr.png', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid QR campaign.' })
  const campaign = await QrCampaign.findById(req.params.id).lean()
  if (!campaign) return res.status(404).json({ message: 'QR campaign not found.' })
  const png = await QRCode.toBuffer(campaignQrUrl(campaign.slug), { type: 'png', width: 720, margin: 3, errorCorrectionLevel: 'H' })
  res.type('png').setHeader('Content-Disposition', `attachment; filename="${campaign.slug}.png"`).send(png)
})

router.get('/admin/qr-campaigns/:id/qr.svg', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid QR campaign.' })
  const campaign = await QrCampaign.findById(req.params.id).lean()
  if (!campaign) return res.status(404).json({ message: 'QR campaign not found.' })
  const svg = await QRCode.toString(campaignQrUrl(campaign.slug), { type: 'svg', width: 720, margin: 3, errorCorrectionLevel: 'H' })
  res.type('image/svg+xml').setHeader('Content-Disposition', `attachment; filename="${campaign.slug}.svg"`).send(svg)
})

router.get('/admin/qr-campaigns/:id/qr.pdf', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid QR campaign.' })
  const campaign = await QrCampaign.findById(req.params.id).lean()
  if (!campaign) return res.status(404).json({ message: 'QR campaign not found.' })
  const url = campaignQrUrl(campaign.slug)
  const png = await QRCode.toBuffer(url, { type: 'png', width: 720, margin: 3, errorCorrectionLevel: 'H' })
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${campaign.slug}-print.pdf"`)
  const document = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `${campaign.name} QR code`, Author: 'UNIQUE COLLECTION' } })
  document.pipe(res)
  document.fontSize(22).fillColor('#24352D').text(campaign.name, { align: 'center' })
  document.fontSize(11).fillColor('#555555').text('Scan to visit UNIQUE COLLECTION', { align: 'center' })
  document.image(png, 126, 150, { fit: [340, 340], align: 'center', valign: 'center' })
  document.fontSize(10).text(url, 48, 525, { width: 500, align: 'center' })
  document.end()
})

const sizeGuideSchema = z.object({
  category: z.string().trim().min(2).max(60),
  measurements: z.array(z.object({
    size: z.string().trim().min(1).max(20),
    chestCm: z.number().nonnegative(),
    waistCm: z.number().nonnegative(),
    hipCm: z.number().nonnegative(),
    heightCm: z.number().nonnegative(),
  })).min(1).max(30),
})

router.get('/admin/size-guides', async (req, res) => {
  const guides = await SizeGuide.find().sort({ category: 1 }).lean()
  res.json({ guides })
})

router.post('/admin/size-guides', async (req, res) => {
  const parsed = sizeGuideSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Check the size guide details.' })
  try {
    const guide = await SizeGuide.create(parsed.data)
    res.status(201).json({ guide })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'A size guide already exists for that category.' })
    throw error
  }
})

router.patch('/admin/size-guides/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid size guide.' })
  const parsed = sizeGuideSchema.partial().safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Check the size guide details.' })
  const guide = await SizeGuide.findByIdAndUpdate(req.params.id, parsed.data, { returnDocument: 'after', runValidators: true })
  if (!guide) return res.status(404).json({ message: 'Size guide not found.' })
  res.json({ guide })
})

router.delete('/admin/size-guides/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid size guide.' })
  const guide = await SizeGuide.findByIdAndDelete(req.params.id)
  if (!guide) return res.status(404).json({ message: 'Size guide not found.' })
  res.json({ deleted: true })
})

router.get('/admin/analytics', async (req, res) => {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const weekStart = new Date(today)
  weekStart.setDate(today.getDate() - 6)
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const revenueFilter = { status: { $nin: ['cancelled', 'rejected'] }, $or: [{ paymentStatus: 'paid' }, { paymentMethod: 'cod', status: 'delivered' }] }
  const [allOrders, todayOrders, weekly, monthly, dailySales, monthlySales, bestSelling, categorySales, statusCounts, lowStock, estimatedProfit, totalCustomers] = await Promise.all([
    Order.countDocuments(),
    Order.countDocuments({ createdAt: { $gte: today } }),
    Order.aggregate([{ $match: { ...revenueFilter, createdAt: { $gte: weekStart } } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
    Order.aggregate([{ $match: { ...revenueFilter, createdAt: { $gte: monthStart } } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
    Order.aggregate([{ $match: { ...revenueFilter, createdAt: { $gte: new Date(today.getTime() - 29 * 86400000) } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } }, total: { $sum: '$total' }, orders: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Order.aggregate([{ $match: { ...revenueFilter, createdAt: { $gte: new Date(now.getFullYear(), now.getMonth() - 11, 1) } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'Asia/Kolkata' } }, total: { $sum: '$total' } } }, { $sort: { _id: 1 } }]),
    Order.aggregate([{ $match: { status: { $nin: ['cancelled', 'rejected'] } } }, { $unwind: '$items' }, { $group: { _id: '$items.product', name: { $first: '$items.name' }, units: { $sum: '$items.quantity' } } }, { $sort: { units: -1 } }, { $limit: 5 }]),
    Order.aggregate([{ $match: { status: { $nin: ['cancelled', 'rejected'] } } }, { $unwind: '$items' }, { $group: { _id: '$items.category', units: { $sum: '$items.quantity' }, revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } } } }, { $sort: { revenue: -1 } }]),
    Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Product.countDocuments({ active: true, $expr: { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 5] }] } }),
    Order.aggregate([
      { $match: revenueFilter },
      { $unwind: '$items' },
      { $group: {
        _id: '$_id',
        productRevenue: { $first: { $subtract: ['$total', { $ifNull: ['$deliveryCharges', 0] }] } },
        productCost: { $sum: { $multiply: [{ $ifNull: ['$items.costPrice', 0] }, '$items.quantity'] } },
      } },
      { $group: { _id: null, value: { $sum: { $subtract: ['$productRevenue', '$productCost'] } } } },
    ]),
    User.countDocuments({ role: 'customer' }),
  ])
  const revenueTotals = await Order.aggregate([
    { $match: revenueFilter },
    { $group: { _id: null, todayRevenue: { $sum: { $cond: [{ $gte: ['$createdAt', today] }, '$total', 0] } }, orderCount: { $sum: 1 }, allRevenue: { $sum: '$total' } } },
  ])
  const status = Object.fromEntries(statusCounts.map((entry) => [entry._id, entry.count]))
  const totals = revenueTotals[0] || { todayRevenue: 0, orderCount: 0, allRevenue: 0 }
  res.json({
    metrics: {
      todayOrders, todayRevenue: totals.todayRevenue, weeklyRevenue: weekly[0]?.total || 0,
      monthlyRevenue: monthly[0]?.total || 0, totalRevenue: totals.allRevenue, totalOrders: allOrders,
      totalCustomers,
      pendingOrders: status.pending || 0, confirmedOrders: status.confirmed || 0, deliveredOrders: status.delivered || 0,
      cancelledOrders: status.cancelled || 0,
      averageOrderValue: totals.orderCount ? totals.allRevenue / totals.orderCount : 0,
      lowStockProducts: lowStock,
      estimatedGrossProfit: estimatedProfit[0]?.value || 0,
    },
    dailySales, monthlySales, bestSelling, categorySales, statusDistribution: status,
  })
})

router.get('/admin/inventory/low-stock', async (req, res) => {
  const products = await Product.find({ active: true, $expr: { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 5] }] } }).sort({ stock: 1 }).lean()
  res.json({ products })
})

router.get('/admin/inventory/movements', async (req, res) => {
  const movements = await StockMovement.find().populate('product', 'name sku').populate('changedBy', 'name').sort({ createdAt: -1 }).limit(200).lean()
  res.json({ movements })
})

router.post('/admin/inventory/adjust', async (req, res) => {
  const parsed = z.object({
    product: z.string().refine(mongoose.isValidObjectId),
    size: z.string().trim().max(20).optional().default(''),
    color: z.string().trim().max(40).optional().default(''),
    delta: z.number().int().min(-10000).max(10000).refine((value) => value !== 0),
    reason: z.string().trim().min(3).max(300),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Provide a product, non-zero stock change, and reason.' })
  const product = await Product.findById(parsed.data.product)
  if (!product) return res.status(404).json({ message: 'Product not found.' })
  if (product.stockByVariant?.length && (!parsed.data.size || !parsed.data.color)) return res.status(400).json({ message: 'Choose a size and colour for this product stock adjustment.' })
  const item = { product: product._id, name: product.name, size: parsed.data.size, color: parsed.data.color, quantity: Math.abs(parsed.data.delta) }
  const updated = await changeProductStock(item, parsed.data.delta, parsed.data.delta < 0)
  if (!updated) return res.status(409).json({ message: 'The stock adjustment could not be applied.' })
  await StockMovement.create({ product: product._id, size: item.size, color: item.color, delta: parsed.data.delta, reason: parsed.data.reason, changedBy: req.user._id })
  const current = await Product.findById(product._id).lean()
  res.json({ product: current })
})

router.get('/admin/coupons', async (req, res) => {
  const coupons = await Coupon.find().sort({ createdAt: -1 }).lean()
  res.json({ coupons })
})

router.post('/admin/coupons', async (req, res) => {
  const parsed = couponSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Check the coupon details.' })
  if (parsed.data.discountType === 'percentage' && parsed.data.discountValue > 100) return res.status(400).json({ message: 'Percentage discounts cannot exceed 100%.' })
  try {
    const coupon = await Coupon.create({ ...parsed.data, products: parsed.data.products })
    res.status(201).json({ coupon })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'That coupon code already exists.' })
    throw error
  }
})

router.patch('/admin/coupons/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid coupon.' })
  const parsed = couponSchema.partial().safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Check the coupon details.' })
  const existing = await Coupon.findById(req.params.id)
  if (!existing) return res.status(404).json({ message: 'Coupon not found.' })
  if ((parsed.data.discountType || existing.discountType) === 'percentage' && (parsed.data.discountValue ?? existing.discountValue) > 100) return res.status(400).json({ message: 'Percentage discounts cannot exceed 100%.' })
  const coupon = await Coupon.findByIdAndUpdate(req.params.id, parsed.data, { returnDocument: 'after', runValidators: true })
  if (!coupon) return res.status(404).json({ message: 'Coupon not found.' })
  res.json({ coupon })
})

router.delete('/admin/coupons/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid coupon.' })
  const coupon = await Coupon.findByIdAndDelete(req.params.id)
  if (!coupon) return res.status(404).json({ message: 'Coupon not found.' })
  res.json({ deleted: true })
})

router.get('/admin/returns', async (req, res) => {
  const requests = await ReturnRequest.find().populate('user', 'name email mobile').populate('order', 'orderNumber customer total paymentMethod items').populate('exchangeProduct', 'name images price').sort({ createdAt: -1 }).limit(200).lean()
  res.json({ requests })
})

router.patch('/admin/returns/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid return request.' })
  const parsed = z.object({
    status: z.enum(['approved', 'rejected', 'processing', 'completed']).optional(),
    rejectionReason: z.string().trim().max(500).optional(),
    refundStatus: z.enum(['not_applicable', 'pending', 'processing', 'refunded']).optional(),
    refundReference: z.string().trim().max(100).optional(),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Check the return update details.' })
  if (!parsed.data.status && !parsed.data.refundStatus) return res.status(400).json({ message: 'Choose a return or refund update.' })
  const request = await ReturnRequest.findById(req.params.id)
  if (!request) return res.status(404).json({ message: 'Return request not found.' })
  const transitions = { requested: ['approved', 'rejected'], approved: ['processing'], processing: ['completed'], rejected: [], completed: [] }
  if (parsed.data.status && !transitions[request.status]?.includes(parsed.data.status)) return res.status(409).json({ message: 'This return request cannot move to that status.' })
  if (parsed.data.status === 'rejected' && (parsed.data.rejectionReason || '').length < 3) return res.status(400).json({ message: 'A rejection reason is required.' })
  const effectiveStatus = parsed.data.status || request.status
  if (parsed.data.refundStatus && request.requestType !== 'return') return res.status(400).json({ message: 'Refund updates only apply to return requests.' })
  if (parsed.data.refundStatus === 'refunded' && !['processing', 'completed'].includes(effectiveStatus)) return res.status(409).json({ message: 'Process the return before recording a completed refund.' })
  if (parsed.data.refundStatus === 'refunded' && !parsed.data.refundReference) return res.status(400).json({ message: 'Enter the completed refund reference before marking it refunded.' })
  if (request.refundStatus === 'refunded' && parsed.data.refundStatus && parsed.data.refundStatus !== 'refunded') return res.status(409).json({ message: 'A completed refund cannot be changed.' })
  if (parsed.data.status) {
    request.status = parsed.data.status
    request.rejectionReason = parsed.data.rejectionReason || ''
    request.history.push({ status: parsed.data.status, note: parsed.data.rejectionReason || 'Updated by administrator' })
  }
  if (parsed.data.refundStatus) request.refundStatus = parsed.data.refundStatus
  if (parsed.data.refundReference) request.refundReference = parsed.data.refundReference
  await request.save()
  if (parsed.data.status) await notifyUser(request.user, 'return_updated', 'Return or exchange updated', `Your return or exchange request is now ${request.status}.`, '/orders')
  res.json({ request })
})

router.get('/admin/reviews', async (req, res) => {
  const reviews = await ProductReview.find().populate('user', 'name email').populate('product', 'name').sort({ createdAt: -1 }).limit(300).lean()
  res.json({ reviews })
})

router.patch('/admin/reviews/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid review.' })
  const parsed = z.object({ approved: z.boolean() }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Choose whether to approve or hide this review.' })
  const review = await ProductReview.findByIdAndUpdate(req.params.id, { approved: parsed.data.approved }, { returnDocument: 'after' })
  if (!review) return res.status(404).json({ message: 'Review not found.' })
  res.json({ review })
})

router.get('/admin/offers', async (req, res) => {
  const offers = await Offer.find().sort({ startsAt: -1 }).lean()
  res.json({ offers })
})

router.post('/admin/offers', async (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(100), description: z.string().max(500).optional().default(''), startsAt: z.string().datetime(), endsAt: z.string().datetime(), products: z.array(z.string().refine(mongoose.isValidObjectId)).optional().default([]), categories: z.array(z.string().trim().max(60)).optional().default([]), active: z.boolean().optional().default(true) }).safeParse(req.body)
  if (!parsed.success || new Date(parsed.data.endsAt) <= new Date(parsed.data.startsAt)) return res.status(400).json({ message: 'Provide valid offer dates and details.' })
  const offer = await Offer.create(parsed.data)
  res.status(201).json({ offer })
})

router.patch('/admin/offers/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid offer.' })
  const parsed = z.object({ name: z.string().trim().min(2).max(100).optional(), description: z.string().max(500).optional(), startsAt: z.string().datetime().optional(), endsAt: z.string().datetime().optional(), products: z.array(z.string().refine(mongoose.isValidObjectId)).optional(), categories: z.array(z.string().trim().max(60)).optional(), active: z.boolean().optional() }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Check the offer details.' })
  const offer = await Offer.findByIdAndUpdate(req.params.id, parsed.data, { returnDocument: 'after', runValidators: true })
  if (!offer) return res.status(404).json({ message: 'Offer not found.' })
  res.json({ offer })
})

router.delete('/admin/offers/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid offer.' })
  const offer = await Offer.findByIdAndDelete(req.params.id)
  if (!offer) return res.status(404).json({ message: 'Offer not found.' })
  res.json({ deleted: true })
})

router.get('/admin/newsletter', async (req, res) => {
  const subscribers = await NewsletterSubscriber.find({ active: true }).select('email createdAt').sort({ createdAt: -1 }).limit(1000).lean()
  res.json({ subscribers })
})

router.get('/admin/orders/:id/invoice', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order.' })
  const order = await Order.findById(req.params.id).lean()
  if (!order) return res.status(404).json({ message: 'Order not found.' })
  sendInvoice(order, res)
})

router.post('/admin/cloudinary-signature', (req, res) => {
  const { cloudName, apiKey, apiSecret } = config.cloudinary
  if (!cloudName || !apiKey || !apiSecret) return res.status(503).json({ message: 'Cloudinary image uploads are not configured.' })
  const timestamp = Math.floor(Date.now() / 1000)
  const folder = 'unique-collection/products'
  const signature = cloudinary.utils.api_sign_request({ timestamp, folder }, apiSecret)
  res.json({ cloudName, apiKey, timestamp, folder, signature })
})

router.get('/admin/orders', async (req, res) => {
  const orders = await Order.find().sort({ createdAt: -1 }).limit(200).lean()
  res.json({ orders })
})

router.post('/admin/orders/:id/refund', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order.' })
  const parsed = refundOrderSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Provide a refund reason between 3 and 500 characters.' })
  if (!config.razorpayKeyId || !config.razorpayKeySecret) return res.status(503).json({ message: 'Razorpay refunds are not configured.' })
  const order = await Order.findById(req.params.id)
  if (!order) return res.status(404).json({ message: 'Order not found.' })
  if (order.paymentMethod !== 'razorpay' || order.paymentStatus !== 'paid' || !order.razorpayPaymentId) return res.status(409).json({ message: 'Only captured Razorpay payments can be refunded here.' })
  if (order.status === 'delivered') return res.status(409).json({ message: 'Use the customer return request workflow for a delivered order.' })
  if (order.inventoryReservationInProgress) return res.status(409).json({ message: 'Payment inventory reconciliation is still in progress.' })
  if (order.razorpayRefundStatus === 'pending' || order.razorpayRefundStatus === 'processed') return res.status(409).json({ message: 'A refund is already pending or has been processed for this order.' })
  const lockedOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      status: order.status,
      paymentStatus: 'paid',
      razorpayPaymentId: order.razorpayPaymentId,
      razorpayRefundStatus: { $in: ['', 'failed'] },
      inventoryReservationInProgress: false,
    },
    { $set: { razorpayRefundStatus: 'pending', razorpayRefundReason: parsed.data.reason } },
    { returnDocument: 'after' },
  )
  if (!lockedOrder) return res.status(409).json({ message: 'This order or its refund status changed. Refresh and try again.' })
  const gateway = new Razorpay({ key_id: config.razorpayKeyId, key_secret: config.razorpayKeySecret })
  let refund
  try {
    refund = await gateway.payments.refund(lockedOrder.razorpayPaymentId, {
      amount: Math.round(lockedOrder.total * 100),
      notes: { orderNumber: lockedOrder.orderNumber, reason: parsed.data.reason },
    })
  } catch (error) {
    console.error(`Razorpay did not confirm the refund request for ${lockedOrder.orderNumber}:`, error)
    return res.status(502).json({ message: 'Razorpay did not confirm the refund request. The order is locked for reconciliation; check the Razorpay dashboard before retrying.' })
  }
  if (
    refund.payment_id !== lockedOrder.razorpayPaymentId
    || refund.amount !== Math.round(lockedOrder.total * 100)
    || !['processed', 'pending', 'failed'].includes(refund.status)
    || typeof refund.id !== 'string'
  ) {
    console.error(`Razorpay returned an unexpected refund result for ${lockedOrder.orderNumber}.`)
    return res.status(502).json({ message: 'Razorpay returned an unexpected refund result. The order is locked for manual reconciliation.' })
  }
  const result = await applyRazorpayRefund(order, refund, parsed.data.reason, req.user._id)
  if (!result) return res.status(409).json({ message: 'Razorpay returned a refund, but the order record could not be updated. Contact support with the refund reference.' })
  if (refund.status === 'failed') return res.status(502).json({ message: 'Razorpay reported that the refund failed. No refund was recorded as complete; review the gateway result before retrying.' })
  res.json({
    order: result.order,
    message: refund.status === 'processed' ? 'Razorpay confirmed the refund.' : 'Razorpay accepted the refund request; it is still pending.',
    ...(result.inventoryWarning ? { inventoryWarning: result.inventoryWarning } : {}),
  })
})

router.post('/admin/orders/:id/refund/reconcile', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order.' })
  const parsed = refundReconciliationSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Enter the refund reference shown in Razorpay.' })
  if (!config.razorpayKeyId || !config.razorpayKeySecret) return res.status(503).json({ message: 'Razorpay refunds are not configured.' })
  const order = await Order.findById(req.params.id)
  if (!order) return res.status(404).json({ message: 'Order not found.' })
  if (order.paymentMethod !== 'razorpay' || order.paymentStatus !== 'paid' || order.razorpayRefundStatus !== 'pending') return res.status(409).json({ message: 'This order does not have a pending Razorpay refund to reconcile.' })
  if (order.razorpayRefundId && order.razorpayRefundId !== parsed.data.refundId) return res.status(409).json({ message: 'The refund reference does not match the one already stored for this order.' })
  const gateway = new Razorpay({ key_id: config.razorpayKeyId, key_secret: config.razorpayKeySecret })
  let refund
  try {
    refund = await gateway.refunds.fetch(parsed.data.refundId)
  } catch (error) {
    console.error(`Could not reconcile Razorpay refund for ${order.orderNumber}:`, error)
    return res.status(502).json({ message: 'Razorpay could not confirm that refund reference. The order remains locked for reconciliation.' })
  }
  if (
    refund.id !== parsed.data.refundId
    || refund.payment_id !== order.razorpayPaymentId
    || refund.amount !== Math.round(order.total * 100)
    || !['processed', 'pending', 'failed'].includes(refund.status)
  ) return res.status(409).json({ message: 'That Razorpay refund does not match this order and amount.' })
  const result = await applyRazorpayRefund(order, refund, order.razorpayRefundReason || 'Administrator reconciliation', req.user._id)
  if (!result) return res.status(409).json({ message: 'The refund state changed during reconciliation. Refresh the order and try again.' })
  if (refund.status === 'failed') return res.status(502).json({ message: 'Razorpay confirmed that this refund failed. Review the gateway before retrying.' })
  res.json({
    order: result.order,
    message: refund.status === 'processed' ? 'Razorpay confirmed the refund.' : 'Razorpay confirms the refund is still pending.',
    ...(result.inventoryWarning ? { inventoryWarning: result.inventoryWarning } : {}),
  })
})

router.post('/admin/orders/:id/approve', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order.' })
  const order = await Order.findById(req.params.id)
  if (!order) return res.status(404).json({ message: 'Order not found.' })
  if (order.status !== 'pending') return res.status(409).json({ message: 'Only pending orders can be approved.' })
  if (order.inventoryReservationInProgress) return res.status(409).json({ message: 'Payment inventory reconciliation is still in progress.' })
  if (order.paymentMethod === 'razorpay' && order.paymentStatus !== 'paid') return res.status(409).json({ message: 'Verify online payment before approving this order.' })

  let reservedHere = false
  if (!order.inventoryReserved) {
    if (!(await reserveStock(order.items))) return res.status(409).json({ message: 'There is not enough stock to approve this order.' })
    reservedHere = true
  }
  const confirmed = await Order.findOneAndUpdate(
    { _id: order._id, status: 'pending' },
    { $set: { status: 'confirmed', confirmedAt: new Date(), inventoryReserved: true, inventoryIssue: '' }, $push: { statusHistory: { status: 'confirmed', note: 'Order approved by administrator' } } },
    { returnDocument: 'after', runValidators: true },
  )
  if (!confirmed) {
    if (reservedHere) await releaseStock(order.items)
    return res.status(409).json({ message: 'This order has already been processed.' })
  }
  await notifyUser(order.user, 'order_confirmed', 'Order confirmed', `Order ${order.orderNumber} is confirmed and being prepared.`, `/orders?order=${order._id}`)
  res.json({ order: confirmed })
})

router.post('/admin/orders/:id/reject', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order.' })
  const parsed = rejectionSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: 'Please provide a rejection reason (3–500 characters).' })
  const order = await Order.findById(req.params.id)
  if (!order) return res.status(404).json({ message: 'Order not found.' })
  if (order.status !== 'pending') return res.status(409).json({ message: 'Only pending orders can be rejected.' })
  if (order.paymentStatus === 'paid' || order.inventoryReservationInProgress) return res.status(409).json({ message: 'This order has an online payment. Refund it before rejecting the order.' })
  const rejected = await Order.findOneAndUpdate(
    { _id: order._id, status: 'pending' },
    { $set: { status: 'rejected', rejectedAt: new Date(), rejectionReason: parsed.data.reason }, $push: { statusHistory: { status: 'rejected', note: parsed.data.reason } } },
    { returnDocument: 'after', runValidators: true },
  )
  if (!rejected) return res.status(409).json({ message: 'This order has already been processed.' })
  if (order.inventoryReserved) {
    await releaseStock(order.items, order._id, req.user._id, 'Rejected order stock released')
    rejected.inventoryReserved = false
    await rejected.save()
  }
  await releaseOrderCoupon(order)
  await notifyUser(order.user, 'order_rejected', 'Order update', `Order ${order.orderNumber} was rejected. Reason: ${parsed.data.reason}`, `/orders?order=${order._id}`)
  res.json({ order: rejected })
})

router.patch('/admin/orders/:id', async (req, res) => {
  const transitions = {
    confirmed: ['processing', 'cancelled'],
    processing: ['shipped', 'cancelled'],
    shipped: ['out_for_delivery'],
    out_for_delivery: ['delivered'],
  }
  if (!Object.values(transitions).flat().includes(req.body.status)) return res.status(400).json({ message: 'That order status is not valid.' })
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order.' })
  const order = await Order.findById(req.params.id)
  if (!order) return res.status(404).json({ message: 'Order not found.' })
  if (!transitions[order.status]?.includes(req.body.status)) return res.status(409).json({ message: 'This order cannot move to that status.' })
  if (order.inventoryReservationInProgress) return res.status(409).json({ message: 'Payment inventory reconciliation is still in progress.' })
  if (req.body.status === 'cancelled' && (order.paymentStatus === 'paid' || order.inventoryReservationInProgress)) return res.status(409).json({ message: 'Refund the online payment before cancelling this order.' })
  const changes = { status: req.body.status }
  if (req.body.status === 'delivered') changes.deliveredAt = new Date()
  if (req.body.status === 'cancelled' && order.inventoryReserved) changes.inventoryReserved = false
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: order.status },
    { $set: changes, $push: { statusHistory: { status: req.body.status, note: `Order status updated to ${req.body.status.replaceAll('_', ' ')}`, changedAt: new Date() } } },
    { returnDocument: 'after', runValidators: true },
  )
  if (!updated) return res.status(409).json({ message: 'This order has already been updated.' })
  if (req.body.status === 'cancelled' && order.inventoryReserved) await releaseStock(order.items, order._id, req.user._id, 'Administrator cancelled order')
  if (req.body.status === 'cancelled') await releaseOrderCoupon(order)
  await notifyUser(order.user, 'order_status', 'Order status updated', `Order ${order.orderNumber} is now ${req.body.status.replaceAll('_', ' ')}.`, `/orders?order=${order._id}`)
  let loyaltyWarning = ''
  if (req.body.status === 'delivered') {
    try { await awardLoyaltyForDeliveredOrder(updated) }
    catch (error) {
      console.error(`Could not award loyalty for delivered order ${updated.orderNumber}:`, error)
      loyaltyWarning = 'Delivery was recorded, but reward points need an administrator retry.'
    }
  }
  res.json({ order: updated, ...(loyaltyWarning ? { loyaltyWarning } : {}) })
})

router.post('/admin/orders/:id/reward-points', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order.' })
  const order = await Order.findById(req.params.id)
  if (!order) return res.status(404).json({ message: 'Order not found.' })
  if (order.status !== 'delivered') return res.status(409).json({ message: 'Reward points are only processed for delivered orders.' })
  const rewards = await awardLoyaltyForDeliveredOrder(order)
  res.json({ rewards })
})

router.get('/admin/products', async (req, res) => {
  const products = await Product.find().sort({ createdAt: -1 }).lean()
  res.json({ products })
})

router.post('/admin/products', async (req, res) => {
  const parsed = productSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Please check the product details.' })
  const validation = validateProductVariants(parsed.data)
  if (validation) return res.status(400).json({ message: validation })
  try {
    const data = { ...parsed.data, slug: slugify(parsed.data.name) }
    if (data.stockByVariant) data.stock = data.stockByVariant.reduce((sum, item) => sum + item.stock, 0)
    const product = await Product.create(data)
    res.status(201).json({ product })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'A product with that SKU or URL already exists.' })
    throw error
  }
})

router.patch('/admin/products/:id', async (req, res) => {
  const parsed = productSchema.partial().safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Please check the product details.' })
  const changes = { ...parsed.data }
  const existing = await Product.findById(req.params.id)
  if (!existing) return res.status(404).json({ message: 'Product not found.' })
  if (existing.stockByVariant?.length && Object.hasOwn(changes, 'stock') && !Object.hasOwn(changes, 'stockByVariant')) {
    return res.status(400).json({ message: 'Adjust size and colour stock variants instead of changing aggregate stock.' })
  }
  const validation = validateProductVariants(changes, existing)
  if (validation) return res.status(400).json({ message: validation })
  if (changes.stockByVariant) changes.stock = changes.stockByVariant.reduce((sum, item) => sum + item.stock, 0)
  if (changes.name) changes.slug = slugify(changes.name)
  try {
    const product = await Product.findByIdAndUpdate(req.params.id, changes, { returnDocument: 'after', runValidators: true })
    if (!product) return res.status(404).json({ message: 'Product not found.' })
    res.json({ product })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'A product with that SKU or URL already exists.' })
    throw error
  }
})

router.delete('/admin/products/:id', async (req, res) => {
  const product = await Product.findByIdAndDelete(req.params.id)
  if (!product) return res.status(404).json({ message: 'Product not found.' })
  res.json({ deleted: true })
})

router.get('/admin/customers', async (req, res) => {
  const search = String(req.query.q || '').trim().slice(0, 100)
  const filter = { role: 'customer' }
  if (search) {
    const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const matcher = new RegExp(safeSearch, 'i')
    filter.$or = [{ name: matcher }, { email: matcher }, { mobile: matcher }]
  }
  const customers = await User.find(filter).select('name email mobile profileImage addresses referralCode referredBy createdAt').sort({ createdAt: -1 }).limit(500).lean()
  const orders = await Order.find({ user: { $in: customers.map((customer) => customer._id) } })
    .select('user orderNumber status paymentStatus paymentMethod createdAt total items')
    .sort({ createdAt: -1 })
    .lean()
  const history = new Map()
  for (const order of orders) {
    const key = order.user.toString()
    history.set(key, [...(history.get(key) || []), order])
  }
  for (const customer of customers) {
    customer.orders = history.get(customer._id.toString()) || []
    customer.totalPurchases = customer.orders.reduce((sum, order) => {
      const revenueRecognized = !['cancelled', 'rejected'].includes(order.status) && (order.paymentStatus === 'paid' || (order.paymentMethod === 'cod' && order.status === 'delivered'))
      return revenueRecognized ? sum + order.total : sum
    }, 0)
  }
  res.json({ customers })
})

const productSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  price: z.number().nonnegative(),
  originalPrice: z.number().nonnegative(),
  description: z.string().trim().min(5).max(2000),
  images: z.array(z.string().url()).min(1).max(10),
  sizes: z.array(z.string().trim().min(1).max(20)).min(1).max(20),
  colors: z.array(z.string().trim().min(1).max(40)).min(1).max(20),
  stock: z.number().int().nonnegative(),
  stockByVariant: z.array(z.object({
    size: z.string().trim().min(1).max(20),
    color: z.string().trim().min(1).max(40),
    stock: z.number().int().nonnegative(),
  })).max(400).optional(),
  lowStockThreshold: z.number().int().nonnegative().max(100000).optional(),
  costPrice: z.number().nonnegative().optional(),
  sku: z.string().trim().min(2).max(40),
  featured: z.boolean().optional().default(false),
  isNewArrival: z.boolean().optional().default(false),
  isBestSeller: z.boolean().optional().default(false),
  isSample: z.boolean().optional().default(false),
  badge: z.string().max(30).optional().default(''),
  active: z.boolean().optional().default(true),
})

function validateProductVariants(changes, existing = null) {
  const variants = changes.stockByVariant || existing?.stockByVariant || []
  if (!variants.length) return ''
  const sizes = changes.sizes || existing?.sizes || []
  const colors = changes.colors || existing?.colors || []
  const seen = new Set()
  for (const variant of variants) {
    if (!sizes.includes(variant.size) || !colors.includes(variant.color)) return 'Every stock variant must use a size and colour listed for this product.'
    const key = `${variant.size}:${variant.color}`
    if (seen.has(key)) return 'Each size and colour combination can only be listed once.'
    seen.add(key)
  }
  return ''
}

function slugify(value) {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

export default router
