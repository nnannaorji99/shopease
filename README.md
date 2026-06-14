# ShopEase — Full-Stack E-Commerce Website

A complete, ready-to-deploy e-commerce platform built with:

- **Backend:** Node.js + Express
- **Database:** SQLite (via `better-sqlite3`) — file-based, zero setup
- **Frontend:** Vanilla HTML/CSS/JavaScript (no build step required)
- **Auth:** JWT-based authentication with bcrypt password hashing
- **Payments:** Stripe Checkout (optional — Cash on Delivery works out of the box)
- **Image uploads:** Multer (local file storage)

---

## 1. Features

### Customer
- Home page with featured products
- Product catalog with search, category filter, price range, sorting, pagination
- Product detail page with related products
- Shopping cart (add/update/remove, persisted per user)
- Checkout (Cash on Delivery or Stripe card payment)
- Registration / Login (JWT)
- Order history
- Wishlist

### Admin (login with an `admin` role account)
- Dashboard with sales analytics (revenue, orders, charts via Chart.js)
- Add / edit / delete products, with image upload
- Manage orders (update status: pending → paid → shipped → delivered/cancelled)
- Manage users (change role, delete users)

### Database Schema
- `users` (id, name, email, password, role, created_at)
- `products` (id, name, description, price, stock, category, image_url, created_at)
- `orders` (id, user_id, total_amount, status, created_at)
- `order_items` (id, order_id, product_id, quantity, price)
- `cart_items` and `wishlist_items` (supporting tables for cart/wishlist persistence)

---

## 2. Local Setup

### Prerequisites
- Node.js 18+ and npm

### Steps

```bash
# 1. Install dependencies
npm install

# 2. Create your .env file
cp .env.example .env
```

Edit `.env` and set your values:

```ini
PORT=4000
JWT_SECRET=replace_with_a_long_random_string

# Optional - leave as-is to disable Stripe and use Cash on Delivery only
STRIPE_SECRET_KEY=sk_test_xxxxxxxxxxxxxxxxxxxxxxxx
STRIPE_PUBLISHABLE_KEY=pk_test_xxxxxxxxxxxxxxxxxxxxxxxx

CLIENT_URL=http://localhost:4000

# Initial admin account (created once on seed)
ADMIN_NAME=Nnanna
ADMIN_EMAIL=orjionwuka79@gmail.com
ADMIN_PASSWORD=qwerty200qwertY@
```

> ⚠️ **Security note:** The admin password above is the one you provided. Since it has now been shared in this conversation, please **change it immediately after first login** (e.g. by registering a new admin via the Users tab, or directly editing the database). Never commit `.env` to version control.

```bash
# 3. Initialize the database (creates tables, admin user, and sample products)
npm run seed

# 4. Start the server
npm start
```

The app will be running at **http://localhost:4000**

- Storefront: `http://localhost:4000/index.html`
- Login as admin: `http://localhost:4000/login.html` using the `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`
- Admin dashboard: `http://localhost:4000/admin.html`

---

## 3. Project Structure

```
ecommerce-app/
├── server.js              # Express app entry point
├── package.json
├── .env.example
├── Dockerfile
├── db/
│   ├── database.js         # SQLite connection + schema (auto-creates tables)
│   ├── seed.js             # Seeds admin user + sample products
│   └── database.sqlite     # Created automatically on first run
├── middleware/
│   └── auth.js             # JWT auth & role-check middleware
├── routes/
│   ├── auth.js             # Register / login / current user
│   ├── products.js         # Catalog, search/filter, CRUD (admin), image upload
│   ├── cart.js              # Cart management
│   ├── wishlist.js          # Wishlist management
│   ├── orders.js            # Checkout, order history, Stripe, admin order/analytics
│   └── admin.js             # User management (admin)
├── uploads/                 # Uploaded product images (served at /uploads)
└── public/                  # Frontend (static HTML/CSS/JS)
    ├── index.html, products.html, product.html, cart.html, checkout.html,
    │   login.html, register.html, orders.html, wishlist.html, admin.html
    ├── css/style.css
    └── js/ (common.js, products-shared.js, admin.js)
```

---

## 4. Payments (Stripe)

The app supports two checkout modes:

1. **Cash on Delivery (default)** — works immediately, no configuration needed. Places the order instantly and decrements stock.
2. **Stripe Checkout** — to enable:
   - Create a free Stripe account at https://dashboard.stripe.com
   - Get your **test** keys from https://dashboard.stripe.com/test/apikeys
   - Set `STRIPE_SECRET_KEY` and `STRIPE_PUBLISHABLE_KEY` in `.env`
   - Restart the server. The "Pay with Card (Stripe)" option will now be enabled at checkout.
   - On successful payment, Stripe redirects back to `/orders.html` where the order is confirmed and stock is decremented.

   For production, switch to your **live** keys and consider adding a Stripe webhook for more robust payment confirmation (the current implementation confirms on redirect, which is suitable for small/medium projects).

---

## 5. Deployment

### Option A — Render / Railway / Fly.io (recommended, easiest)

These platforms can build directly from your Git repository.

1. Push this project to a GitHub repository.
2. Create a new **Web Service** on Render (or equivalent on Railway/Fly).
3. Set:
   - **Build command:** `npm install && npm run seed`
   - **Start command:** `npm start`
4. Add environment variables in the dashboard (same as `.env`):
   `JWT_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `CLIENT_URL` (set to your deployed URL), `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
5. **Important — Persistent storage:** SQLite and uploaded images are stored on disk (`db/database.sqlite` and `uploads/`). On most platforms the filesystem is **ephemeral** (wiped on redeploy). Add a **persistent disk/volume** mounted at `/app/db` and `/app/uploads` (Render: "Disks" feature; Railway: "Volumes"). Without this, your data resets on every deploy.

### Option B — Docker (any VPS, AWS, DigitalOcean, etc.)

```bash
# Build the image
docker build -t shopease .

# Run with persistent volumes for the database and uploads
docker run -d \
  -p 4000:4000 \
  --env-file .env \
  -v $(pwd)/data/db:/app/db \
  -v $(pwd)/data/uploads:/app/uploads \
  --name shopease \
  shopease
```

The container automatically seeds the database (admin user + sample products) on first start.

### Option C — Traditional VPS (no Docker)

```bash
git clone <your-repo>
cd ecommerce-app
npm install --omit=dev
cp .env.example .env   # edit values
npm run seed
npm start
```

Use a process manager like **PM2** to keep it running:

```bash
npm install -g pm2
pm2 start server.js --name shopease
pm2 save
```

Put it behind **Nginx** as a reverse proxy with HTTPS (e.g. via Let's Encrypt / Certbot) for production traffic.

---

## 6. Scaling Beyond SQLite (optional)

SQLite is great for getting started and handles moderate traffic well. If you outgrow it:

- Swap `better-sqlite3` for `pg` (PostgreSQL) — the schema in `db/database.js` maps directly to PostgreSQL tables with minor syntax changes (`AUTOINCREMENT` → `SERIAL`, `DATETIME DEFAULT CURRENT_TIMESTAMP` works similarly).
- For image uploads at scale, replace local disk storage in `routes/products.js` with an S3-compatible bucket (e.g. AWS S3, Cloudflare R2) using `multer-s3`.

---

## 7. Default Login Credentials (after seeding)

| Role  | Email | Password |
|-------|-------|----------|
| Admin | value of `ADMIN_EMAIL` in `.env` | value of `ADMIN_PASSWORD` in `.env` |

New customers can register freely via `/register.html`. To make any user an admin, log in as the seeded admin and use the **Users** tab in `/admin.html` to change their role.

---

## 8. API Overview

All endpoints are prefixed with `/api`.

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| POST | `/auth/register` | Register new user | — |
| POST | `/auth/login` | Login | — |
| GET | `/auth/me` | Current user | User |
| GET | `/products` | List/search/filter products | — |
| GET | `/products/categories` | List categories | — |
| GET | `/products/:id` | Product details | — |
| POST | `/products` | Create product (multipart, `image` field) | Admin |
| PUT | `/products/:id` | Update product | Admin |
| DELETE | `/products/:id` | Delete product | Admin |
| GET/POST/PUT/DELETE | `/cart` | Manage cart | User |
| GET/POST/DELETE | `/wishlist` | Manage wishlist | User |
| POST | `/orders/checkout` | Checkout (`payment_method`: `cod` or `stripe`) | User |
| POST | `/orders/confirm/:orderId` | Confirm Stripe payment after redirect | User |
| GET | `/orders` | Order history | User |
| GET | `/orders/admin/all` | All orders | Admin |
| PUT | `/orders/admin/:id/status` | Update order status | Admin |
| GET | `/orders/admin/analytics` | Sales analytics | Admin |
| GET | `/admin/users` | List users | Admin |
| PUT | `/admin/users/:id/role` | Change user role | Admin |
| DELETE | `/admin/users/:id` | Delete user | Admin |

---

Enjoy your store! 🛍️
