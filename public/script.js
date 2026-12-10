const API_BASE = "";
let products = [];
let cart = JSON.parse(localStorage.getItem("kb_cart") || "[]");
const UI = window.ShopUI;

const $ = (s) => document.querySelector(s);
const money = (n) => new Intl.NumberFormat("tr-TR", {
  style: "currency",
  currency: "TRY"
}).format(Number(n || 0));

const saveCart = () => localStorage.setItem("kb_cart", JSON.stringify(cart));

function updateHeaderOnScroll() {
  $(".site-header").classList.toggle("scrolled", window.scrollY > 24);
}

async function loadProducts() {
  const res = await fetch(`${API_BASE}/api/products`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Ürünler yüklenemedi.");
  products = data.products || [];
  renderCategoryMarquee();

  cart = cart.filter(row => {
    const p = products.find(x => x.id === row.id);
    return p && p.active && Number(p.stock) > 0;
  });

  saveCart();
  renderProducts();
  renderCart();
}

function renderProducts() {
  const el = $("#productGrid");
  if (!products.length) {
    el.innerHTML = `<div class="empty">Henüz satışa açık ürün bulunmuyor.</div>`;
    return;
  }

  const groups = UI.CATEGORIES
    .map((category) => ({ category, items: UI.sortForDisplay(products.filter((p) => UI.category(p).id === category.id)) }))
    .filter((group) => group.items.length);

  const tiles = groups.map(({ category, items }) => {
    const cover = items.find(UI.canBuy) || items[0];
    return `
      <a class="kb-cat" href="/products.html?kategori=${category.id}" style="--cat:${category.color};--tint:${category.tint}">
        <img loading="lazy" src="${UI.esc(cover.image_url || "assets/logo.png")}" alt="">
        <strong>${category.title}</strong>
        <span>${items.length} ürün →</span>
      </a>`;
  }).join("");

  const rows = groups.map(({ category, items }) => `
    <section class="kb-row" aria-labelledby="row-${category.id}">
      <div class="kb-row-head">
        <div>
          <h3 id="row-${category.id}">${category.title}</h3>
          <p>${category.tagline}</p>
        </div>
        <div class="kb-row-tools">
          <a href="/products.html?kategori=${category.id}">Tümünü gör →</a>
          ${items.length > 1 ? `
            <button type="button" class="kb-arrow" data-scroll="-1" aria-label="Önceki ${category.title} ürünleri">‹</button>
            <button type="button" class="kb-arrow" data-scroll="1" aria-label="Sonraki ${category.title} ürünleri">›</button>` : ""}
        </div>
      </div>
      <div class="kb-scroller" tabindex="0" aria-label="${category.title} ürünleri">
        ${items.map(UI.card).join("")}
      </div>
    </section>`).join("");

  el.innerHTML = `<nav class="kb-cats" aria-label="Ürün kategorileri">${tiles}</nav><div class="kb-rows">${rows}</div>`;
  UI.scanImages(el);
}

function renderCategoryMarquee() {
  const titles = UI.CATEGORIES.filter((c) => products.some((p) => UI.category(p).id === c.id)).map((c) => c.title);
  const marquee = $("#categoryMarquee");
  if (!titles.length || !marquee) return;
  marquee.replaceChildren(...titles.concat(titles).map((title) => {
    const item = document.createElement("span");
    item.textContent = title;
    return item;
  }));
}

function addToCart(id) {
  const p = products.find(x => x.id === id);
  if (!p || Number(p.price) <= 0) return;

  const row = cart.find(x => x.id === id);
  if (row) row.qty += 1;
  else cart.push({ id, qty: 1 });

  saveCart();
  renderCart();
  UI.toast(`${p.name} sepete eklendi.`, { href: "#", label: "Sepeti gör", onClick: openCart });
}

function changeQty(id, delta) {
  const row = cart.find(x => x.id === id);
  const p = products.find(x => x.id === id);
  if (!row || !p) return;

  row.qty += delta;
  if (row.qty <= 0) cart = cart.filter(x => x.id !== id);
  if (row.qty > Number(p.stock)) row.qty = Number(p.stock);

  saveCart();
  renderCart();
}

function renderCart() {
  const el = $("#cartItems");
  let total = 0;
  let count = 0;

  if (!cart.length) {
    el.innerHTML = `<div class="empty">Sepetiniz boş.</div>`;
  } else {
    el.innerHTML = cart.map(row => {
      const p = products.find(x => x.id === row.id);
      if (!p) return "";

      total += Number(p.price) * row.qty;
      count += row.qty;

      return `
        <div class="cart-row">
          <img src="${escapeHtml(p.image_url || "assets/logo.png")}" alt="">
          <div>
            <strong>${escapeHtml(p.name)}</strong>
            <div class="qty">
              <button onclick="changeQty('${escapeHtml(p.id)}',-1)">−</button>
              ${row.qty}
              <button onclick="changeQty('${escapeHtml(p.id)}',1)">+</button>
            </div>
          </div>
          <strong>${money(Number(p.price) * row.qty)}</strong>
        </div>
      `;
    }).join("");
  }

  $("#cartTotal").textContent = money(total);
  $("#cartCount").textContent = count;
  $("#checkoutBtn").disabled = !cart.length;
}

function openCart() {
  $("#cartDrawer").classList.add("open");
  $("#cartDrawer").setAttribute("aria-hidden", "false");
}

function closeCart() {
  $("#cartDrawer").classList.remove("open");
  $("#cartDrawer").setAttribute("aria-hidden", "true");
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[m]));
}

$("#openCart").onclick = openCart;
$("#closeCart").onclick = closeCart;
window.addEventListener("scroll", updateHeaderOnScroll, { passive: true });
updateHeaderOnScroll();
$("#menuToggle").onclick = () => {
  const nav = $("#siteNav");
  const isOpen = nav.classList.toggle("open");
  $("#menuToggle").setAttribute("aria-expanded", String(isOpen));
  $("#menuToggle").setAttribute("aria-label", isOpen ? "Menüyü kapat" : "Menüyü aç");
};

UI.bind($("#productGrid"), {
  getProduct: (id) => products.find((p) => p.id === id),
  onAdd: addToCart
});
$("#productGrid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-scroll]");
  if (!button) return;
  const scroller = button.closest(".kb-row").querySelector(".kb-scroller");
  scroller.scrollBy({ left: Number(button.dataset.scroll) * scroller.clientWidth * 0.9, behavior: "smooth" });
});

document.querySelectorAll("#siteNav a").forEach((link) => {
  link.onclick = () => {
    $("#siteNav").classList.remove("open");
    $("#menuToggle").setAttribute("aria-expanded", "false");
    $("#menuToggle").setAttribute("aria-label", "Menüyü aç");
  };
});

$("#checkoutBtn").onclick = () => {
  closeCart();
  $("#checkoutModal").classList.add("open");
};

$("#closeCheckout").onclick = () => {
  $("#checkoutModal").classList.remove("open");
};

$("#checkoutForm").onsubmit = async (event) => {
  event.preventDefault();

  const msg = $("#checkoutMessage");
  msg.className = "";
  msg.textContent = "Sipariş hazırlanıyor...";

  const customer = Object.fromEntries(new FormData(event.target).entries());
  const items = cart.map(row => ({
    product_id: row.id,
    qty: row.qty
  }));

  try {
    const res = await fetch(`${API_BASE}/api/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customer, items })
    });

    const out = await res.json();

    if (!res.ok) throw new Error(out.error || "Sipariş oluşturulamadı.");

    if (out.payment_url) {
      location.href = out.payment_url;
      return;
    }

    msg.className = "success";
    msg.textContent = `Siparişiniz alındı. Sipariş numaranız: ${out.order_id}`;

    cart = [];
    saveCart();
    renderCart();
    event.target.reset();
  } catch (error) {
    msg.className = "error";
    msg.textContent = error.message;
  }
};

$("#year").textContent = new Date().getFullYear();

if (new URLSearchParams(location.search).has("sepet")) openCart();

loadProducts().catch((error) => {
  $("#productGrid").innerHTML = `<div class="empty">${escapeHtml(error.message)}</div>`;
});
