import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoSanitize from 'express-mongo-sanitize';
import rateLimit from 'express-rate-limit';
import { connectDatabase } from './config/db.js';
import apiRoutes from './routes/index.js';

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET missing. Copy server/.env.example to server/.env and set a secret.');
const app = express();
const serverRoot = path.dirname(fileURLToPath(import.meta.url));
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((url) => url.trim());
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(cookieParser());
app.use(mongoSanitize());
app.use((req, res, next) => {
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (isMutation && req.cookies.shopmate_token && !req.headers.authorization && !allowedOrigins.includes(req.get('origin'))) {
    return res.status(403).json({ message: 'Request origin is not allowed.' });
  }
  next();
});
app.use('/uploads', express.static(path.join(serverRoot, 'uploads'), { fallthrough: false, maxAge: '1d' }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use('/api', apiRoutes);
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.status ? err.message : 'Something went wrong. Please try again.' });
});

const port = Number(process.env.PORT) || 5000;
try {
  await connectDatabase();
  app.listen(port, () => console.log(`Shopmate API listening on http://localhost:${port}`));
} catch (error) {
  console.error('Unable to start Shopmate API:', error.message);
  process.exitCode = 1;
}
