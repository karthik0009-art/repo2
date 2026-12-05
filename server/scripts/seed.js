import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import { Category, Coupon, Product, Setting } from '../models/index.js';

const groups = [
  { name: 'Home & Living', slug: 'home-living', description: 'Comforts for your everyday spaces.' },
  { name: 'Accessories', slug: 'accessories', description: 'Small details, big personality.' },
  { name: 'Kitchen', slug: 'kitchen', description: 'Useful things made beautifully.' },
  { name: 'Wellness', slug: 'wellness', description: 'A little more calm in your day.' }
];
const samples = [
  ['Linen Cushion Cover', 'home-living', 799, 1199, 28, true, 'A soft, textural linen blend that brings an easy warmth to your favourite corner.'],
  ['Ribbed Ceramic Mug', 'kitchen', 449, 599, 42, true, 'A tactile stoneware mug for slow mornings and second cups of tea.'],
  ['Everyday Canvas Tote', 'accessories', 599, 799, 35, true, 'A sturdy cotton canvas carryall with room for all the little essentials.'],
  ['Amber Glass Candle', 'wellness', 899, 1199, 18, true, 'A hand-poured soy candle with warm cedar and citrus notes.'],
  ['Woven Storage Basket', 'home-living', 1099, 1499, 16, true, 'Natural woven storage for blankets, toys, or the things without a home.'],
  ['Olive Oil Dispenser', 'kitchen', 699, 899, 24, false, 'A clean-pouring glass bottle that looks at home on your counter.'],
  ['Daily Journal', 'accessories', 549, 699, 55, false, 'An undated, lay-flat journal for thoughts, lists, and good ideas.'],
  ['Cotton Hand Towel Set', 'home-living', 649, 899, 30, false, 'Two quick-drying cotton towels with a simple woven border.'],
  ['Botanical Bath Soak', 'wellness', 399, 549, 21, false, 'A mineral-rich wind-down ritual with lavender and eucalyptus.'],
  ['Acacia Serving Board', 'kitchen', 999, 1399, 12, true, 'A beautiful, durable board for everyday slicing and weekend hosting.'],
  ['Minimal Hoop Earrings', 'accessories', 749, 999, 19, false, 'Lightweight, polished hoops designed to go with everything.'],
  ['Reed Diffuser Set', 'wellness', 849, 1099, 14, false, 'A gentle, flame-free fragrance for a fresh and welcoming home.'],
  ['Striped Cotton Throw', 'home-living', 1599, 2199, 9, true, 'A breathable cotton throw for the sofa, the bed, or an afternoon nap.'],
  ['Pour-over Coffee Dripper', 'kitchen', 799, 999, 17, false, 'A simple ceramic dripper that makes a better morning cup.']
];

try {
  await connectDatabase();
  const categories = {};
  for (const group of groups) categories[group.slug] = await Category.findOneAndUpdate({ slug: group.slug }, group, { upsert: true, new: true, setDefaultsOnInsert: true });
  for (let i = 0; i < samples.length; i += 1) {
    const [name, groupSlug, price, compareAtPrice, stock, featured, description] = samples[i];
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    await Product.findOneAndUpdate(
      { slug },
      { name, slug, category: categories[groupSlug]._id, price, compareAtPrice, stock, featured, description, images: [`https://picsum.photos/seed/shopmate-${i + 1}/900/1100`], tags: [groupSlug] },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }
  await Coupon.findOneAndUpdate({ code: 'WELCOME10' }, { code: 'WELCOME10', description: '10% off orders over ₹500', type: 'percent', value: 10, minOrder: 500, maxDiscount: 500, active: true }, { upsert: true, new: true, setDefaultsOnInsert: true });
  await Setting.findOneAndUpdate({ key: 'store' }, { key: 'store', storeName: 'Shopmate', promoText: 'Thoughtful finds for everyday living.', shippingCharge: 49, freeShippingThreshold: 999, banners: [{ title: 'Good things, every day', subtitle: 'Thoughtfully selected essentials for home and life.', image: 'https://picsum.photos/seed/shopmate-banner/1800/900', link: '/shop' }] }, { upsert: true, new: true, setDefaultsOnInsert: true });
  console.log('Seeded 4 categories, 14 products, WELCOME10, and store settings.');
} finally {
  await mongoose.disconnect();
}
