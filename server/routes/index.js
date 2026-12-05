import { Router } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import Razorpay from 'razorpay';
import { body, validationResult } from 'express-validator';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { Address, Cart, Category, Coupon, Order, OTPVerification, Product, Review, Setting, User, Wishlist } from '../models/index.js';

const router = Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
  next();
};
const slugify = (text) => text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cleanUser = (user) => ({ id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role, verified: user.verified });
const getSettings = async () => (await Setting.findOne({ key: 'store' }).lean()) || { storeName: 'Shopmate', promoText: 'Thoughtful finds for everyday living.', shippingCharge: 49, freeShippingThreshold: 999, banners: [] };
const otpHash = (code) => crypto.createHash('sha256').update(code).digest('hex');
const safeEqual = (a, b) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};
const issueOtp = async (email, purpose) => {
  if ((!process.env.EMAIL_USER || !process.env.EMAIL_APP_PASSWORD) && process.env.NODE_ENV === 'production') {
    throw Object.assign(new Error('Email delivery is not configured. Please contact the store administrator.'), { status: 503 });
  }
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  const now = new Date();
  const update = { hash: otpHash(code), expiresAt: new Date(now.getTime() + 5 * 60_000), attempts: 0, lastSentAt: now };
  let record = await OTPVerification.findOneAndUpdate(
    { email, purpose, lastSentAt: { $lte: new Date(now.getTime() - 60_000) } },
    { $set: update },
    { new: true }
  );
  if (!record) {
    try { record = await OTPVerification.create({ email, purpose, ...update }); }
    catch (error) {
      if (error.code === 11000) throw Object.assign(new Error('Please wait 60 seconds before requesting another code.'), { status: 429 });
      throw error;
    }
  }
  try {
    if (process.env.EMAIL_USER && process.env.EMAIL_APP_PASSWORD) {
      const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_APP_PASSWORD.replace(/\s/g, '') } });
      await transporter.sendMail({ from: process.env.EMAIL_USER, to: email, subject: 'Your Shopmate verification code', text: `Your Shopmate code is ${code}. It expires in 5 minutes.` });
    } else {
      console.log(`[Shopmate development OTP] ${email} (${purpose}): ${code}`);
    }
  } catch (error) {
    await OTPVerification.deleteOne({ _id: record._id, hash: otpHash(code) });
    throw error;
  }
};
const verifyOtp = async (email, purpose, code) => {
  const record = await OTPVerification.findOneAndUpdate(
    { email, purpose, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } },
    { $inc: { attempts: 1 } },
    { new: true }
  ).select('+hash');
  if (!record) throw Object.assign(new Error('That code is invalid or expired.'), { status: 400 });
  if (!safeEqual(record.hash, otpHash(String(code)))) {
    throw Object.assign(new Error('That code is invalid or expired.'), { status: 400 });
  }
  await OTPVerification.deleteOne({ _id: record._id });
};
const signIn = (user, res, rememberMe = false) => {
  const token = jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES || '7d' });
  res.cookie('shopmate_token', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax', ...(rememberMe ? { maxAge: 7 * 24 * 60 * 60 * 1000 } : {}) });
  return token;
};
const couponDiscount = async (code, subtotal) => {
  if (!code) return { coupon: null, discount: 0 };
  const coupon = await Coupon.findOne({ code: String(code).toUpperCase(), active: true });
  if (!coupon || (coupon.expiresAt && coupon.expiresAt < new Date()) || (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) || subtotal < coupon.minOrder) {
    throw Object.assign(new Error('This coupon is not valid for your order.'), { status: 400 });
  }
  const discount = Math.min(coupon.type === 'percent' ? subtotal * coupon.value / 100 : coupon.value, coupon.maxDiscount || Infinity, subtotal);
  return { coupon, discount: Math.round(discount * 100) / 100 };
};
const restoreStock = async (order) => {
  for (const item of order.items) await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } });
};
const cancelOrder = async (order, extraUpdates = {}) => {
  const previousStatus = order.status;
  const staged = await Order.findOneAndUpdate(
    { _id: order._id, status: previousStatus },
    { $set: { status: 'cancelling', ...extraUpdates } },
    { new: true }
  );
  if (!staged) throw Object.assign(new Error('This order has changed. Refresh and try again.'), { status: 409 });
  try {
    if (staged.paymentStatus === 'paid') {
      if (staged.paymentMethod !== 'razorpay' || !staged.razorpayPaymentId || !process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
        throw Object.assign(new Error('Unable to refund this payment automatically. Please contact store support.'), { status: 503 });
      }
      const gateway = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
      await gateway.payments.refund(staged.razorpayPaymentId, { amount: Math.round(staged.total * 100) });
      staged.paymentStatus = 'refunded';
    }
    staged.status = 'cancelled';
    staged.cancelledAt = new Date();
    await staged.save();
    await restoreStock(staged);
    return staged;
  } catch (error) {
    await Order.updateOne({ _id: staged._id, status: 'cancelling' }, { $set: { status: previousStatus } });
    throw error;
  }
};
const uploadDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${path.extname(file.originalname).toLowerCase()}`)
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype))
});

router.get('/health', (_req, res) => res.json({ status: 'ok', service: 'shopmate-api' }));

router.post('/auth/register', [
  body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2–80 characters.'),
  body('email').isEmail().normalizeEmail().withMessage('Enter a valid email address.'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters.').bail().custom((value) => Buffer.byteLength(value, 'utf8') <= 72).withMessage('Password must be no more than 72 bytes.'),
  body('phone').optional().trim().isLength({ max: 30 })
], validate, wrap(async (req, res) => {
  const { name, email, password, phone = '' } = req.body;
  if (await User.exists({ email })) return res.status(409).json({ message: 'An account with this email already exists.' });
  const user = await User.create({ name, email, phone, password: await bcrypt.hash(password, 12) });
  try { await issueOtp(email, 'register'); }
  catch (error) { await user.deleteOne(); throw error; }
  res.status(201).json({ message: 'A verification code has been sent to your email.', email });
}));

router.post('/auth/verify-otp', [body('email').isEmail().normalizeEmail(), body('code').isLength({ min: 6, max: 6 })], validate, wrap(async (req, res) => {
  const email = req.body.email.toLowerCase();
  await verifyOtp(email, 'register', req.body.code);
  const user = await User.findOneAndUpdate({ email }, { verified: true }, { new: true });
  if (!user) return res.status(404).json({ message: 'Account not found.' });
  const token = signIn(user, res);
  res.json({ user: cleanUser(user), token });
}));

router.post('/auth/resend-otp', [body('email').isEmail().normalizeEmail()], validate, wrap(async (req, res) => {
  const email = req.body.email.toLowerCase();
  const user = await User.findOne({ email });
  if (!user || user.verified) return res.status(404).json({ message: 'No unverified account was found for that email.' });
  await issueOtp(email, 'register');
  res.json({ message: 'A new verification code has been sent.' });
}));

router.post('/auth/login', [body('email').isEmail().normalizeEmail(), body('password').notEmpty()], validate, wrap(async (req, res) => {
  const user = await User.findOne({ email: req.body.email.toLowerCase() }).select('+password');
  if (!user || !(await bcrypt.compare(req.body.password, user.password))) return res.status(401).json({ message: 'Email or password is incorrect.' });
  if (!user.verified) return res.status(403).json({ message: 'Please verify your email before logging in.' });
  if (user.blocked || !user.active) return res.status(403).json({ message: 'This account has been disabled.' });
  const token = signIn(user, res, Boolean(req.body.rememberMe));
  res.json({ user: cleanUser(user), token });
}));

router.post('/auth/logout', (_req, res) => {
  res.clearCookie('shopmate_token', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax' });
  res.json({ message: 'Signed out.' });
});
router.get('/auth/me', requireAuth, (req, res) => res.json({ user: cleanUser(req.user) }));
router.post('/auth/forgot-password', [body('email').isEmail().normalizeEmail()], validate, wrap(async (req, res) => {
  const email = req.body.email.toLowerCase();
  const user = await User.findOne({ email, verified: true });
  if (user) await issueOtp(email, 'reset');
  res.json({ message: 'If an account exists for that email, a reset code has been sent.' });
}));
router.post('/auth/reset-password', [body('email').isEmail().normalizeEmail(), body('code').isLength({ min: 6, max: 6 }), body('password').isLength({ min: 8 }).bail().custom((value) => Buffer.byteLength(value, 'utf8') <= 72).withMessage('Password must be no more than 72 bytes.')], validate, wrap(async (req, res) => {
  const email = req.body.email.toLowerCase();
  await verifyOtp(email, 'reset', req.body.code);
  const user = await User.findOne({ email, verified: true });
  if (!user) return res.status(400).json({ message: 'Unable to reset password for this account.' });
  user.password = await bcrypt.hash(req.body.password, 12);
  await user.save();
  res.json({ message: 'Password updated. You can now log in.' });
}));

router.get('/settings', wrap(async (_req, res) => res.json(await getSettings())));
router.get('/categories', wrap(async (_req, res) => res.json(await Category.find({ active: true }).sort({ name: 1 }).lean())));
router.get('/products/home', wrap(async (_req, res) => {
  const [featured, newest, categories] = await Promise.all([
    Product.find({ active: true, featured: true }).populate('category', 'name slug').limit(8).lean(),
    Product.find({ active: true }).populate('category', 'name slug').sort({ createdAt: -1 }).limit(8).lean(),
    Category.find({ active: true }).sort({ name: 1 }).limit(8).lean()
  ]);
  res.json({ featured, newest, categories });
}));
router.get('/products', wrap(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));
  const filter = { active: true };
  if (req.query.q) filter.$text = { $search: String(req.query.q).slice(0, 100) };
  if (req.query.category) {
    const category = await Category.findOne({ $or: [{ slug: req.query.category }, ...(String(req.query.category).match(/^[0-9a-f]{24}$/i) ? [{ _id: req.query.category }] : [])], active: true }).select('_id');
    if (!category) return res.json({ products: [], page, pages: 0, total: 0 });
    filter.category = category._id;
  }
  const min = Number(req.query.min);
  const max = Number(req.query.max);
  if (Number.isFinite(min) || Number.isFinite(max)) filter.price = { ...(Number.isFinite(min) ? { $gte: min } : {}), ...(Number.isFinite(max) ? { $lte: max } : {}) };
  const sorts = { newest: { createdAt: -1 }, price_asc: { price: 1 }, price_desc: { price: -1 }, rating: { averageRating: -1 } };
  const [products, total] = await Promise.all([
    Product.find(filter).populate('category', 'name slug').sort(sorts[req.query.sort] || { createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter)
  ]);
  res.json({ products, page, pages: Math.ceil(total / limit), total });
}));
router.get('/products/:idOrSlug', wrap(async (req, res) => {
  const value = req.params.idOrSlug;
  const product = await Product.findOne({ active: true, $or: [{ slug: value }, ...(value.match(/^[0-9a-f]{24}$/i) ? [{ _id: value }] : [])] }).populate('category', 'name slug').lean();
  if (!product) return res.status(404).json({ message: 'Product not found.' });
  res.json(product);
}));
router.get('/products/:id/reviews', wrap(async (req, res) => {
  const product = await Product.findOne({ $or: [{ slug: req.params.id }, ...(req.params.id.match(/^[0-9a-f]{24}$/i) ? [{ _id: req.params.id }] : [])] }).select('_id');
  if (!product) return res.status(404).json({ message: 'Product not found.' });
  res.json(await Review.find({ product: product._id, approved: true }).populate('user', 'name').sort({ createdAt: -1 }).lean());
}));

router.put('/users/profile', requireAuth, [body('name').optional().trim().isLength({ min: 2, max: 80 }), body('phone').optional().trim().isLength({ max: 30 })], validate, wrap(async (req, res) => {
  if (req.body.name !== undefined) req.user.name = req.body.name;
  if (req.body.phone !== undefined) req.user.phone = req.body.phone;
  await req.user.save();
  res.json({ user: cleanUser(req.user) });
}));
router.put('/users/password', requireAuth, [body('currentPassword').notEmpty(), body('newPassword').isLength({ min: 8 }).bail().custom((value) => Buffer.byteLength(value, 'utf8') <= 72).withMessage('Password must be no more than 72 bytes.')], validate, wrap(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await bcrypt.compare(req.body.currentPassword, user.password))) return res.status(400).json({ message: 'Current password is incorrect.' });
  user.password = await bcrypt.hash(req.body.newPassword, 12);
  await user.save();
  res.json({ message: 'Password updated.' });
}));
router.get('/users/addresses', requireAuth, wrap(async (req, res) => res.json(await Address.find({ user: req.user._id }).sort({ isDefault: -1, createdAt: -1 }).lean())));
router.post('/users/addresses', requireAuth, wrap(async (req, res) => {
  const fields = ['name', 'phone', 'line1', 'line2', 'city', 'state', 'postalCode', 'country', 'isDefault'];
  for (const key of ['name', 'phone', 'line1', 'city', 'state', 'postalCode']) if (!String(req.body[key] || '').trim()) return res.status(400).json({ message: `${key} is required.` });
  if (req.body.isDefault) await Address.updateMany({ user: req.user._id }, { isDefault: false });
  const address = await Address.create({ user: req.user._id, ...Object.fromEntries(fields.filter((key) => req.body[key] !== undefined).map((key) => [key, req.body[key]])) });
  res.status(201).json(address);
}));
router.put('/users/addresses/:id', requireAuth, wrap(async (req, res) => {
  const allowedFields = ['name', 'phone', 'line1', 'line2', 'city', 'state', 'postalCode', 'country', 'isDefault'];
  const updates = Object.fromEntries(allowedFields.filter((key) => req.body[key] !== undefined).map((key) => [key, req.body[key]]));
  if (req.body.isDefault) await Address.updateMany({ user: req.user._id }, { isDefault: false });
  const address = await Address.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { $set: updates }, { new: true, runValidators: true });
  if (!address) return res.status(404).json({ message: 'Address not found.' });
  res.json(address);
}));
router.delete('/users/addresses/:id', requireAuth, wrap(async (req, res) => {
  const address = await Address.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!address) return res.status(404).json({ message: 'Address not found.' });
  res.json({ message: 'Address deleted.' });
}));
router.get('/users/cart', requireAuth, wrap(async (req, res) => {
  const cart = await Cart.findOne({ user: req.user._id }).populate({ path: 'items.product', match: { active: true }, populate: { path: 'category', select: 'name slug' } }).lean();
  res.json(cart?.items.filter((item) => item.product) || []);
}));
router.put('/users/cart', requireAuth, wrap(async (req, res) => {
  if (!Array.isArray(req.body.items) || req.body.items.length > 100) return res.status(400).json({ message: 'Cart items must be a list of up to 100 products.' });
  const normalized = [];
  for (const entry of req.body.items) {
    const productId = String(entry.product || entry.productId || '');
    const quantity = Math.floor(Number(entry.quantity));
    if (!/^[0-9a-f]{24}$/i.test(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) return res.status(400).json({ message: 'Cart contains an invalid product or quantity.' });
    const product = await Product.findOne({ _id: productId, active: true }).select('_id stock');
    if (!product) return res.status(400).json({ message: 'A product in your cart is no longer available.' });
    if (product.stock < 1) return res.status(409).json({ message: 'A product in your cart is out of stock.' });
    normalized.push({ product: product._id, quantity: Math.min(quantity, product.stock) });
  }
  const cart = await Cart.findOneAndUpdate({ user: req.user._id }, { items: normalized }, { upsert: true, new: true, setDefaultsOnInsert: true }).populate('items.product');
  res.json(cart.items);
}));
router.get('/users/wishlist', requireAuth, wrap(async (req, res) => {
  const wishlist = await Wishlist.findOne({ user: req.user._id }).populate({ path: 'products', match: { active: true }, populate: { path: 'category', select: 'name slug' } }).lean();
  res.json(wishlist?.products || []);
}));
router.post('/users/wishlist/:productId', requireAuth, wrap(async (req, res) => {
  const product = await Product.findOne({ _id: req.params.productId, active: true });
  if (!product) return res.status(404).json({ message: 'Product not found.' });
  const wishlist = await Wishlist.findOneAndUpdate(
    { user: req.user._id },
    [{ $set: { products: { $cond: [{ $in: [product._id, { $ifNull: ['$products', []] }] }, { $filter: { input: { $ifNull: ['$products', []] }, as: 'id', cond: { $ne: ['$$id', product._id] } } }, { $concatArrays: [{ $ifNull: ['$products', []] }, [product._id]] }] } } }],
    { upsert: true, new: true }
  );
  res.json({ products: wishlist.products, saved: wishlist.products.some((id) => id.toString() === product._id.toString()) });
}));

router.post('/coupons/validate', requireAuth, wrap(async (req, res) => {
  const { coupon, discount } = await couponDiscount(req.body.code, Math.max(0, Number(req.body.subtotal) || 0));
  res.json({ code: coupon.code, discount });
}));
router.post('/orders/preview', requireAuth, wrap(async (req, res) => {
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  const totals = await calculateOrder(items, req.body.couponCode);
  res.json(totals);
}));
async function calculateOrder(items, couponCode) {
  if (!items.length || items.length > 100) throw Object.assign(new Error('Your cart is empty or invalid.'), { status: 400 });
  let subtotal = 0;
  const snapshots = [];
  for (const entry of items) {
    const productId = String(entry.product || entry.productId || '');
    const quantity = Math.floor(Number(entry.quantity));
    if (!/^[0-9a-f]{24}$/i.test(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw Object.assign(new Error('Your cart contains an invalid product or quantity.'), { status: 400 });
    const product = await Product.findOne({ _id: productId, active: true }).select('name price stock images');
    if (!product || product.stock < quantity) throw Object.assign(new Error(`${product?.name || 'A product'} is out of stock or has insufficient stock.`), { status: 409 });
    subtotal += product.price * quantity;
    snapshots.push({ product: product._id, name: product.name, image: product.images[0] || '', price: product.price, quantity });
  }
  const { coupon, discount } = await couponDiscount(couponCode, subtotal);
  const settings = await getSettings();
  const shipping = subtotal - discount >= settings.freeShippingThreshold ? 0 : settings.shippingCharge;
  return { items: snapshots, subtotal, discount, shipping, total: Math.max(0, subtotal - discount + shipping), coupon };
}
router.post('/orders', requireAuth, wrap(async (req, res) => {
  const { items, subtotal, discount, shipping, total, coupon } = await calculateOrder(req.body.items, req.body.couponCode);
  const method = req.body.paymentMethod;
  if (!['cod', 'razorpay'].includes(method)) return res.status(400).json({ message: 'Choose cash on delivery or Razorpay.' });
  const address = req.body.address;
  for (const key of ['name', 'phone', 'line1', 'city', 'state', 'postalCode']) if (!String(address?.[key] || '').trim()) return res.status(400).json({ message: `Delivery address ${key} is required.` });
  if (method === 'razorpay' && (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET)) return res.status(503).json({ message: 'Online payment is not configured. Please choose cash on delivery.' });
  const reserved = [];
  let couponReserved = false;
  let createdOrder;
  try {
    for (const item of items) {
      const result = await Product.updateOne({ _id: item.product, active: true, stock: { $gte: item.quantity } }, { $inc: { stock: -item.quantity } });
      if (!result.modifiedCount) throw Object.assign(new Error(`${item.name} just sold out. Please update your cart.`), { status: 409 });
      reserved.push(item);
    }
    let razorpayOrderId;
    if (method === 'razorpay') {
      const gateway = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
      const paymentOrder = await gateway.orders.create({ amount: Math.round(total * 100), currency: 'INR', receipt: `shopmate-${Date.now()}` });
      razorpayOrderId = paymentOrder.id;
    }
    if (coupon) {
      const result = await Coupon.updateOne(
        { _id: coupon._id, active: true, $or: [{ usageLimit: 0 }, { $expr: { $lt: ['$usedCount', '$usageLimit'] } }] },
        { $inc: { usedCount: 1 } }
      );
      if (!result.modifiedCount) throw Object.assign(new Error('This coupon has reached its usage limit.'), { status: 409 });
      couponReserved = true;
    }
    createdOrder = await Order.create({ user: req.user._id, items, address, subtotal, discount, shipping, total, couponCode: coupon?.code || '', paymentMethod: method, ...(razorpayOrderId ? { razorpayOrderId } : {}) });
    await Cart.updateOne({ user: req.user._id }, { $set: { items: [] } });
    res.status(201).json({ order: createdOrder, ...(razorpayOrderId ? { razorpayKeyId: process.env.RAZORPAY_KEY_ID } : {}) });
  } catch (error) {
    if (createdOrder) await Order.deleteOne({ _id: createdOrder._id });
    if (couponReserved) await Coupon.updateOne({ _id: coupon._id, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
    for (const item of reserved) await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } });
    throw error;
  }
}));
router.post('/orders/:id/verify-payment', requireAuth, wrap(async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
  if (!order || order.paymentMethod !== 'razorpay' || !order.razorpayOrderId) return res.status(404).json({ message: 'Payment order not found.' });
  const { razorpay_payment_id: paymentId, razorpay_order_id: orderId, razorpay_signature: signature } = req.body;
  if (orderId !== order.razorpayOrderId || !paymentId || !signature) return res.status(400).json({ message: 'Payment details are invalid.' });
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');
  if (!safeEqual(expected, signature)) {
    return res.status(400).json({ message: 'Payment verification failed.' });
  }
  const paid = await Order.findOneAndUpdate(
    { _id: order._id, status: 'pending', paymentStatus: 'pending' },
    { status: 'confirmed', paymentStatus: 'paid', razorpayPaymentId: paymentId },
    { new: true }
  );
  if (paid) return res.json({ order: paid });
  const current = await Order.findById(order._id);
  if (current?.paymentStatus === 'paid' && current.razorpayPaymentId === paymentId) return res.json({ order: current });
  res.status(409).json({ message: 'This order is no longer awaiting payment.' });
}));
router.get('/orders/mine', requireAuth, wrap(async (req, res) => res.json(await Order.find({ user: req.user._id }).sort({ createdAt: -1 }).lean())));
router.get('/orders/:id', requireAuth, wrap(async (req, res) => {
  const filter = { _id: req.params.id, ...(req.user.role === 'admin' ? {} : { user: req.user._id }) };
  const order = await Order.findOne(filter).populate('user', 'name email').lean();
  if (!order) return res.status(404).json({ message: 'Order not found.' });
  res.json(order);
}));
router.post('/orders/:id/cancel', requireAuth, wrap(async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
  if (!order) return res.status(404).json({ message: 'Order not found.' });
  if (!['pending', 'confirmed'].includes(order.status)) return res.status(400).json({ message: 'This order can no longer be cancelled.' });
  res.json(await cancelOrder(order));
}));
router.post('/products/:id/reviews', requireAuth, [body('rating').isInt({ min: 1, max: 5 }), body('comment').optional().trim().isLength({ max: 2000 })], validate, wrap(async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, active: true });
  if (!product) return res.status(404).json({ message: 'Product not found.' });
  const order = await Order.findOne({ user: req.user._id, status: 'delivered', 'items.product': product._id });
  if (!order) return res.status(403).json({ message: 'Reviews are available after a verified purchase is delivered.' });
  const review = await Review.create({ user: req.user._id, product: product._id, order: order._id, rating: Number(req.body.rating), title: String(req.body.title || '').slice(0, 120), comment: req.body.comment || '' });
  const [stats] = await Review.aggregate([{ $match: { product: product._id, approved: true } }, { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } }]);
  await Product.updateOne({ _id: product._id }, { averageRating: stats?.average || 0, reviewCount: stats?.count || 0 });
  res.status(201).json(review);
}));

router.use('/admin', requireAuth, requireAdmin);
router.get('/admin/stats', wrap(async (_req, res) => {
  const start = new Date();
  start.setMonth(start.getMonth() - 11, 1);
  const [users, products, orders, revenue, statuses, lowStock, recentOrders, monthly] = await Promise.all([
    User.countDocuments({ role: 'customer', active: true }), Product.countDocuments({ active: true }), Order.countDocuments(),
    Order.aggregate([{ $match: { paymentStatus: 'paid', status: { $ne: 'cancelled' } } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
    Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Product.find({ active: true, stock: { $lte: 5 } }).select('name stock').sort({ stock: 1 }).limit(8).lean(),
    Order.find().populate('user', 'name email').sort({ createdAt: -1 }).limit(8).lean(),
    Order.aggregate([{ $match: { createdAt: { $gte: start }, paymentStatus: 'paid', status: { $ne: 'cancelled' } } }, { $group: { _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } }, revenue: { $sum: '$total' }, orders: { $sum: 1 } } }, { $sort: { '_id.year': 1, '_id.month': 1 } }])
  ]);
  res.json({ users, products, orders, revenue: revenue[0]?.total || 0, statuses: Object.fromEntries(statuses.map((item) => [item._id, item.count])), lowStock, recentOrders, monthly });
}));
router.get('/admin/reports/sales.csv', wrap(async (_req, res) => {
  const orders = await Order.find().populate('user', 'name email').sort({ createdAt: -1 }).lean();
  const csvCell = (value) => {
    let text = String(value ?? '');
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const csv = ['Order ID,Date,Customer,Email,Status,Payment,Total', ...orders.map((order) => [order._id, order.createdAt.toISOString(), order.user?.name, order.user?.email, order.status, order.paymentMethod, order.total].map(csvCell).join(','))].join('\r\n');
  res.type('text/csv').attachment('shopmate-sales.csv').send(csv);
}));
router.post('/admin/upload', upload.array('images', 8), wrap(async (req, res) => {
  if (!req.files?.length) return res.status(400).json({ message: 'Choose at least one image to upload.' });
  res.status(201).json({ images: req.files.map((file) => `/uploads/${file.filename}`) });
}));
router.get('/admin/products', wrap(async (req, res) => {
  const query = escapeRegex(String(req.query.q || '').slice(0, 80));
  const filter = query ? { $or: [{ name: { $regex: query, $options: 'i' } }, { slug: { $regex: query, $options: 'i' } }] } : {};
  res.json(await Product.find(filter).populate('category', 'name').sort({ createdAt: -1 }).limit(300).lean());
}));
router.post('/admin/products', wrap(async (req, res) => {
  const { name, description = '', category, price, compareAtPrice = 0, stock = 0, images = [], tags = [], featured = false, active = true } = req.body;
  if (!name || !category || !Number.isFinite(Number(price)) || Number(price) < 0 || !Array.isArray(images)) return res.status(400).json({ message: 'Name, category, valid price, and image list are required.' });
  const slugBase = slugify(name);
  let slug = slugBase;
  for (let n = 2; await Product.exists({ slug }); n += 1) slug = `${slugBase}-${n}`;
  const product = await Product.create({ name, slug, description, category, price: Number(price), compareAtPrice: Number(compareAtPrice) || 0, stock: Math.max(0, Number(stock) || 0), images, tags, featured, active });
  res.status(201).json(product);
}));
router.put('/admin/products/:id', wrap(async (req, res) => {
  const updates = { ...req.body };
  delete updates.slug;
  delete updates._id;
  if (updates.price !== undefined) updates.price = Number(updates.price);
  if (updates.stock !== undefined) updates.stock = Math.max(0, Number(updates.stock));
  const product = await Product.findById(req.params.id);
  if (!product) return res.status(404).json({ message: 'Product not found.' });
  if (updates.name && updates.name !== product.name) {
    const base = slugify(updates.name);
    let slug = base;
    for (let n = 2; await Product.exists({ slug, _id: { $ne: product._id } }); n += 1) slug = `${base}-${n}`;
    product.slug = slug;
  }
  product.set(updates);
  await product.save();
  res.json(product);
}));
router.delete('/admin/products/:id', wrap(async (req, res) => {
  const product = await Product.findByIdAndUpdate(req.params.id, { active: false }, { new: true });
  if (!product) return res.status(404).json({ message: 'Product not found.' });
  res.json({ message: 'Product archived.' });
}));
router.get('/admin/categories', wrap(async (_req, res) => res.json(await Category.find().sort({ name: 1 }).lean())));
router.post('/admin/categories', wrap(async (req, res) => {
  if (!String(req.body.name || '').trim()) return res.status(400).json({ message: 'Category name is required.' });
  const slug = slugify(req.body.slug || req.body.name);
  const category = await Category.create({ name: req.body.name, slug, description: req.body.description || '', image: req.body.image || '' });
  res.status(201).json(category);
}));
router.put('/admin/categories/:id', wrap(async (req, res) => {
  const fields = ['name', 'description', 'image', 'active'];
  const updates = Object.fromEntries(fields.filter((key) => req.body[key] !== undefined).map((key) => [key, req.body[key]]));
  const category = await Category.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true });
  if (!category) return res.status(404).json({ message: 'Category not found.' });
  res.json(category);
}));
router.delete('/admin/categories/:id', wrap(async (req, res) => {
  const inUse = await Product.exists({ category: req.params.id, active: true });
  if (inUse) return res.status(409).json({ message: 'Move or archive this category’s products before deleting it.' });
  const category = await Category.findByIdAndDelete(req.params.id);
  if (!category) return res.status(404).json({ message: 'Category not found.' });
  res.json({ message: 'Category deleted.' });
}));
router.get('/admin/coupons', wrap(async (_req, res) => res.json(await Coupon.find().sort({ createdAt: -1 }).lean())));
router.post('/admin/coupons', wrap(async (req, res) => {
  if (!req.body.code || !Number.isFinite(Number(req.body.value)) || Number(req.body.value) < 0) return res.status(400).json({ message: 'Coupon code and non-negative value are required.' });
  const coupon = await Coupon.create({ ...req.body, code: String(req.body.code).toUpperCase(), value: Number(req.body.value) });
  res.status(201).json(coupon);
}));
router.put('/admin/coupons/:id', wrap(async (req, res) => {
  const updates = { ...req.body };
  delete updates._id;
  const coupon = await Coupon.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true });
  if (!coupon) return res.status(404).json({ message: 'Coupon not found.' });
  res.json(coupon);
}));
router.delete('/admin/coupons/:id', wrap(async (req, res) => {
  const coupon = await Coupon.findByIdAndDelete(req.params.id);
  if (!coupon) return res.status(404).json({ message: 'Coupon not found.' });
  res.json({ message: 'Coupon deleted.' });
}));
router.get('/admin/users', wrap(async (req, res) => {
  const q = escapeRegex(String(req.query.q || '').slice(0, 80));
  const filter = { role: 'customer', ...(q ? { $or: [{ name: { $regex: q, $options: 'i' } }, { email: { $regex: q, $options: 'i' } }] } : {}) };
  res.json(await User.find(filter).select('-password').sort({ createdAt: -1 }).limit(300).lean());
}));
router.patch('/admin/users/:id/block', wrap(async (req, res) => {
  if (req.params.id === req.user._id.toString()) return res.status(400).json({ message: 'You cannot block your own account.' });
  const updates = {};
  if (typeof req.body.blocked === 'boolean') updates.blocked = req.body.blocked;
  if (typeof req.body.active === 'boolean') updates.active = req.body.active;
  if (!Object.keys(updates).length) return res.status(400).json({ message: 'Choose whether to block or activate the customer.' });
  const user = await User.findOneAndUpdate({ _id: req.params.id, role: 'customer' }, { $set: updates }, { new: true }).select('-password');
  if (!user) return res.status(404).json({ message: 'Customer not found.' });
  res.json(user);
}));
router.get('/admin/users/:id/orders', wrap(async (req, res) => res.json(await Order.find({ user: req.params.id }).sort({ createdAt: -1 }).lean())));
router.get('/admin/orders', wrap(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.q) {
    const query = escapeRegex(String(req.query.q).slice(0, 80));
    const matchingUsers = await User.find({ $or: [{ name: { $regex: query, $options: 'i' } }, { email: { $regex: query, $options: 'i' } }] }).select('_id');
    filter.$or = [{ _id: /^[0-9a-f]{24}$/i.test(req.query.q) ? req.query.q : null }, { user: { $in: matchingUsers.map((user) => user._id) } }].filter((entry) => entry._id !== null || entry.user);
  }
  res.json(await Order.find(filter).populate('user', 'name email').sort({ createdAt: -1 }).limit(300).lean());
}));
router.put('/admin/orders/:id', wrap(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) return res.status(404).json({ message: 'Order not found.' });
  const updates = {};
  if (req.body.shippingNote !== undefined) updates.shippingNote = String(req.body.shippingNote).slice(0, 1000);
  if (req.body.address && ['name', 'phone', 'line1', 'line2', 'city', 'state', 'postalCode', 'country'].every((key) => typeof req.body.address[key] === 'string')) {
    const currentAddress = order.address?.toObject ? order.address.toObject() : order.address;
    updates.address = { ...currentAddress, ...req.body.address };
  }
  if (req.body.status) {
    const transitions = { pending: ['confirmed', 'cancelled'], confirmed: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [] };
    if (!transitions[order.status]?.includes(req.body.status)) return res.status(400).json({ message: `Order cannot move from ${order.status} to ${req.body.status}.` });
    if (req.body.status === 'cancelled') return res.json(await cancelOrder(order, updates));
    updates.status = req.body.status;
    if (req.body.status === 'delivered' && order.paymentMethod === 'cod') updates.paymentStatus = 'paid';
  }
  const updated = await Order.findOneAndUpdate({ _id: order._id, status: order.status }, { $set: updates }, { new: true, runValidators: true });
  if (!updated) return res.status(409).json({ message: 'This order has changed. Refresh and try again.' });
  res.json(updated);
}));
router.get('/admin/reviews', wrap(async (_req, res) => res.json(await Review.find().populate('user', 'name email').populate('product', 'name').sort({ createdAt: -1 }).limit(300).lean())));
router.put('/admin/reviews/:id', wrap(async (req, res) => {
  const review = await Review.findByIdAndUpdate(req.params.id, { approved: Boolean(req.body.approved) }, { new: true });
  if (!review) return res.status(404).json({ message: 'Review not found.' });
  const [stats] = await Review.aggregate([{ $match: { product: review.product, approved: true } }, { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } }]);
  await Product.updateOne({ _id: review.product }, { averageRating: stats?.average || 0, reviewCount: stats?.count || 0 });
  res.json(review);
}));
router.delete('/admin/reviews/:id', wrap(async (req, res) => {
  const review = await Review.findByIdAndDelete(req.params.id);
  if (!review) return res.status(404).json({ message: 'Review not found.' });
  const [stats] = await Review.aggregate([{ $match: { product: review.product, approved: true } }, { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } }]);
  await Product.updateOne({ _id: review.product }, { averageRating: stats?.average || 0, reviewCount: stats?.count || 0 });
  res.json({ message: 'Review deleted.' });
}));
router.put('/admin/settings', wrap(async (req, res) => {
  const fields = ['storeName', 'promoText', 'shippingCharge', 'freeShippingThreshold', 'banners'];
  const updates = Object.fromEntries(fields.filter((key) => req.body[key] !== undefined).map((key) => [key, req.body[key]]));
  const settings = await Setting.findOneAndUpdate({ key: 'store' }, { $set: updates }, { upsert: true, new: true, runValidators: true });
  res.json(settings);
}));

router.use((err, _req, res, _next) => {
  console.error(err);
  const status = err.status || (err.name === 'ValidationError' || err.name === 'CastError' ? 400 : err.code === 11000 ? 409 : 500);
  res.status(status).json({ message: status >= 500 ? 'Something went wrong. Please try again.' : err.message });
});

export default router;
