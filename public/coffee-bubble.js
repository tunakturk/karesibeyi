// Türk Kahvesi yüzen balonu: sayfa aşağı kaydıkça ana görseldeki kahve balonu
// sağ alt köşeye "uçar" ve sayfayı takip eder. Tıklanınca "Daha önce denediniz mi?" kartı açılır.
(function () {
  const hero = document.querySelector(".hero-visual");
  if (!hero) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const WA = "https://wa.me/905402802110?text=" + encodeURIComponent("Merhaba, Karesi Beyi Türk Kahvesi hakkında bilgi almak istiyorum.");

  const wrap = document.createElement("div");
  wrap.className = "kb-coffee";
  wrap.innerHTML = `
    <button class="kb-coffee-btn" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="kbCoffeeCard" aria-label="Türk Kahvesi: daha önce denediniz mi?">
      <span class="kb-coffee-ring" aria-hidden="true">
        <svg viewBox="0 0 120 120" focusable="false">
          <defs><path id="kbCoffeeArc" d="M60,60 m-52,0 a52,52 0 1,1 104,0 a52,52 0 1,1 -104,0"/></defs>
          <text><textPath href="#kbCoffeeArc">TÜRK KAHVESİ • KARESİ BEYİ • </textPath></text>
        </svg>
      </span>
      <span class="kb-coffee-img"><img src="assets/kuruyemisler/turk-kahvesi-balon.jpg" alt="" width="240" height="240" loading="lazy"></span>
      <span class="kb-coffee-dot" aria-hidden="true"></span>
    </button>
    <span class="kb-coffee-tip" aria-hidden="true">Daha önce denediniz mi?</span>`;

  const card = document.createElement("div");
  card.className = "kb-coffee-card";
  card.id = "kbCoffeeCard";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "false");
  card.setAttribute("aria-labelledby", "kbCoffeeQ");
  card.setAttribute("aria-hidden", "true");
  card.innerHTML = `
    <button class="kb-coffee-close" type="button" aria-label="Kapat">×</button>
    <div class="kb-coffee-media"><img src="assets/kuruyemisler/turk-kahvesi-kart.jpg" alt="Karesi Beyi Türk Kahvesi paketi" loading="lazy"></div>
    <div class="kb-coffee-body">
      <h2 class="kb-coffee-q" id="kbCoffeeQ">Daha önce denediniz mi?</h2>
      <p class="kb-coffee-name">Karesi Beyi Türk Kahvesi <span>90 g</span></p>
      <p class="kb-coffee-desc">Taş değirmende öğütülmüş, yumuşak içimli hatır kahvesi. Köpüğü bol, tadı damakta kalan bir fincan için.</p>
      <div class="kb-coffee-actions">
        <button class="kb-coffee-primary" type="button" data-coffee-open>Ürünü İncele</button>
        <a class="kb-coffee-ghost" href="${WA}" target="_blank" rel="noopener noreferrer">WhatsApp'tan Sor</a>
      </div>
    </div>`;

  document.body.append(wrap, card);
  const btn = wrap.querySelector(".kb-coffee-btn");
  const closeBtn = card.querySelector(".kb-coffee-close");
  let visible = false, hinted = false;

  // ana görselden köşeye uçuş
  function fly(toCorner) {
    if (reduce || !wrap.animate) return;
    const from = (hero.querySelector(".hero-img") || hero).getBoundingClientRect();
    const to = wrap.getBoundingClientRect();
    if (!from.width || !to.width) return;
    const dx = (from.left + from.width / 2) - (to.left + to.width / 2);
    const dy = (from.top + from.height / 2) - (to.top + to.height / 2);
    const s = Math.max(0.2, Math.min(from.width / to.width, 6));
    const heroFrame = { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0.35 };
    const cornerFrame = { transform: "translate(0,0) scale(1)", opacity: 1 };
    wrap.animate(toCorner ? [heroFrame, cornerFrame] : [cornerFrame, heroFrame],
      { duration: toCorner ? 650 : 420, easing: "cubic-bezier(.2,.8,.25,1)" });
  }

  function show() {
    if (visible) return;
    visible = true;
    wrap.classList.add("show");
    fly(true);
    if (!hinted) {
      hinted = true;
      setTimeout(() => { if (visible && !card.classList.contains("open")) wrap.classList.add("hint"); }, 900);
      setTimeout(() => wrap.classList.remove("hint"), 4800);
    }
  }
  function hide() {
    if (!visible) return;
    visible = false;
    closeCard(false);
    fly(false);
    wrap.classList.remove("show", "hint");
  }

  function openCard() {
    card.classList.add("open");
    wrap.classList.add("open");
    wrap.classList.remove("hint");
    card.setAttribute("aria-hidden", "false");
    btn.setAttribute("aria-expanded", "true");
    closeBtn.focus({ preventScroll: true });
  }
  function closeCard(returnFocus = true) {
    if (!card.classList.contains("open")) return;
    card.classList.remove("open");
    wrap.classList.remove("open");
    card.setAttribute("aria-hidden", "true");
    btn.setAttribute("aria-expanded", "false");
    if (returnFocus && visible) btn.focus({ preventScroll: true });
  }

  btn.addEventListener("click", () => (card.classList.contains("open") ? closeCard() : openCard()));
  closeBtn.addEventListener("click", () => closeCard());
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCard(); });
  document.addEventListener("click", (e) => {
    if (card.classList.contains("open") && !card.contains(e.target) && !wrap.contains(e.target)) closeCard(false);
  });

  // "Ürünü İncele": ürün listede varsa hızlı bakışı aç, yoksa ürünler sayfasına git
  card.querySelector("[data-coffee-open]").addEventListener("click", () => {
    let list = [];
    try { list = typeof products !== "undefined" ? products : []; } catch (_) { list = []; }
    const p = list.find((x) => /kahve/i.test(x.name || ""));
    closeCard(false);
    if (p && window.ShopUI) {
      window.ShopUI.openQuickView(p, typeof addToCart === "function" ? addToCart : undefined);
    } else {
      location.href = "/products.html";
    }
  });

  // ana görsel ekrandan çıkınca balonu göster
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      entry.intersectionRatio >= 0.15 ? hide() : show();
    }, { threshold: [0, 0.15, 0.3] }).observe(hero);
  } else {
    window.addEventListener("scroll", () => (window.scrollY > 500 ? show() : hide()), { passive: true });
  }
})();
