require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./database');

function run() {
  // ---- Create admin user ----
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
  const adminName = process.env.ADMIN_NAME || 'Admin';
  const adminPassword = process.env.ADMIN_PASSWORD || 'changeme123';

  const existingAdmin = db.prepare('SELECT * FROM users WHERE email = ?').get(adminEmail);
  if (!existingAdmin) {
    const hashed = bcrypt.hashSync(adminPassword, 10);
    db.prepare(
      'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)'
    ).run(adminName, adminEmail, hashed, 'admin');
    console.log(`Admin user created: ${adminEmail}`);
  } else {
    console.log('Admin user already exists, skipping.');
  }
  // TEMPORARY: promote an existing registered account to admin
const promoteEmail = 'orjionwuka79@gmail.com';
const accountToPromote = db.prepare('SELECT * FROM users WHERE email = ?').get(promoteEmail);
if (accountToPromote && accountToPromote.role !== 'admin') {
  db.prepare('UPDATE users SET role = ? WHERE email = ?').run('admin', promoteEmail);
  console.log(`Promoted ${promoteEmail} to admin.`);
} else if (accountToPromote) {
  console.log(`${promoteEmail} is already admin.`);
} else {
  console.log(`No account found with email ${promoteEmail}`);
}

  // ---- Sample products ----
  const count = db.prepare('SELECT COUNT(*) as c FROM products').get().c;
  if (count === 0) {
    const insert = db.prepare(
      'INSERT INTO products (name, description, price, stock, category, image_url) VALUES (?, ?, ?, ?, ?, ?)'
    );

    const sampleProducts = [
      ['Wireless Headphones', 'Over-ear wireless headphones with noise cancellation and 30-hour battery life.', 79.99, 25, 'Electronics', '/images/placeholder.svg'],
      ['Smart Watch', 'Fitness tracking smart watch with heart-rate monitor and GPS.', 129.99, 15, 'Electronics', '/images/placeholder.svg'],
      ['Running Shoes', 'Lightweight breathable running shoes for daily training.', 59.99, 40, 'Footwear', '/images/placeholder.svg'],
      ['Backpack', 'Durable 25L backpack with laptop compartment.', 39.99, 30, 'Accessories', '/images/placeholder.svg'],
      ['Coffee Maker', '12-cup programmable coffee maker with auto shut-off.', 49.99, 20, 'Home', '/images/placeholder.svg'],
      ['Bluetooth Speaker', 'Portable waterproof speaker with deep bass.', 34.99, 50, 'Electronics', '/images/placeholder.svg'],
      ['Yoga Mat', 'Non-slip eco-friendly yoga mat, 6mm thick.', 24.99, 60, 'Sports', '/images/placeholder.svg'],
      ['Desk Lamp', 'LED desk lamp with adjustable brightness and color temperature.', 19.99, 45, 'Home', '/images/placeholder.svg'],
      ['Sunglasses', 'UV-protective polarized sunglasses, unisex design.', 14.99, 70, 'Accessories', '/images/placeholder.svg'],
      ['Travel Mug', 'Insulated stainless steel travel mug, 16oz.', 12.99, 80, 'Home', '/images/placeholder.svg'],
      ['Gaming Mouse', 'Ergonomic gaming mouse with adjustable DPI and RGB lighting.', 27.99, 35, 'Electronics', '/images/placeholder.svg'],
      ['Denim Jacket', 'Classic unisex denim jacket, machine washable.', 44.99, 22, 'Apparel', '/images/placeholder.svg'],
    ];

    for (const p of sampleProducts) insert.run(...p);
    console.log(`Inserted ${sampleProducts.length} sample products.`);
  } else {
    console.log('Products already exist, skipping sample data.');
  }
}

run();
