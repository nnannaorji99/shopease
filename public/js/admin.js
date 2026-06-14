// Guard: must run after common.js
(function() {
  if (typeof requireAdmin === 'undefined' || !requireAdmin()) return;
})();

const tabContent = document.getElementById('tab-content');
let revenueChart = null;
let statusChart = null;

// ===================== TAB NAVIGATION =====================
document.querySelectorAll('.nav-tab').forEach((tab) => {
  tab.addEventListener('click', (e) => {
    e.preventDefault();
    document.querySelectorAll('.nav-tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    loadTab(tab.dataset.tab);
  });
});

function loadTab(tab) {
  if (tab === 'dashboard') loadDashboard();
  else if (tab === 'products') loadProductsTab();
  else if (tab === 'orders') loadOrdersTab();
  else if (tab === 'users') loadUsersTab();
}

// ===================== DASHBOARD / ANALYTICS =====================
async function loadDashboard() {
  tabContent.innerHTML = '<p>Loading analytics...</p>';
  try {
    const data = await apiFetch('/orders/admin/analytics');

    tabContent.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card"><div class="label">Total Revenue</div><div class="value">${formatPrice(data.totalRevenue)}</div></div>
        <div class="stat-card"><div class="label">Total Orders</div><div class="value">${data.totalOrders}</div></div>
        <div class="stat-card"><div class="label">Total Customers</div><div class="value">${data.totalUsers}</div></div>
        <div class="stat-card"><div class="label">Total Products</div><div class="value">${data.totalProducts}</div></div>
      </div>

      <div style="display:grid; grid-template-columns: 2fr 1fr; gap:20px;" id="charts-grid">
        <div class="stat-card">
          <div class="label" style="margin-bottom:10px;">Revenue (Last 30 Days)</div>
          <canvas id="revenue-chart" height="220"></canvas>
        </div>
        <div class="stat-card">
          <div class="label" style="margin-bottom:10px;">Orders by Status</div>
          <canvas id="status-chart" height="220"></canvas>
        </div>
      </div>

      <div class="stat-card" style="margin-top:20px;">
        <div class="label" style="margin-bottom:10px;">Top Selling Products</div>
        <table class="admin-table">
          <thead><tr><th>Product</th><th>Units Sold</th><th>Revenue</th></tr></thead>
          <tbody>
            ${data.topProducts.length === 0 ? '<tr><td colspan="3">No sales yet.</td></tr>' :
              data.topProducts.map((p) => `<tr><td>${escapeHtml(p.name)}</td><td>${p.total_sold}</td><td>${formatPrice(p.revenue)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;

    if (window.innerWidth < 900) {
      document.getElementById('charts-grid').style.gridTemplateColumns = '1fr';
    }

    // Revenue line chart
    const revCtx = document.getElementById('revenue-chart').getContext('2d');
    if (revenueChart) revenueChart.destroy();
    revenueChart = new Chart(revCtx, {
      type: 'line',
      data: {
        labels: data.revenueByDay.map((d) => d.day),
        datasets: [{
          label: 'Revenue ($)',
          data: data.revenueByDay.map((d) => d.revenue),
          borderColor: '#2a4d9b',
          backgroundColor: 'rgba(42,77,155,0.1)',
          tension: 0.3,
          fill: true,
        }],
      },
      options: { responsive: true, plugins: { legend: { display: false } } },
    });

    // Status doughnut chart
    const statusCtx = document.getElementById('status-chart').getContext('2d');
    if (statusChart) statusChart.destroy();
    statusChart = new Chart(statusCtx, {
      type: 'doughnut',
      data: {
        labels: data.ordersByStatus.map((s) => s.status),
        datasets: [{
          data: data.ordersByStatus.map((s) => s.count),
          backgroundColor: ['#ffc107', '#17a2b8', '#28a745', '#6f42c1', '#dc3545'],
        }],
      },
      options: { responsive: true },
    });
  } catch (err) {
    tabContent.innerHTML = `<div class="alert alert-error">${err.message}</div>`;
  }
}

// ===================== PRODUCTS TAB =====================
async function loadProductsTab() {
  tabContent.innerHTML = '<p>Loading products...</p>';
  try {
    const data = await apiFetch('/products?limit=100');
    tabContent.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
        <h2 style="margin:0;">Products</h2>
        <button class="btn btn-primary" id="add-product-btn">+ Add Product</button>
      </div>
      <table class="admin-table">
        <thead><tr><th>Image</th><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Actions</th></tr></thead>
        <tbody>
          ${data.products.map((p) => `
            <tr>
              <td><img src="${escapeHtml(p.image_url || '/images/placeholder.svg')}" alt="${escapeHtml(p.name)}"></td>
              <td>${escapeHtml(p.name)}</td>
              <td>${escapeHtml(p.category || '-')}</td>
              <td>${formatPrice(p.price)}</td>
              <td>${p.stock}</td>
              <td>
                <button class="btn btn-secondary btn-sm" data-edit="${p.id}">Edit</button>
                <button class="btn btn-danger btn-sm" data-delete="${p.id}">Delete</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    document.getElementById('add-product-btn').addEventListener('click', () => openProductModal());

    tabContent.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const product = data.products.find((p) => String(p.id) === btn.dataset.edit);
        openProductModal(product);
      });
    });

    tabContent.querySelectorAll('[data-delete]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Are you sure you want to delete this product?')) return;
        try {
          await apiFetch(`/products/${btn.dataset.delete}`, { method: 'DELETE' });
          loadProductsTab();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  } catch (err) {
    tabContent.innerHTML = `<div class="alert alert-error">${err.message}</div>`;
  }
}

// ---------------- PRODUCT MODAL ----------------
const productModal = document.getElementById('product-modal');
const productForm = document.getElementById('product-form');

function openProductModal(product = null) {
  document.getElementById('product-modal-message').innerHTML = '';
  document.getElementById('product-modal-title').textContent = product ? 'Edit Product' : 'Add Product';
  document.getElementById('product-id').value = product ? product.id : '';
  document.getElementById('product-name').value = product ? product.name : '';
  document.getElementById('product-description').value = product ? product.description : '';
  document.getElementById('product-price').value = product ? product.price : '';
  document.getElementById('product-stock').value = product ? product.stock : '';
  document.getElementById('product-category').value = product ? product.category : '';
  document.getElementById('product-image').value = '';
  productModal.classList.remove('hidden');
}

document.getElementById('product-modal-cancel').addEventListener('click', () => {
  productModal.classList.add('hidden');
});

productForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('product-id').value;
  const messageEl = document.getElementById('product-modal-message');

  const formData = new FormData();
  formData.append('name', document.getElementById('product-name').value);
  formData.append('description', document.getElementById('product-description').value);
  formData.append('price', document.getElementById('product-price').value);
  formData.append('stock', document.getElementById('product-stock').value);
  formData.append('category', document.getElementById('product-category').value);

  const fileInput = document.getElementById('product-image');
  if (fileInput.files[0]) formData.append('image', fileInput.files[0]);

  try {
    if (id) {
      await apiFetch(`/products/${id}`, { method: 'PUT', body: formData });
    } else {
      await apiFetch('/products', { method: 'POST', body: formData });
    }
    productModal.classList.add('hidden');
    loadProductsTab();
  } catch (err) {
    messageEl.innerHTML = `<div class="alert alert-error">${err.message}</div>`;
  }
});

// ===================== ORDERS TAB =====================
async function loadOrdersTab() {
  tabContent.innerHTML = '<p>Loading orders...</p>';
  try {
    const orders = await apiFetch('/orders/admin/all');
    tabContent.innerHTML = `
      <h2 style="margin-top:0;">Orders</h2>
      ${orders.length === 0 ? '<p>No orders yet.</p>' : orders.map((order) => `
        <div class="order-card">
          <div class="order-header">
            <div>
              <strong>Order #${order.id}</strong><br>
              <span style="font-size:13px; color:var(--muted);">${escapeHtml(order.customer_name)} (${escapeHtml(order.customer_email)})</span><br>
              <span style="font-size:13px; color:var(--muted);">${formatDate(order.created_at)}</span>
            </div>
            <div style="text-align:right;">
              <strong>${formatPrice(order.total_amount)}</strong><br>
              <select data-order-id="${order.id}" class="status-select" style="margin-top:6px; padding:6px; border-radius:6px; border:1px solid var(--border);">
                ${['pending','paid','shipped','delivered','cancelled'].map((s) => `<option value="${s}" ${s === order.status ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
          </div>
          <div>
            ${order.items.map((item) => `
              <div class="order-item-row">
                <img src="${escapeHtml(item.image_url || '/images/placeholder.svg')}" alt="${escapeHtml(item.name)}">
                <div style="flex:1;">${escapeHtml(item.name)} &times; ${item.quantity}</div>
                <div>${formatPrice(item.price * item.quantity)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `).join('')}
    `;

    tabContent.querySelectorAll('.status-select').forEach((select) => {
      select.addEventListener('change', async () => {
        try {
          await apiFetch(`/orders/admin/${select.dataset.orderId}/status`, { method: 'PUT', body: JSON.stringify({ status: select.value }) });
        } catch (err) {
          alert(err.message);
          loadOrdersTab();
        }
      });
    });
  } catch (err) {
    tabContent.innerHTML = `<div class="alert alert-error">${err.message}</div>`;
  }
}

// ===================== USERS TAB =====================
async function loadUsersTab() {
  tabContent.innerHTML = '<p>Loading users...</p>';
  try {
    const users = await apiFetch('/admin/users');
    const currentUser = getUser();

    tabContent.innerHTML = `
      <h2 style="margin-top:0;">Users</h2>
      <table class="admin-table">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th><th>Actions</th></tr></thead>
        <tbody>
          ${users.map((u) => `
            <tr>
              <td>${escapeHtml(u.name)}</td>
              <td>${escapeHtml(u.email)}</td>
              <td>
                <select data-role-id="${u.id}" ${u.id === currentUser.id ? 'disabled' : ''} style="padding:4px; border-radius:6px; border:1px solid var(--border);">
                  <option value="customer" ${u.role === 'customer' ? 'selected' : ''}>customer</option>
                  <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>admin</option>
                </select>
              </td>
              <td>${formatDate(u.created_at)}</td>
              <td>
                <button class="btn btn-danger btn-sm" data-delete-user="${u.id}" ${u.id === currentUser.id ? 'disabled' : ''}>Delete</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    tabContent.querySelectorAll('[data-role-id]').forEach((select) => {
      select.addEventListener('change', async () => {
        try {
          await apiFetch(`/admin/users/${select.dataset.roleId}/role`, { method: 'PUT', body: JSON.stringify({ role: select.value }) });
        } catch (err) {
          alert(err.message);
          loadUsersTab();
        }
      });
    });

    tabContent.querySelectorAll('[data-delete-user]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this user? This cannot be undone.')) return;
        try {
          await apiFetch(`/admin/users/${btn.dataset.deleteUser}`, { method: 'DELETE' });
          loadUsersTab();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  } catch (err) {
    tabContent.innerHTML = `<div class="alert alert-error">${err.message}</div>`;
  }
}

// Initial load
loadDashboard();
