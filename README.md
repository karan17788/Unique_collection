# UNIQUE COLLECTION

A mobile-first clothing storefront and REST API built with React, Vite, Tailwind CSS, Express, and MongoDB.

## Project structure

```text
client/   React storefront, routing, cart, checkout and admin interface
server/   Express API, MongoDB models, authentication and order/payment routes
```

## Run locally

1. Install Node.js 20+ and MongoDB (local or Atlas).
2. Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`. Set your MongoDB URI, strong JWT secret, and real shop contact information in both files where applicable.
3. From the project root run `npm install`, then `npm run dev`.
4. To bootstrap the first administrator, set `ADMIN_NAME`, `ADMIN_EMAIL`, and a strong `ADMIN_PASSWORD` (12+ characters) in `server/.env`, run `npm run admin:create -w server`, then remove the password from the environment file.
5. Open the Vite URL shown in the terminal (normally `http://localhost:5173`).

The storefront can be browsed with no account. Orders require a reachable API and configured database. Development mode can seed a demonstration catalog into an empty database. Never point a development server at production data. Production startup does not seed products or delete products; it deactivates explicitly sample-marked items and a narrowly matched legacy starter set. Review the production database and take a backup before the first production startup. Add the shop's real products through the admin panel.

Website checkout orders require a customer account. Cart orders placed through WhatsApp collect delivery details and are saved through `POST /api/orders/whatsapp` before WhatsApp opens; signed-in customers can see them in My Orders, and guest customers can use the order tracking link shown after placement. WhatsApp opens a pre-filled message but does not send it automatically.

Administrators can review orders in the Admin dashboard. Pending orders can be approved (with stock verification and reservation) or rejected with a reason; approval timestamps and status changes are stored on the order. Rejected orders release any previously reserved stock. Admins can progress confirmed orders through processing, shipped, out for delivery, and delivered. Sending a WhatsApp confirmation opens a pre-filled message for the administrator to send manually.

Delivery charges and the free-delivery threshold can be configured under Admin → Website settings. The checkout obtains its subtotal, discount, delivery charge, and total from the API; the cart only displays an estimate. Until configured, delivery charges default to ₹0, so set the actual shop policy before accepting orders.

## Order, inventory, and business tools

- Checkout prices, coupon discounts, and totals are calculated by the API. Coupons can be administered from the dashboard and are claimed atomically; cancelled or rejected orders release their claim.
- Checkout and WhatsApp order submissions reuse a browser-session idempotency key on retry, preventing duplicate orders. Razorpay sessions are reused, captured payments are fetched and verified server-side, repeated verification is safe, and the admin can request a full Razorpay refund for an eligible non-delivered order. A refund reported as pending remains pending; an uncertain gateway response locks the refund for reconciliation against its Razorpay refund ID rather than claiming success.
- Administrators can create, edit, publish, reorder, and delete homepage banners. The first active banner by display order is shown on the storefront; banner artwork can be uploaded through the configured Cloudinary integration, and destinations must be internal storefront paths.
- The admin workspace adapts to phone-sized screens with a section picker, touch-sized controls, mobile product cards, and compact sales charts. Dashboard refresh reloads current orders and operational alerts.
- Products can use legacy aggregate stock or explicit size/colour stock variants. In the product editor, enter variant rows as `size:colour:quantity`, one per line. The aggregate stock is recalculated from those rows. Inventory adjustments require a reason and are recorded in stock movement history.
- The dashboard provides revenue, order, category, best-selling, and low-stock summaries. Revenue counts captured online payments and delivered COD orders, excluding cancelled and rejected orders.
- Customers can view order timelines and notifications, download PDF invoices, cancel eligible unpaid orders, and request a return or exchange for delivered items within the configured return window. Delivered-order returns still require the administrator to process the refund through the payment provider and record its transaction reference; the return screen does not initiate a gateway refund.
- Newsletter signup produces an unsubscribe link, and administrators can view active subscribers. Obtain consent before sending marketing messages and include an unsubscribe link.
- Product pages show category recommendations and recently viewed items, published size guides, and approved reviews. Reviews are limited to delivered purchases and require administrator moderation. Product search covers names, categories, and descriptions.
- The app includes an installable PWA shell and a service worker that can serve the storefront shell offline; product, account, and order data still require the API connection. Set `PUBLIC_SITE_URL` to the public frontend origin for QR campaigns and unsubscribe links.
- Admins can create QR campaigns for internal product, category, website, or offer paths, download PNGs, and print a PDF. Campaign redirects reject external destinations and count a visitor at most once per campaign per UTC day using a keyed, non-reversible visitor hash.

## Environment configuration

Required server variables:

- `MONGODB_URI`: production MongoDB connection string. Use a dedicated database user with only the required database permissions.
- `JWT_SECRET`: unique, random secret of at least 32 characters in production.
- `NODE_ENV=production`, `PORT`, and `CLIENT_ORIGIN`: API runtime and exact HTTPS storefront origins (comma-separated only when needed).

Optional server variables:

- `PUBLIC_SITE_URL`: canonical HTTPS storefront origin used for QR campaigns and unsubscribe links.
- `MONGODB_DNS_SERVERS`: optional comma-separated DNS server IPs for Atlas SRV discovery. Leave unset if the Render runtime resolves the Atlas hostname with its default resolver; only set it when a Render-side DNS check proves it is needed.
- `TRUST_PROXY`: integer proxy-hop count (1–5); set only to the topology actually in front of Express, otherwise leave unset.
- `DELIVERY_STANDARD_CHARGE`, `FREE_DELIVERY_THRESHOLD`, `DELIVERY_POLICY_TEXT`: fallback delivery settings. Values default to zero/empty; set real policy values in Admin → Website settings before launch.
- `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`: set both for online payments and refunds. The secret belongs only on the API server.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`: set all three for product-image uploads. The secret belongs only on the API server.
- `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`: configure all four to enable password-reset email. `SMTP_PORT` is optional and defaults to `587`. Order-confirmation emails are not currently implemented.
- `RETURN_WINDOW_DAYS` (default `7`, maximum `365`), `LOYALTY_POINTS_PER_RUPEE` and `REFERRAL_REWARD_POINTS` (both disabled at `0` unless configured).
- `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`: temporary bootstrap variables for the one-time administrator creation command; remove the password after use.

Client variables are public build-time values only: `VITE_API_URL`, `VITE_SHOP_WHATSAPP_NUMBER`, `VITE_SHOP_PHONE_NUMBER`, `VITE_SHOP_ADDRESS`, and `VITE_SHOP_INSTAGRAM_URL`. Never put credentials or private keys in any `VITE_*` variable.

## Production deployment (Netlify + Render)

Keep the existing Atlas database. Before deployment, verify the Atlas database name, take a provider backup, and use a dedicated database user with only the permissions the API needs. Restrict Atlas Network Access to the Render service's outbound IPs where available; do not use unrestricted access as the default.

### Render API

Create a Render Web Service from the repository with the repository root as its root directory:

- Build command: `npm ci`
- Start command: `npm start -w server`
- Health-check path: `/api/health`

Render supplies `PORT`; the API listens on it and only starts after MongoDB connects. Configure these variables in Render's environment settings, never in source control:

- `NODE_ENV=production`
- `MONGODB_URI`: the existing Atlas connection string for `UNIQUE_COLLECTION`
- `JWT_SECRET`: a unique random value of at least 32 characters
- `CLIENT_ORIGIN`: the exact HTTPS Netlify production origin, with no path or trailing slash
- `PUBLIC_SITE_URL`: the exact HTTPS storefront origin
- `SEED_PRODUCTS=false`: prevents startup seed logic from changing existing catalog records

Set `TRUST_PROXY` only to the hop count documented for the actual Render topology. Add the existing Razorpay **test** credentials, Cloudinary credentials, and SMTP settings to Render only if those integrations are needed. Do not set `ADMIN_PASSWORD` or rerun `admin:create` for an existing administrator.

### Netlify storefront

Import the same repository into Netlify and leave the base directory at the repository root. The root `netlify.toml` sets the build command to `npm run build`, the publish directory to `client/dist`, and rewrites React Router paths to the SPA entry point.

In Netlify's **Site configuration → Environment variables**, set `VITE_API_URL` to `https://unique-collection-ei99.onrender.com/api`. Set only public shop contact values in other `VITE_*` variables. Vite embeds these values in the frontend during the build, so save the variable and trigger a new deploy after adding or changing it; never put credentials or private keys in `VITE_*` variables.

After Netlify assigns the production domain, update Render's `CLIENT_ORIGIN` and `PUBLIC_SITE_URL` to that exact HTTPS origin and redeploy the API. If the storefront uses additional production domains, list each exact HTTPS origin in `CLIENT_ORIGIN`, separated by commas. Keep CORS restricted to the storefront origins; do not use `*` with credentials.

### Cross-site authentication and release checks

Netlify and Render default domains are cross-site. In production, the auth cookie is `Secure; SameSite=None`, and state-changing API requests must include an `Origin` matching `CLIENT_ORIGIN`. Some browsers block third-party cookies even with these attributes; if sign-in does not persist in a target browser, use custom storefront/API subdomains under one registrable domain or a same-origin API proxy.

Keep `SEED_PRODUCTS=false` for the existing Atlas database. If enabled in production, seed logic can deactivate sample-marked products; it does not belong in a production deployment that must preserve catalog state.

Before launch, verify the deployed health endpoint, product listing, direct refresh of routes such as `/admin`, and browser CORS/cookie behavior. Then test registration/login, cart and wishlist, checkout, COD, admin order handling, invoices, images, and SMTP in a controlled environment. Razorpay must remain in test mode until verification is complete; do not make real payments or send customer notifications during testing. Code paths for refunds, returns, coupons, inventory, and notifications exist, but must not be called “verified” until each is exercised safely.

The API's `health` endpoint is available at `/api/health`. The application currently has no automated end-to-end suite. `server/test-smtp.js` sends an actual email to the configured SMTP user and is not part of the server start command; do not run it against production SMTP. SMTP configuration can be checked with a connection-only verification.

For Razorpay, configure test credentials and complete a test-mode payment first, then switch to live credentials only after the provider account is production-approved. The API creates/reuses payment orders, verifies the signature, fetches the payment, and marks it paid only when Razorpay reports a captured payment matching the expected amount and currency. All orders still require admin approval. COD is not treated as paid until the order is delivered. Refund requests are sent through Razorpay; pending or ambiguous results must be reconciled in the Razorpay dashboard before another refund attempt. Webhooks/reconciliation jobs are not configured.

Cloudinary uploads require a configured account; test upload, image delivery, and deletion/retention policies before launch. SMTP currently supports password-reset mail only; configure a verified sender and test delivery/spam handling. Customer order emails and automated payment reconciliation are remaining features. Keep the hosting platform's encrypted environment-variable store and never commit `.env` files.

The application currently has no automated end-to-end test suite. Before launch, test registration/login, password reset with SMTP, search/cart, COD and WhatsApp orders, coupons, inventory reservation/release, admin product/order/customer operations, Razorpay test payment/refund, returns, invoices, and responsive storefront/admin flows on real iOS and Android browsers. Build and syntax checks alone do not verify external services or real database behavior.

### MongoDB backup and recovery

Prefer the provider's automated snapshots and point-in-time recovery for production. For an additional encrypted archive, use MongoDB Database Tools from a trusted host where `MONGODB_URI` is supplied through a protected environment variable:

```powershell
mongodump --uri="$env:MONGODB_URI" --archive="unique-collection.archive.gz" --gzip
```

Test recovery regularly by restoring to a separate, empty staging database first:

```powershell
mongorestore --uri="$env:STAGING_MONGODB_URI" --archive="unique-collection.archive.gz" --gzip
```

Do not use destructive restore options such as `--drop` against production. Protect, encrypt, rotate, and retention-limit backup archives; verify that restored product, order, and customer records are readable before relying on the backup.
