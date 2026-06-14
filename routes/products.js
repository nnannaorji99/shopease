const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../db/database');
const { authRequired, adminRequired } = require('../middleware/auth');

const router = express.Router();

// ---------------- IMAGE UPLOAD CONFIG ----------------
const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error('Only image files are allowed (jpg, png, gif, webp, svg).'));
  },
});

// ---------------- GET ALL PRODUCTS (catalog, search, filter) ----------------
// Query params: q (search text), category, minPrice, maxPrice, sort (price_asc, price_desc, newest), page, limit
router.get('/', (req, res) => {
  const { q, category, minPrice, maxPrice, sort, page = 1, limit = 12 } = req.query;

  let where = [];
  let params = [];

  if (q) {
    where.push('(name LIKE ? OR description LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (category) {
    where.push('category = ?');
    params.push(category);
  }
  if (minPrice) {
    where.push('price >= ?');
    params.push(Number(minPrice));
  }
  if (maxPrice) {
    where.push('price <= ?');
    params.push(Number(maxPrice));
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  let orderBy = 'created_at DESC';
  if (sort === 'price_asc') orderBy = 'price ASC';
  else if (sort === 'price_desc') orderBy = 'price DESC';
  else if (sort === 'name_asc') orderBy = 'name ASC';
  else if (sort === 'newest') orderBy = 'created_at DESC';

  const pageNum = Math.max(1, parseInt(page) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 12));
  const offset = (pageNum - 1) * limitNum;

  const totalRow = db.prepare(`SELECT COUNT(*) as c FROM products ${whereClause}`).get(...params);
  const total = totalRow.c;

  const products = db
    .prepare(`SELECT * FROM products ${whereClause} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
    .all(...params, limitNum, offset);

  res.json({
    products,
    total,
    page: pageNum,
    totalPages: Math.ceil(total / limitNum),
  });
});

// ---------------- GET ALL CATEGORIES ----------------
router.get('/categories', (req, res) => {
  const rows = db.prepare('SELECT DISTINCT category FROM products WHERE category IS NOT NULL ORDER BY category').all();
  res.json(rows.map((r) => r.category));
});

// ---------------- GET SINGLE PRODUCT ----------------
router.get('/:id', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  res.json(product);
});

// ---------------- CREATE PRODUCT (admin) ----------------
router.post('/', authRequired, adminRequired, upload.single('image'), (req, res) => {
  const { name, description, price, stock, category } = req.body;
  if (!name || price === undefined) {
    return res.status(400).json({ error: 'Name and price are required.' });
  }

  let image_url = req.body.image_url || '/images/placeholder.svg';
  if (req.file) {
    image_url = `/uploads/${req.file.filename}`;
  }

  const result = db
    .prepare('INSERT INTO products (name, description, price, stock, category, image_url) VALUES (?, ?, ?, ?, ?, ?)')
    .run(name, description || '', Number(price), Number(stock) || 0, category || '', image_url);

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(product);
});

// ---------------- UPDATE PRODUCT (admin) ----------------
router.put('/:id', authRequired, adminRequired, upload.single('image'), (req, res) => {
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Product not found' });

  const { name, description, price, stock, category } = req.body;
  let image_url = existing.image_url;
  if (req.file) {
    image_url = `/uploads/${req.file.filename}`;
  } else if (req.body.image_url) {
    image_url = req.body.image_url;
  }

  db.prepare(
    'UPDATE products SET name = ?, description = ?, price = ?, stock = ?, category = ?, image_url = ? WHERE id = ?'
  ).run(
    name ?? existing.name,
    description ?? existing.description,
    price !== undefined ? Number(price) : existing.price,
    stock !== undefined ? Number(stock) : existing.stock,
    category ?? existing.category,
    image_url,
    req.params.id
  );

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  res.json(updated);
});

// ---------------- DELETE PRODUCT (admin) ----------------
router.delete('/:id', authRequired, adminRequired, (req, res) => {
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Product not found' });

  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  res.json({ message: 'Product deleted' });
});

module.exports = router;
