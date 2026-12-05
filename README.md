# Shopmate — Full-Stack MERN E-Commerce

Shopmate is a React 18/Vite storefront and Express/MongoDB API for a small online shop. It includes email-OTP registration and password resets, customer accounts and addresses, product discovery, a persisted cart, wishlist API, coupon-aware checkout, COD and optional Razorpay, verified-purchase reviews, order tracking/cancellation, and an admin workspace.

## Requirements

- Node.js 18 or newer
- MongoDB Community Server or a MongoDB Atlas database
- Gmail with 2-Step Verification and an App Password for email delivery (optional in development)

## Install and configure (Windows PowerShell)

```powershell
npm run install:all
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
```

Set `MONGO_URI` and a long random `JWT_SECRET` in `server\.env`. Create an administrator password before running the admin seed. For Gmail OTP delivery, set `EMAIL_USER` and `EMAIL_APP_PASSWORD`. If SMTP is not configured in development, registration/reset OTPs are printed to the server console; production returns a configuration error rather than logging codes. Razorpay is optional; leave both Razorpay keys empty to use COD.

```powershell
npm run seed
npm run seed:admin
npm run dev
```

The storefront runs at <http://localhost:5173>, the API at <http://localhost:5000>, and its health check is <http://localhost:5000/api/health>. Sign in to the administrator account at <http://localhost:5173/admin/login> using `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

The seed command creates four categories, 14 sample products, the `WELCOME10` coupon (10% off orders of ₹500 or more), and default store settings. Seed imagery uses Picsum/Unsplash URLs and requires an internet connection.

## Environment

`server/.env` supports `PORT`, `NODE_ENV`, `CLIENT_URL` (comma-separated origins), `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES`, `EMAIL_USER`, `EMAIL_APP_PASSWORD`, `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PHONE`, `ADMIN_PASSWORD`, `RAZORPAY_KEY_ID`, and `RAZORPAY_KEY_SECRET`. `client/.env` supports `VITE_API_URL` (defaults to `/api`).

Generate a secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

For production, use HTTPS, set `NODE_ENV=production`, set the exact frontend origin in `CLIENT_URL`, and set the built frontend's `VITE_API_URL` to the API URL before building.

## Available scripts

| Command | Purpose |
| --- | --- |
| `npm run install:all` | Install root, server, and client dependencies |
| `npm run dev` | Run the API and Vite development server together |
| `npm run seed` | Insert sample catalogue, coupon, and store settings |
| `npm run seed:admin` | Create the first admin using `ADMIN_*` values |
| `npm run build` | Create the production frontend in `client/dist` |

## API areas

- **Auth:** `/api/auth/register`, `/verify-otp`, `/resend-otp`, `/login`, `/logout`, `/forgot-password`, `/reset-password`, `/me`
- **Catalogue:** `/api/settings`, `/categories`, `/products`, `/products/home`, `/products/:idOrSlug`, `/products/:id/reviews`
- **Customer:** `/api/users/profile`, `/password`, `/addresses`, `/cart`, `/wishlist`; `/api/orders` and `/api/orders/mine`; `/api/coupons/validate`
- **Admin:** `/api/admin/stats`, `/reports/sales.csv`, `/upload`, and product, category, coupon, user, order, review, and store-settings management routes

Authentication accepts a bearer token and also sets an httpOnly cookie. Passwords and one-time codes are hashed; codes expire after five minutes, allow five attempts, and have a 60-second resend cooldown. Admin endpoints are role-checked. The API calculates checkout prices and shipping from stored products/settings, reserves inventory with conditional atomic decrements, and verifies Razorpay signatures on the server.

## Notes

- MongoDB must be reachable before the API starts.
- Keep `server/uploads/` available to the backend for uploaded product images. The upload endpoint accepts image files up to 5 MB.
- The seed admin script refuses to use the documented placeholder password and never promotes an existing customer account.
- If a development port is already in use, change `PORT` in `server/.env` and update the Vite proxy target in `client/vite.config.js`.
