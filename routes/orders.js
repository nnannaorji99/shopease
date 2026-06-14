const express = require('express');
const db = require('../db/database');
const { authRequired, adminRequired } = require('../middleware/auth');

const router = express.Router();

let stripe = null;
if (process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY.startsWith('sk_')) {
  stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
}

router.use(authRequired);

// =========================================================
//   ADMIN ROUTES — must be registered BEFORE /:id routes
// =========================================================

// GET /admin/all
router.get('/admin/all', adminRequired, (req, res) => {
  const orders = db
    .prepare(
      `SELECT o.*, u.name as customer_name, u.email as customer_email
       FROM orders o JOIN users u ON u.id = o.user_id
       ORDER BY o.created_at DESC`
    )
    .all();

  const itemsStmt = db.prepare(
    `SELECT oi.*, p.name, p.image_url FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?`
  );

  res.json(orders.map((o) => ({ ...o, items: itemsStmt.all(o.id) })));
});

// GET /admin/analytics
router.get('/admin/analytics', adminRequired, (req, res) => {
  const totalRevenue = db.prepare(`SELECT COALESCE(SUM(total_amount), 0) as total FROM orders WHERE status != 'cancelled'`).get().total;
  const totalOrders  = db.prepare('SELECT COUNT(*) as c FROM orders').get().c;
  const totalUsers   = db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'customer'`).get().c;
  const totalProducts = db.prepare('SELECT COUNT(*) as c FROM products').get().c;

  const ordersByStatus = db.prepare('SELECT status, COUNT(*) as count FROM orders GROUP BY status').all();

  const revenueByDay = db
    .prepare(
      `SELECT date(created_at) as day, SUM(total_amount) as revenue, COUNT(*) as orders
       FROM orders
       WHERE created_at >= datetime('now', '-30 days') AND status != 'cancelled'
       GROUP BY day ORDER BY day ASC`
    )
    .all();

  const topProducts = db
    .prepare(
      `SELECT p.id, p.name, SUM(oi.quantity) as total_sold, SUM(oi.quantity * oi.price) as revenue
       FROM order_items oi JOIN products p ON p.id = oi.product_id
       JOIN orders o ON o.id = oi.order_id
       WHERE o.status != 'cancelled'
       GROUP BY p.id ORDER BY total_sold DESC LIMIT 5`
    )
    .all();

  res.json({ totalRevenue, totalOrders, totalUsers, totalProducts, ordersByStatus, revenueByDay, topProducts });
});

// PUT /admin/:id/status
router.put('/admin/:id/status', adminRequired, (req, res) => {
  const { status } = req.body;
  const valid = ['pending', 'paid', 'shipped', 'delivered', 'cancelled'];
  if (!valid.includes(status)) return res.status(400).json({ error: `Status must be one of: ${valid.join(', ')}` });

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ message: 'Order status updated' });
});

// =========================================================
//   CUSTOMER ROUTES
// =========================================================

// POST /checkout
router.post('/checkout', (req, res) => {
  const { payment_method = 'cod' } = req.body;

  const cartItems = db
    .prepare(
      `SELECT ci.product_id, ci.quantity, p.price, p.name, p.stock, p.image_url
       FROM cart_items ci JOIN products p ON p.id = ci.product_id
       WHERE ci.user_id = ?`
    )
    .all(req.user.id);

  if (cartItems.length === 0) return res.status(400).json({ error: 'Your cart is empty.' });

  for (const item of cartItems) {
    if (item.quantity > item.stock) {
      return res.status(400).json({ error: `Not enough stock for "${item.name}". Available: ${item.stock}` });
    }
  }

  const total = cartItems.reduce((sum, i) => sum + i.price * i.quantity, 0);

  if (payment_method === 'stripe') {
    if (!stripe) {
      return res.status(400).json({ error: 'Stripe is not configured. Use "cod" payment method or add STRIPE_SECRET_KEY to .env.' });
    }

    const line_items = cartItems.map((i) => ({
      price_data: { currency: 'usd', product_data: { name: i.name }, unit_amount: Math.round(i.price * 100) },
      quantity: i.quantity,
    }));

    const orderResult = db.prepare('INSERT INTO orders (user_id, total_amount, status) VALUES (?, ?, ?)').run(req.user.id, total, 'pending');
    const orderId = orderResult.lastInsertRowid;

    const insertItem = db.prepare('INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)');
    for (const item of cartItems) insertItem.run(orderId, item.product_id, item.quantity, item.price);

    const clientUrl = process.env.CLIENT_URL || `${req.protocol}://${req.get('host')}`;

    stripe.checkout.sessions
      .create({
        payment_method_types: ['card'],
        mode: 'payment',
        line_items,
        success_url: `${clientUrl}/orders.html?success=true&order_id=${orderId}`,
        cancel_url: `${clientUrl}/checkout.html?canceled=true`,
        metadata: { order_id: String(orderId), user_id: String(req.user.id) },
      })
      .then((session) => res.json({ url: session.url, order_id: orderId }))
      .catch((err) => { console.error(err); res.status(500).json({ error: 'Failed to create Stripe session.' }); });

    return;
  }

  // Cash on delivery — place immediately
  const orderResult = db.prepare('INSERT INTO orders (user_id, total_amount, status) VALUES (?, ?, ?)').run(req.user.id, total, 'paid');
  const orderId = orderResult.lastInsertRowid;

  const insertItem = db.prepare('INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)');
  const updateStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');

  for (const item of cartItems) {
    insertItem.run(orderId, item.product_id, item.quantity, item.price);
    updateStock.run(item.quantity, item.product_id);
  }

  db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user.id);
  res.status(201).json({ message: 'Order placed successfully', order_id: orderId });
});

// POST /confirm/:orderId
router.post('/confirm/:orderId', (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params.orderId, req.user.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  if (order.status === 'pending') {
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
    const updateStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
    for (const item of items) updateStock.run(item.quantity, item.product_id);
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run('paid', order.id);
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user.id);
  }

  res.json({ message: 'Order confirmed', order_id: order.id });
});

// GET / — order history for current user
router.get('/', (req, res) => {
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
  const itemsStmt = db.prepare(
    `SELECT oi.*, p.name, p.image_url FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?`
  );
  res.json(orders.map((o) => ({ ...o, items: itemsStmt.all(o.id) })));
});

// GET /:id — single order for current user
router.get('/:id', (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  const items = db.prepare(
    `SELECT oi.*, p.name, p.image_url FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?`
  ).all(order.id);
  res.json({ ...order, items });
});

module.exports = router;
