import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const addressFields = {
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  line1: { type: String, required: true, trim: true },
  line2: { type: String, trim: true, default: '' },
  city: { type: String, required: true, trim: true },
  state: { type: String, required: true, trim: true },
  postalCode: { type: String, required: true, trim: true },
  country: { type: String, default: 'India', trim: true },
  isDefault: { type: Boolean, default: false }
};

const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  phone: { type: String, default: '' },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  verified: { type: Boolean, default: false },
  blocked: { type: Boolean, default: false },
  active: { type: Boolean, default: true }
}, { timestamps: true });

const addressSchema = new Schema({ user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true }, ...addressFields }, { timestamps: true });
const categorySchema = new Schema({ name: { type: String, required: true, trim: true }, slug: { type: String, required: true, unique: true, lowercase: true }, description: { type: String, default: '' }, image: { type: String, default: '' }, active: { type: Boolean, default: true } }, { timestamps: true });
const productSchema = new Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true },
  description: { type: String, default: '' },
  category: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
  price: { type: Number, required: true, min: 0 },
  compareAtPrice: { type: Number, default: 0, min: 0 },
  stock: { type: Number, required: true, min: 0, default: 0 },
  images: [{ type: String }],
  tags: [{ type: String }],
  featured: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
  averageRating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 }
}, { timestamps: true });
productSchema.index({ name: 'text', description: 'text', tags: 'text' });

const cartSchema = new Schema({ user: { type: Schema.Types.ObjectId, ref: 'User', unique: true, required: true }, items: [{ product: { type: Schema.Types.ObjectId, ref: 'Product' }, quantity: { type: Number, min: 1, default: 1 } }] }, { timestamps: true });
const wishlistSchema = new Schema({ user: { type: Schema.Types.ObjectId, ref: 'User', unique: true, required: true }, products: [{ type: Schema.Types.ObjectId, ref: 'Product' }] }, { timestamps: true });
const couponSchema = new Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  description: { type: String, default: '' },
  type: { type: String, enum: ['percent', 'fixed'], default: 'percent' },
  value: { type: Number, required: true, min: 0 },
  minOrder: { type: Number, default: 0, min: 0 },
  maxDiscount: { type: Number, default: 0, min: 0 },
  usageLimit: { type: Number, default: 0 },
  usedCount: { type: Number, default: 0 },
  expiresAt: { type: Date },
  active: { type: Boolean, default: true }
}, { timestamps: true });
const orderSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  items: [{ product: { type: Schema.Types.ObjectId, ref: 'Product' }, name: String, image: String, price: Number, quantity: Number }],
  address: addressFields,
  subtotal: Number,
  shipping: Number,
  discount: Number,
  total: Number,
  couponCode: String,
  paymentMethod: { type: String, enum: ['cod', 'razorpay'], required: true },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
  razorpayOrderId: String,
  razorpayPaymentId: String,
  status: { type: String, enum: ['pending', 'confirmed', 'shipped', 'delivered', 'cancelling', 'cancelled'], default: 'pending', index: true },
  shippingNote: { type: String, default: '' },
  cancelledAt: Date
}, { timestamps: true });
const reviewSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  order: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
  rating: { type: Number, min: 1, max: 5, required: true },
  title: { type: String, default: '' },
  comment: { type: String, default: '' },
  approved: { type: Boolean, default: true }
}, { timestamps: true });
reviewSchema.index({ user: 1, product: 1 }, { unique: true });
const otpSchema = new Schema({
  email: { type: String, required: true, lowercase: true, index: true },
  purpose: { type: String, enum: ['register', 'reset'], required: true },
  hash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
  lastSentAt: { type: Date, required: true }
}, { timestamps: true });
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
otpSchema.index({ email: 1, purpose: 1 }, { unique: true });
const settingSchema = new Schema({
  key: { type: String, unique: true, default: 'store' },
  storeName: { type: String, default: 'Shopmate' },
  promoText: { type: String, default: 'Thoughtful finds for everyday living.' },
  shippingCharge: { type: Number, default: 49 },
  freeShippingThreshold: { type: Number, default: 999 },
  banners: [{ title: String, subtitle: String, image: String, link: String }]
}, { timestamps: true });

export const User = model('User', userSchema);
export const Address = model('Address', addressSchema);
export const Category = model('Category', categorySchema);
export const Product = model('Product', productSchema);
export const Cart = model('Cart', cartSchema);
export const Wishlist = model('Wishlist', wishlistSchema);
export const Coupon = model('Coupon', couponSchema);
export const Order = model('Order', orderSchema);
export const Review = model('Review', reviewSchema);
export const OTPVerification = model('OTPVerification', otpSchema);
export const Setting = model('Setting', settingSchema);
