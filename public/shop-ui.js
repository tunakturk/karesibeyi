/* Karesi Beyi – ortak ürün vitrini: kart, hızlı bakış penceresi ve bildirim.
   Ana sayfa (script.js) ve ürünler sayfası (products-page.js) bu dosyayı kullanır.
   Ürün verisi admin panelinden gelir; burada yalnızca görünüm üretilir. */
(function () {
  const CATEGORIES = [
    { id: "unlu-mamuller", title: "Unlu Mamüller", tagline: "Ev usulü lezzetler, sıcacık sofralar.", color: "#b5651d", tint: "#f8ecdc" },
    { id: "kuruyemisler", title: "Kuruyemişler", tagline: "Çıtır çıtır, avuç avuç keyif.", color: "#8a5a2b", tint: "#f4e8da" },
    { id: "cekirdekler", title: "Çekirdekler", tagline: "Sohbetin, maçın, yolun vazgeçilmezi.", color: "#5f7a2e", tint: "#eef2df" },
    { id: "kurabiyeler", title: "Kurabiyeler", tagline: "Çayın en tatlı eşlikçisi.", color: "#b04c71", tint: "#f9e8ee" },
    { id: "helvalar", title: "Helvalar", tagline: "Geleneksel tadıyla gönül tatlısı.", color: "#946516", tint: "#f7eed9" },
    { id: "drajeler", title: "Drajeler", tagline: "Renkli, çıtır, paylaşmalık.", color: "#66529a", tint: "#eeeaf7" },
    { id: "kolonyalar", title: "Kolonyalar", tagline: "Ferahlığın en Balıkesirli hali.", color: "#2f6f86", tint: "#e5f1f5" }
  ];
  const LOW_STOCK = 10;

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const money = (n) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Number(n || 0));
  const category = (p) => CATEGORIES.find((c) => c.id === p.category) || CATEGORIES[0];

  // "Kesme Erişte 400g" -> { title: "Kesme Erişte", size: "400 g" }
  function splitName(name) {
    const text = String(name || "").trim();
    const m = text.match(/\s*(\d+(?:[.,]\d+)?)\s*(g|gr|kg|cc|ml|lt|l)\.?$/i);
    if (!m) return { title: text, size: "" };
    const unit = m[2].toLowerCase() === "gr" ? "g" : m[2].toLowerCase();
    return { title: text.slice(0, m.index).trim(), size: `${m[1]} ${unit}` };
  }

  function state(p) {
    const stock = Number(p.stock);
    if (Number(p.price) <= 0) return "noprice";
    if (stock <= 0) return "out";
    if (stock <= LOW_STOCK) return "low";
    return "ok";
  }
  const canBuy = (p) => state(p) === "ok" || state(p) === "low";

  // Kısa açıklama: ilk paragraf, "Gramaj:/Ürün:" gibi bilgi satırları hariç.
  function shortText(p) {
    const lines = String(p.description || "").split(/\n+/).map((l) => l.trim())
      .filter((l) => l && !/^(gramaj|ürün|içindekiler)\s*:/i.test(l));
    return lines[0] || category(p).tagline;
  }

  // Stokta olanlar önce, tükenenler sona; kendi içinde admin sırası korunur.
  function sortForDisplay(list) {
    const rank = { ok: 0, low: 0, noprice: 1, out: 2 };
    return list.map((p, i) => [p, i]).sort((a, b) => (rank[state(a[0])] - rank[state(b[0])]) || (a[1] - b[1])).map((x) => x[0]);
  }

  function buttonLabel(p) {
    const s = state(p);
    if (s === "out") return "Tükendi";
    if (s === "noprice") return "Fiyat yakında";
    return "Sepete Ekle";
  }

  function card(p) {
    const c = category(p);
    const { title, size } = splitName(p.name);
    const s = state(p);
    const flag = s === "out" ? `<span class="kb-flag kb-flag-out">Tükendi</span>`
      : s === "low" ? `<span class="kb-flag kb-flag-low">Son ${Number(p.stock)} adet</span>` : "";
    return `
      <article class="kb-card${s === "out" ? " is-out" : ""}" style="--cat:${c.color};--tint:${c.tint}">
        <button type="button" class="kb-media" data-quick="${esc(p.id)}" aria-label="${esc(p.name)} ürününe yakından bak">
          <img loading="lazy" src="${esc(p.image_url || "assets/logo.png")}" alt="${esc(p.name)}">
          <span class="kb-chip">${esc(c.title)}</span>
          ${size ? `<span class="kb-size">${esc(size)}</span>` : ""}
          ${flag}
          <span class="kb-peek" aria-hidden="true">Yakından bak</span>
        </button>
        <div class="kb-body">
          <h3 class="kb-title"><button type="button" data-quick="${esc(p.id)}">${esc(title)}</button></h3>
          <p class="kb-desc">${esc(shortText(p))}</p>
          <div class="kb-buy">
            <span class="kb-price">${Number(p.price) > 0 ? money(p.price) : ""}</span>
            <button type="button" class="kb-add" data-add="${esc(p.id)}" ${canBuy(p) ? "" : "disabled"}>
              ${canBuy(p) ? `<span aria-hidden="true">+</span> ` : ""}${buttonLabel(p)}
            </button>
          </div>
        </div>
      </article>`;
  }


  // Görselin zemini dolu mu (fotoğraf) yoksa şeffaf mı (dekupe)? Dolu zeminli
  // fotoğraflar kart alanını kaplar, şeffaf olanlar renkli zeminde serbest durur.
  function classifyImage(img) {
    if (!img || img.dataset.kbChecked || !img.complete || !img.naturalWidth) return;
    img.dataset.kbChecked = "1";
    try {
      const c = document.createElement("canvas");
      c.width = 24; c.height = 24;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, 24, 24);
      const d = ctx.getImageData(0, 0, 24, 24).data;
      const alphaAt = (x, y) => d[(y * 24 + x) * 4 + 3];
      const opaque = [[0, 0], [23, 0], [0, 23], [23, 23], [12, 0], [0, 12]].every(([x, y]) => alphaAt(x, y) > 250);
      img.classList.toggle("kb-photo", opaque);
    } catch (e) { /* farklı kaynaktan gelen görselde okunamaz; varsayılan görünüm kalır */ }
  }
  const IMG_SCOPE = ".kb-media img, .kb-cat img, .kb-qv-media img";
  document.addEventListener("load", (e) => {
    if (e.target.matches && e.target.matches(IMG_SCOPE)) classifyImage(e.target);
  }, true);
  function scanImages(root = document) {
    root.querySelectorAll(IMG_SCOPE).forEach((img) => { if (img.complete) classifyImage(img); });
  }

  // ---- Hızlı bakış penceresi ----
  let qv, lastFocus, currentAdd;
  function ensureQuickView() {
    if (qv) return qv;
    qv = document.createElement("div");
    qv.className = "kb-qv";
    qv.setAttribute("aria-hidden", "true");
    qv.innerHTML = `
      <div class="kb-qv-box" role="dialog" aria-modal="true" aria-labelledby="kbQvTitle">
        <button type="button" class="kb-qv-close" aria-label="Kapat">×</button>
        <div class="kb-qv-media"><img alt=""></div>
        <div class="kb-qv-info">
          <span class="kb-qv-cat"></span>
          <h2 id="kbQvTitle"></h2>
          <div class="kb-qv-meta"></div>
          <p class="kb-qv-desc"></p>
          <div class="kb-qv-buy">
            <span class="kb-qv-price"></span>
            <button type="button" class="kb-add kb-qv-add"></button>
          </div>
          <p class="kb-qv-note"></p>
        </div>
      </div>`;
    document.body.appendChild(qv);
    qv.addEventListener("click", (e) => { if (e.target === qv || e.target.closest(".kb-qv-close")) closeQuickView(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && qv.classList.contains("open")) closeQuickView(); });
    qv.querySelector(".kb-qv-add").addEventListener("click", (e) => {
      const id = e.currentTarget.dataset.add;
      if (currentAdd && id) { currentAdd(id); closeQuickView(); }
    });
    return qv;
  }

  function openQuickView(p, onAdd) {
    const box = ensureQuickView();
    const c = category(p);
    const { title, size } = splitName(p.name);
    const s = state(p);
    currentAdd = onAdd;
    lastFocus = document.activeElement;
    box.style.setProperty("--cat", c.color);
    box.style.setProperty("--tint", c.tint);
    const img = box.querySelector(".kb-qv-media img");
    delete img.dataset.kbChecked;
    img.classList.remove("kb-photo");
    img.src = p.image_url || "assets/logo.png";
    img.alt = p.name;
    box.querySelector(".kb-qv-cat").textContent = c.title;
    box.querySelector("#kbQvTitle").textContent = title;
    box.querySelector(".kb-qv-meta").innerHTML = [
      size ? `<span>${esc(size)}</span>` : "",
      `<span>Karesi Beyi</span>`
    ].join("");
    box.querySelector(".kb-qv-desc").textContent = String(p.description || "").trim() || c.tagline;
    box.querySelector(".kb-qv-price").textContent = Number(p.price) > 0 ? money(p.price) : "";
    const add = box.querySelector(".kb-qv-add");
    add.dataset.add = p.id;
    add.disabled = !canBuy(p);
    add.textContent = canBuy(p) ? "+ Sepete Ekle" : buttonLabel(p);
    box.querySelector(".kb-qv-note").textContent = s === "low" ? `Stokta son ${Number(p.stock)} adet kaldı.` : s === "out" ? "Bu ürün şu an stokta yok." : "";
    box.classList.add("open");
    box.setAttribute("aria-hidden", "false");
    document.body.classList.add("kb-lock");
    box.querySelector(".kb-qv-close").focus();
  }

  function closeQuickView() {
    if (!qv) return;
    qv.classList.remove("open");
    qv.setAttribute("aria-hidden", "true");
    document.body.classList.remove("kb-lock");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  // Kart tıklamalarını tek yerden yönetir.
  function bind(container, { getProduct, onAdd }) {
    container.addEventListener("click", (e) => {
      const add = e.target.closest("[data-add]");
      if (add && container.contains(add)) {
        if (!add.disabled) { onAdd(add.dataset.add); flashAdded(add); }
        return;
      }
      const quick = e.target.closest("[data-quick]");
      if (quick && container.contains(quick)) {
        const p = getProduct(quick.dataset.quick);
        if (p) openQuickView(p, onAdd);
      }
    });
  }

  function flashAdded(button) {
    const html = button.innerHTML;
    button.classList.add("added");
    button.textContent = "✓ Sepette";
    setTimeout(() => { button.classList.remove("added"); button.innerHTML = html; }, 1400);
  }

  // ---- Bildirim ----
  let toastTimer;
  function toast(message, action) {
    let el = document.querySelector(".kb-toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "kb-toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    el.innerHTML = `<span>${esc(message)}</span>${action ? `<a href="${esc(action.href)}">${esc(action.label)}</a>` : ""}`;
    if (action && action.onClick) {
      el.querySelector("a").addEventListener("click", (e) => { e.preventDefault(); action.onClick(); el.classList.remove("show"); });
    }
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  window.ShopUI = { scanImages, CATEGORIES, category, splitName, state, canBuy, sortForDisplay, card, bind, openQuickView, closeQuickView, toast, esc, money };
})();
