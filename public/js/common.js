// ===================== API HELPER =====================
const API_BASE = '/api';

async function apiFetch(endpoint, options = {}) {
  const token = localStorage.getItem('token');
  const headers = options.headers || {};

  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (!(options.body instanceof FormData) && options.body) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });

  let data;
  try {
    data = await res.json();
  } catch (e) {
    data = {};
  }

  if (!res.ok) {
    throw new Error(data.error || 'Something went wrong');
  }
  return data;
}

// ===================== AUTH STATE =====================
function getUser() {
  const raw = localStorage.getItem('user');
  return raw ? JSON.parse(raw) : null;
}

function isLoggedIn() {
  return !!localStorage.getItem('token');
}

function isAdmin() {
  const user = getUser();
  return user && user.role === 'admin';
}

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '/index.html';
}

function requireAuth() {
  if (!isLoggedIn()) {
    window.location.href = '/login.html?redirect=' + encodeURIComponent(window.location.pathname + window.location.search);
    return false;
  }
  return true;
}

function requireAdmin() {
  if (!isLoggedIn()) {
    window.location.href = '/login.html?redirect=' + encodeURIComponent(window.location.pathname + window.location.search);
    return false;
  }
  if (!isAdmin()) {
    alert('Admin access required. Please log in with an admin account.');
    logout();
    return false;
  }
  return true;
}

// ===================== FORMATTING =====================
function formatPrice(num) {
  return '$' + Number(num).toFixed(2);
}

function formatDate(dateStr) {
  const d = new Date(dateStr.includes('Z') ? dateStr : dateStr + 'Z');
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ===================== HEADER RENDERING =====================
async function renderHeader() {
  const headerEl = document.getElementById('site-header');
  if (!headerEl) return;

  const user = getUser();
  let cartCount = 0;

  if (isLoggedIn()) {
    try {
      const cart = await apiFetch('/cart');
      cartCount = cart.items.reduce((sum, i) => sum + i.quantity, 0);
    } catch (e) {
      // token expired — clear and re-render as logged out
      if (e.message && e.message.toLowerCase().includes('token')) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      }
    }
  }

  let links = '';
  links += '<a href="/index.html">Home</a>';
  links += '<a href="/products.html">Shop</a>';

  if (isLoggedIn()) {
    links += '<a href="/wishlist.html">Wishlist</a>';
    links += '<a href="/cart.html">Cart' + (cartCount > 0 ? ' <span class="cart-badge">' + cartCount + '</span>' : '') + '</a>';
    links += '<a href="/orders.html">Orders</a>';
    if (isAdmin()) {
      links += '<a href="/admin.html" style="background:rgba(255,255,255,0.15);padding:4px 10px;border-radius:6px;">⚙️ Admin</a>';
    }
    links += '<span>Hi, ' + escapeHtml(user.name.split(' ')[0]) + '</span>';
    links += '<button onclick="logout()">Logout</button>';
  } else {
    links += '<a href="/login.html">Login</a>';
    links += '<a href="/register.html">Register</a>';
  }

  headerEl.innerHTML =
    '<div class="nav-container">' +
      '<a class="logo" href="/index.html">🛍️ ShopEase</a>' +
      '<form class="search-bar" onsubmit="event.preventDefault(); window.location.href=\'/products.html?q=\' + encodeURIComponent(this.q.value)">' +
        '<input type="text" name="q" placeholder="Search products...">' +
        '<button type="submit">Search</button>' +
      '</form>' +
      '<nav class="nav-links">' + links + '</nav>' +
    '</div>';
}

function renderFooter() {
  const footerEl = document.getElementById('site-footer');
  if (!footerEl) return;
  footerEl.innerHTML = '&copy; ' + new Date().getFullYear() + ' ShopEase. All rights reserved.';
}

document.addEventListener('DOMContentLoaded', function() {
  renderHeader();
  renderFooter();
});
