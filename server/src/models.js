import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  sku: { type: String, trim: true, uppercase: true, maxlength: 40 },
  seedKey: { type: String, trim: true, maxlength: 80 },
  category: { type: String, required: true, trim: true, maxlength: 60 },
  price: { type: Number, required: true, min: 0 },
  originalPrice: { type: Number, required: true, min: 0 },
  costPrice: { type: Number, default: 0, min: 0 },
  description: { type: String, required: true, maxlength: 2000 },
  images: { type: [String], default: [] },
  sizes: { type: [String], default: ['S', 'M', 'L', 'XL', 'XXL'] },
  colors: { type: [String], default: [] },
  stock: { type: Number, default: 0, min: 0 },
  stockByVariant: [{
    size: { type: String, required: true },
    color: { type: String, required: true },
    stock: { type: Number, required: true, min: 0 },
  }],
  lowStockThreshold: { type: Number, default: 5, min: 0 },
  badge: { type: String, default: '', maxlength: 30 },
  featured: { type: Boolean, default: false },
  isNewArrival: { type: Boolean, default: false },
  isBestSeller: { type: Boolean, default: false },
  isSample: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
}, { timestamps: true })
productSchema.index({ name: 'text', category: 'text', description: 'text' })
productSchema.index({ sku: 1 }, { unique: true, sparse: true })
productSchema.index({ seedKey: 1 }, { unique: true, sparse: true })

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  mobile: { type: String, trim: true, default: '', maxlength: 16 },
  profileImage: { type: String, trim: true, default: '' },
  addresses: [{
    label: { type: String, trim: true, default: 'Home', maxlength: 30 },
    fullName: { type: String, required: true, trim: true, maxlength: 100 },
    mobile: { type: String, required: true, trim: true, maxlength: 16 },
    house: { type: String, required: true, trim: true, maxlength: 120 },
    street: { type: String, trim: true, default: '', maxlength: 160 },
    area: { type: String, trim: true, default: '', maxlength: 160 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    state: { type: String, required: true, trim: true, maxlength: 100 },
    pincode: { type: String, required: true, match: /^[0-9]{6}$/ },
    isDefault: { type: Boolean, default: false },
  }],
  wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
  referralCode: { type: String, unique: true, sparse: true, uppercase: true },
  referredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  loyaltyPoints: { type: Number, default: 0, min: 0 },
  password: { type: String, required: true, minlength: 8, select: false },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  passwordResetTokenHash: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },
}, { timestamps: true })
userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return
  this.password = await bcrypt.hash(this.password, 12)
})
userSchema.methods.comparePassword = function comparePassword(password) {
  return bcrypt.compare(password, this.password)
}

const orderItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  name: { type: String, required: true },
  image: { type: String, default: '' },
  price: { type: Number, required: true, min: 0 },
  quantity: { type: Number, required: true, min: 1 },
  size: { type: String, required: true },
  color: { type: String, required: true },
  category: { type: String, default: '' },
  costPrice: { type: Number, default: 0, min: 0 },
}, { _id: false })

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  customer: {
    name: { type: String, required: true },
    mobile: { type: String, required: true },
    whatsapp: { type: String, required: true },
    address: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true },
    notes: { type: String, default: '' },
  },
  items: { type: [orderItemSchema], required: true },
  subtotal: { type: Number, required: true, min: 0 },
  discount: { type: Number, default: 0, min: 0 },
  couponCode: { type: String, default: '' },
  deliveryCharges: { type: Number, default: 0, min: 0 },
  total: { type: Number, required: true, min: 0 },
  paymentMethod: { type: String, enum: ['cod', 'upi', 'razorpay', 'whatsapp'], required: true },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
  idempotencyKey: { type: String, trim: true, maxlength: 100, unique: true, sparse: true },
  inventoryReserved: { type: Boolean, default: false },
  inventoryReservationInProgress: { type: Boolean, default: false },
  inventoryIssue: { type: String, default: '' },
  razorpayOrderId: { type: String, default: '' },
  razorpayOrderCreatingAt: { type: Date, default: null },
  razorpayPaymentId: { type: String, default: '' },
  razorpayRefundId: { type: String, default: '' },
  razorpayRefundStatus: { type: String, enum: ['', 'pending', 'processed', 'failed'], default: '' },
  razorpayRefundReason: { type: String, default: '', maxlength: 500 },
  duplicatePaymentId: { type: String, default: '' },
  duplicatePaymentRefundId: { type: String, default: '' },
  duplicatePaymentRefundStatus: { type: String, enum: ['', 'pending', 'processed', 'failed'], default: '' },
  status: { type: String, enum: ['pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'rejected'], default: 'pending' },
  confirmedAt: { type: Date, default: null },
  deliveredAt: { type: Date, default: null },
  rejectedAt: { type: Date, default: null },
  rejectionReason: { type: String, default: '', maxlength: 500 },
  estimatedDeliveryAt: { type: Date, default: null },
  statusHistory: [{
    status: { type: String, required: true },
    note: { type: String, default: '' },
    changedAt: { type: Date, default: Date.now },
  }],
}, { timestamps: true })
orderSchema.index({ user: 1, createdAt: -1 })

const newsletterSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  active: { type: Boolean, default: true },
  unsubscribeToken: { type: String, unique: true, sparse: true },
}, { timestamps: true })

const couponSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 40 },
  discountType: { type: String, enum: ['percentage', 'fixed'], required: true },
  discountValue: { type: Number, required: true, min: 0 },
  minimumOrder: { type: Number, default: 0, min: 0 },
  validUntil: { type: Date, default: null },
  usageLimit: { type: Number, default: 0, min: 0 },
  usedCount: { type: Number, default: 0, min: 0 },
  usedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  categories: [{ type: String, trim: true }],
  products: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
  active: { type: Boolean, default: true },
}, { timestamps: true })

const stockMovementSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  size: { type: String, default: '' },
  color: { type: String, default: '' },
  delta: { type: Number, required: true },
  reason: { type: String, required: true, maxlength: 300 },
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true })

const returnRequestSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
  orderItemIndex: { type: Number, required: true, min: 0 },
  requestType: { type: String, enum: ['return', 'exchange'], required: true },
  quantity: { type: Number, required: true, min: 1 },
  reason: { type: String, required: true, maxlength: 120 },
  description: { type: String, default: '', maxlength: 1000 },
  imageUrls: [{ type: String, maxlength: 2048 }],
  status: { type: String, enum: ['requested', 'approved', 'rejected', 'processing', 'completed'], default: 'requested' },
  rejectionReason: { type: String, default: '', maxlength: 500 },
  refundStatus: { type: String, enum: ['not_applicable', 'pending', 'processing', 'refunded'], default: 'pending' },
  refundReference: { type: String, default: '', maxlength: 100 },
  exchangeProduct: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
  exchangeSize: { type: String, default: '' },
  history: [{ status: String, note: String, changedAt: { type: Date, default: Date.now } }],
}, { timestamps: true })
returnRequestSchema.index({ order: 1, orderItemIndex: 1, user: 1 }, { unique: true })

const productReviewSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  title: { type: String, trim: true, maxlength: 100, default: '' },
  body: { type: String, required: true, trim: true, minlength: 5, maxlength: 2000 },
  approved: { type: Boolean, default: false },
}, { timestamps: true })
productReviewSchema.index({ user: 1, order: 1, product: 1 }, { unique: true })

const notificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, required: true, maxlength: 40 },
  title: { type: String, required: true, maxlength: 120 },
  message: { type: String, required: true, maxlength: 500 },
  link: { type: String, default: '', maxlength: 300 },
  readAt: { type: Date, default: null },
}, { timestamps: true })
notificationSchema.index({ user: 1, createdAt: -1 })

const offerSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, default: '', maxlength: 500 },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  products: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
  categories: [{ type: String, trim: true }],
  active: { type: Boolean, default: true },
}, { timestamps: true })

const bannerSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  subtitle: { type: String, trim: true, default: '', maxlength: 240 },
  image: { type: String, required: true, trim: true, maxlength: 2048 },
  buttonText: { type: String, trim: true, default: '', maxlength: 40 },
  targetPath: { type: String, required: true, trim: true, maxlength: 300 },
  sortOrder: { type: Number, default: 0, min: 0 },
  active: { type: Boolean, default: true },
}, { timestamps: true })

const deliveryPolicySchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'default' },
  standardCharge: { type: Number, required: true, min: 0, default: 0 },
  freeDeliveryThreshold: { type: Number, required: true, min: 0, default: 0 },
  policyText: { type: String, trim: true, default: '', maxlength: 500 },
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true })

const sizeGuideSchema = new mongoose.Schema({
  category: { type: String, required: true, unique: true, trim: true },
  measurements: [{ size: String, chestCm: Number, waistCm: Number, hipCm: Number, heightCm: Number }],
}, { timestamps: true })

const qrCampaignSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  slug: { type: String, required: true, unique: true, lowercase: true },
  type: { type: String, enum: ['website', 'product', 'category', 'offer'], required: true },
  targetPath: { type: String, required: true, maxlength: 300 },
  active: { type: Boolean, default: true },
}, { timestamps: true })

const qrScanSchema = new mongoose.Schema({
  campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'QrCampaign', required: true },
  day: { type: String, required: true },
  visitorHash: { type: String, required: true },
}, { timestamps: true })
qrScanSchema.index({ campaign: 1, day: 1, visitorHash: 1 }, { unique: true })

const loyaltyTransactionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
  points: { type: Number, required: true },
  reason: { type: String, required: true, maxlength: 200 },
  idempotencyKey: { type: String, required: true, unique: true, maxlength: 200 },
}, { timestamps: true })

export const Product = mongoose.model('Product', productSchema)
export const User = mongoose.model('User', userSchema)
export const Order = mongoose.model('Order', orderSchema)
export const NewsletterSubscriber = mongoose.model('NewsletterSubscriber', newsletterSchema)
export const Coupon = mongoose.model('Coupon', couponSchema)
export const StockMovement = mongoose.model('StockMovement', stockMovementSchema)
export const ReturnRequest = mongoose.model('ReturnRequest', returnRequestSchema)
export const ProductReview = mongoose.model('ProductReview', productReviewSchema)
export const Notification = mongoose.model('Notification', notificationSchema)
export const Offer = mongoose.model('Offer', offerSchema)
export const Banner = mongoose.model('Banner', bannerSchema)
export const DeliveryPolicy = mongoose.model('DeliveryPolicy', deliveryPolicySchema)
export const SizeGuide = mongoose.model('SizeGuide', sizeGuideSchema)
export const QrCampaign = mongoose.model('QrCampaign', qrCampaignSchema)
export const QrScan = mongoose.model('QrScan', qrScanSchema)
export const LoyaltyTransaction = mongoose.model('LoyaltyTransaction', loyaltyTransactionSchema)
