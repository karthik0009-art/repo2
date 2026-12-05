import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import { User } from '../models/index.js';

try {
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD === 'change-this-before-use') {
    throw new Error('Set ADMIN_EMAIL and a unique ADMIN_PASSWORD in server/.env before seeding an administrator.');
  }
  await connectDatabase();
  const email = process.env.ADMIN_EMAIL.toLowerCase();
  const password = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
  const user = await User.findOneAndUpdate(
    { email },
    { $setOnInsert: { name: process.env.ADMIN_NAME || 'Shopmate Admin', email, phone: process.env.ADMIN_PHONE || '', password, role: 'admin', verified: true, active: true } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  if (user.role !== 'admin') throw new Error('That email is already registered as a customer; refusing to promote it.');
  console.log(`Administrator ready: ${email}`);
} finally {
  await mongoose.disconnect();
}
