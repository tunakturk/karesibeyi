const API_BASE = "";
const UI = window.ShopUI;
let products = [];
let cart = JSON.parse(localStorage.getItem("kb_cart") || "[]");

const params = new URLSearchParams(location.search);
let selectedCategory = UI.CATEGORIES.some((c) => c.id === params.get("kategori")) ? params.get("kategori") : "all";
let sortBy = "onerilen";

const $ = (selector) => document.querySelector(selector);

function countFor(id) {
  return id === "all" ? products.length : products.filter((p) => UI.category(p).id === id).length;
}

function renderFilters() {
  const options = [["all", "Tümü"], ...UI.CATEGORIES.filter((c) => !products.length || countFor(c.id)).map((c) => [c.id, c.title])];
  $("#categoryFilters").innerHTML = options.map(([id, label]) => `
    <button class="catalog-filter ${id === selectedCategory ? "active" : ""}" data-category="${id}" type="button" aria-pressed="${id === selectedCategory}">
      ${label}${products.length ? `<span class="kb-filter-count">${countFor(id)}</span>` : ""}
    </button>`).join("");
}

function sorted(list) {
  const copy = [...list];
  const name = (p) => UI.splitName(p.name).title;
  if (sortBy === "fiyat-artan") return UI.sortForDisplay(copy.sort((a, b) => Number(a.price) - Number(b.price)));
  if (sortBy === "fiyat-azalan") return UI.sortForDisplay(copy.sort((a, b) => Number(b.price) - Number(a.price)));
  if (sortBy === "isim") return UI.sortForDisplay(copy.sort((a, b) => name(a).localeCompare(name(b), "tr-TR")));
  return UI.sortForDisplay(copy);
}

function renderProducts() {
  const query = $("#productSearch").value.trim().toLocaleLowerCase("tr-TR");
  const visible = products.filter((p) => {
    const matchesCategory = selectedCategory === "all" || UI.category(p).id === selectedCategory;
    const haystack = `${p.name} ${p.description || ""} ${UI.category(p).title}`.toLocaleLowerCase("tr-TR");
    return matchesCategory && haystack.includes(query);
  });
  $("#catalogGrid").innerHTML = visible.length
    ? sorted(visible).map(UI.card).join("")
    : `<div class="catalog-empty">Aramanızla eşleşen ürün bulunamadı.</div>`;
  UI.scanImages($("#catalogGrid"));
  $("#resultCount").textContent = `${visible.length} ürün`;
}

function selectCategory(id) {
  selectedCategory = id;
  const url = new URL(location.href);
  if (id === "all") url.searchParams.delete("kategori");
  else url.searchParams.set("kategori", id);
  history.replaceState(null, "", url);
  renderFilters();
  renderProducts();
}

function addToCart(id) {
  const product = products.find((item) => item.id === id);
  if (!product || !UI.canBuy(product)) return;
  const row = cart.find((item) => item.id === id);
  if (row) row.qty = Math.min(row.qty + 1, Number(product.stock));
  else cart.push({ id, qty: 1 });
  localStorage.setItem("kb_cart", JSON.stringify(cart));
  updateCartCount();
  UI.toast(`${product.name} sepete eklendi.`, { href: "/?sepet=1", label: "Sepete git" });
}

function updateCartCount() {
  $("#catalogCartCount").textContent = cart.reduce((sum, row) => sum + row.qty, 0);
}

$("#productSearch").oninput = renderProducts;
$("#sortSelect").onchange = (event) => { sortBy = event.target.value; renderProducts(); };
$("#categoryFilters").addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (button) selectCategory(button.dataset.category);
});
UI.bind($("#catalogGrid"), { getProduct: (id) => products.find((p) => p.id === id), onAdd: addToCart });

$("#year").textContent = new Date().getFullYear();
$("#menuToggle").onclick = () => {
  const nav = $("#siteNav");
  const isOpen = nav.classList.toggle("open");
  $("#menuToggle").setAttribute("aria-expanded", String(isOpen));
};

renderFilters();
updateCartCount();
fetch(`${API_BASE}/api/products`).then(async (response) => {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Ürünler yüklenemedi.");
  products = data.products || [];
  renderFilters();
  renderProducts();
}).catch((error) => {
  $("#catalogGrid").innerHTML = `<div class="catalog-empty">${UI.esc(error.message)}</div>`;
});
