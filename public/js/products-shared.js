// Renders a single product card. Used on home, products, and wishlist pages.
function renderProductCard(p, options = {}) {
  const inStock = p.stock > 0;
  const img = p.image_url || '/images/placeholder.svg';

  return `
    <div class="product-card" data-id="${p.id}">
      <div class="img-wrap">
        <a href="/product.html?id=${p.id}"><img src="${escapeHtml(img)}" alt="${escapeHtml(p.name)}" loading="lazy"></a>
        ${isLoggedIn() ? `<button class="wishlist-btn" title="Add to wishlist" data-action="wishlist" data-id="${p.id}">🤍</button>` : ''}
      </div>
      <div class="info">
        <div class="category-tag">${escapeHtml(p.category || 'General')}</div>
        <h3><a href="/product.html?id=${p.id}" style="color:inherit;text-decoration:none;">${escapeHtml(p.name)}</a></h3>
        <div class="price">${formatPrice(p.price)}</div>
        <div class="stock-info ${inStock ? 'in-stock' : 'out-stock'}">${inStock ? `In stock (${p.stock})` : 'Out of stock'}</div>
        <button class="btn btn-primary btn-block btn-sm" data-action="add-cart" data-id="${p.id}" ${inStock ? '' : 'disabled'}>
          ${inStock ? 'Add to Cart' : 'Out of Stock'}
        </button>
      </div>
    </div>
  `;
}

// Attaches click handlers for "Add to Cart" and "Wishlist" buttons within a container
function attachProductCardEvents(container) {
  container.querySelectorAll('[data-action="add-cart"]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      const id = btn.dataset.id;
      if (!isLoggedIn()) {
        window.location.href = `/login.html?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
        return;
      }
      const originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Adding...';
      try {
        await apiFetch('/cart', { method: 'POST', body: JSON.stringify({ product_id: id, quantity: 1 }) });
        btn.textContent = 'Added ✓';
        renderHeader();
        setTimeout(() => { btn.textContent = originalText; btn.disabled = false; }, 1200);
      } catch (err) {
        alert(err.message);
        btn.textContent = originalText;
        btn.disabled = false;
      }
    });
  });

  container.querySelectorAll('[data-action="wishlist"]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      const id = btn.dataset.id;
      btn.disabled = true;
      try {
        await apiFetch('/wishlist', { method: 'POST', body: JSON.stringify({ product_id: id }) });
        btn.textContent = '❤️';
      } catch (err) {
        alert(err.message);
      } finally {
        btn.disabled = false;
      }
    });
  });
}
