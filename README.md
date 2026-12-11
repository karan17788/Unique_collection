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

The storefront can be browsed with no account. Orders require a reachable API and configured database. The sample catalog is seeded automatically when the database has no products.

Website checkout orders require a customer account. Cart orders placed through WhatsApp collect delivery details and are saved through `POST /api/orders/whatsapp` before WhatsApp opens; signed-in customers can see them in My Orders, and guest customers can use the order tracking link shown after placement. WhatsApp opens a pre-filled message but does not send it automatically.

Administrators can review orders in the Admin dashboard. Pending orders can be approved (with stock verification and reservation) or rejected with a reason; approval timestamps and status changes are stored on the order. Rejected orders release any previously reserved stock. Admins can progress confirmed orders through processing, shipped, out for delivery, and delivered. Sending a WhatsApp confirmation opens a pre-filled message for the administrator to send manually.

Delivery charges are stored separately and currently default to ₹0; update the server calculation to match the shop's delivery policy before charging customers.

## Order, inventory, and business tools

- Checkout prices, coupon discounts, and totals are calculated by the API. Coupons can be administered from the dashboard and are claimed atomically; cancelled or rejected orders release their claim.
- Products can use legacy aggregate stock or explicit size/colour stock variants. In the product editor, enter variant rows as `size:colour:quantity`, one per line. The aggregate stock is recalculated from those rows. Inventory adjustments require a reason and are recorded in stock movement history.
- The dashboard provides revenue, order, category, best-selling, and low-stock summaries. Revenue counts captured online payments and delivered COD orders, excluding cancelled and rejected orders.
- Customers can view order timelines and notifications, download PDF invoices, cancel eligible orders, and request a return or exchange for delivered items within the configured return window. Return/refund processing is an administrative workflow; an administrator must enter a transaction reference before recording a completed refund.
- Newsletter signup produces an unsubscribe link, and administrators can view active subscribers. Obtain consent before sending marketing messages and include an unsubscribe link.
- Product pages show category recommendations and recently viewed items, published size guides, and approved reviews. Reviews are limited to delivered purchases and require administrator moderation. Product search covers names, categories, and descriptions.
- The app includes an installable PWA shell and a service worker that can serve the storefront shell offline; product, account, and order data still require the API connection. Set `PUBLIC_SITE_URL` to the public frontend origin for QR campaigns and unsubscribe links.
- Admins can create QR campaigns for internal product, category, website, or offer paths, download PNGs, and print a PDF. Campaign redirects reject external destinations and count a visitor at most once per campaign per UTC day using a keyed, non-reversible visitor hash.

Server configuration:

- `RETURN_WINDOW_DAYS` controls how long customers can request returns or exchanges after delivery (default `7`, maximum `365`).
- `PUBLIC_SITE_URL` sets the public frontend origin used to build newsletter unsubscribe links. It defaults to the first `CLIENT_ORIGIN`.
- `LOYALTY_POINTS_PER_RUPEE` awards that many points per rupee on a delivered order; `REFERRAL_REWARD_POINTS` awards that many points to both the referrer and new customer after the new customer's first order is delivered. Both must be non-negative whole numbers and default to disabled (`0`).

Customers receive a referral code at signup (existing accounts receive one when opening their rewards page). Signup links use `/signup?ref=CODE`. Points and referral history are calculated from an idempotent transaction ledger; admins can safely retry reward reconciliation from delivered orders. Referral ownership is based on the entered code and mobile-number comparison, not verified phone identity. Points accrue only; redemption is not currently enabled.

## Production setup

Set the client `VITE_API_URL` to the deployed API origin before building (`npm run build`). Deploy the API and frontend over HTTPS. Configure the production MongoDB URI, frontend origin, a random JWT secret, and Razorpay/Cloudinary credentials on the server only. Never put secret keys in `VITE_*` variables.

For Razorpay, set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`; the server creates orders, verifies signatures, and checks the captured payment with Razorpay before marking an order paid. All payment methods remain pending admin approval after placement/payment. COD orders do not require payment verification. Admin access requires an account with the `admin` role; public admin registration is intentionally disabled.

Replace the placeholder shop number and address in both environment files before launch. Set SMTP values to enable password reset emails and Cloudinary values to enable direct product image uploads. The sample catalog uses public Unsplash image URLs and illustrative pricing; replace them with your actual catalog, prices, and licensed product photography before commercial use.
