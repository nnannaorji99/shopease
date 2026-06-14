const express = require('express');
const db = require('../db/database');
const { authRequired } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

// ---------------- GET WISHLIST ----------------
router.get('/', (req, res) => {
  const items = db
    .prepare(
      `SELECT wi.id, wi.product_id, p.name, p.price, p.image_url, p.stock, p.category
       FROM wishlist_items wi JOIN products p ON p.id = wi.product_id
       WHERE wi.user_id = ? ORDER BY wi.created_at DESC`
    )
    .all(req.user.id);

  res.json(items);
});

// ---------------- ADD TO WISHLIST ----------------
router.post('/', (req, res) => {
  const { product_id } = req.body;
  if (!product_id) return res.status(400).json({ error: 'product_id is required' });

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(product_id);
  if (!product) return res.status(404).json({ error: 'Product not found' });

  try {
    db.prepare('INSERT INTO wishlist_items (user_id, product_id) VALUES (?, ?)').run(req.user.id, product_id);
  } catch (e) {
    // already in wishlist (unique constraint) - ignore
  }

  res.status(201).json({ message: 'Added to wishlist' });
});

// ---------------- REMOVE FROM WISHLIST ----------------
router.delete('/:productId', (req, res) => {
  db.prepare('DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?').run(req.user.id, req.params.productId);
  res.json({ message: 'Removed from wishlist' });
});

module.exports = router;
