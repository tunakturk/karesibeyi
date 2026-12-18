/**
 * Karesi Beyi - Cloudflare Worker + D1 + Static Assets
 * Ödeme sağlayıcısı bağlantısı bu sürümde bilinçli olarak eksiktir.
 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    try {
      if (url.pathname === "/api/products" && request.method === "GET")
        return publicProducts(env);

      if (url.pathname === "/api/checkout" && request.method === "POST")
        return checkout(request, env);

      if (url.pathname === "/api/admin/login" && request.method === "POST")
        return adminLogin(request, env);

      if (url.pathname === "/api/admin/me" && request.method === "GET")
        return adminMe(request, env);

      if (url.pathname === "/api/admin/logout" && request.method === "POST")
        return adminLogout(request, env);

      if (url.pathname === "/api/admin/products" && request.method === "GET")
        return adminProducts(request, env);

      if (url.pathname === "/api/admin/products" && request.method === "POST")
        return createProduct(request, env);

      if (url.pathname === "/api/admin/products/order" && request.method === "PUT")
        return reorderProducts(request, env);

      if (url.pathname.startsWith("/api/admin/products/") && url.pathname.endsWith("/active") && request.method === "PATCH") {
        const id = decodeURIComponent(url.pathname.split("/").slice(-2)[0]);
        return setProductActive(request, env, id);
      }

      if (url.pathname.startsWith("/api/admin/products/")) {
        const id = decodeURIComponent(url.pathname.split("/").pop());
        if (request.method === "PUT") return updateProduct(request, env, id);
        if (request.method === "DELETE") return deleteProduct(request, env, id);
      }

      if (url.pathname === "/api/admin/images" && request.method === "POST")
        return uploadImage(request, env);

      if (url.pathname.startsWith("/img/") && (request.method === "GET" || request.method === "HEAD"))
        return serveImage(request, env, url);

      if (url.pathname === "/api/admin/orders" && request.method === "GET")
        return adminOrders(request, env);

      if (url.pathname === "/api/admin/inventory" && request.method === "GET")
        return adminInventory(request, env);

      if (url.pathname.startsWith("/api/admin/orders/") && request.method === "PATCH") {
        const id = decodeURIComponent(url.pathname.split("/").pop());
        return updateOrder(request, env, id);
      }

      if (url.pathname === "/api/admin/settings" && request.method === "GET")
        return adminSettings(request, env);

      if (url.pathname === "/api/admin/settings" && request.method === "PUT")
        return updateSettings(request, env);

      if (url.pathname === "/admin" || url.pathname === "/admin/")
        return env.ASSETS.fetch(new Request(new URL("/admin.html", request.url), request));

      if (url.pathname === "/products" || url.pathname === "/products/" || url.pathname === "/urunler" || url.pathname === "/urunler/")
        return env.ASSETS.fetch(new Request(new URL("/products.html", request.url), request));

      if (url.pathname === "/qr1kartvizit" || url.pathname === "/qr1kartvizit/")
        return env.ASSETS.fetch(new Request(new URL("/qr1kartvizit.html", request.url), request));

      if (url.pathname === "/qr2kartvizit" || url.pathname === "/qr2kartvizit/")
        return env.ASSETS.fetch(new Request(new URL("/qr2kartvizit.html", request.url), request));

      return env.ASSETS.fetch(request);
    } catch (error) {
      console.error(error);
      return json({ error: "Sunucu hatası." }, 500);
    }
  }
};

async function publicProducts(env) {
  await ensureCategoryMigrations(env);
  const rows = await env.DB.prepare(`
    SELECT id, name, slug, description, price, stock, image_url, category, active
    FROM products
    WHERE active = 1
    ORDER BY sort_order ASC, created_at DESC
  `).all();

  return json({ products: rows.results || [] });
}

async function checkout(request, env) {
  const body = await request.json();

  const customer = body?.customer;
  const items = Array.isArray(body?.items) ? body.items : [];

  if (
    !customer?.name ||
    !customer?.phone ||
    !customer?.email ||
    !customer?.city ||
    !customer?.district ||
    !customer?.address ||
    !items.length
  ) {
    return json({ error: "Müşteri ve sipariş bilgileri eksik." }, 400);
  }

  const ids = [...new Set(items.map(x => String(x.product_id || ""))).filter(Boolean)];
  if (!ids.length) return json({ error: "Sepet geçersiz." }, 400);

  const placeholders = ids.map(() => "?").join(",");
  const productRows = await env.DB.prepare(`
    SELECT id, name, price, stock, active
    FROM products
    WHERE id IN (${placeholders})
  `).bind(...ids).all();

  const productMap = new Map((productRows.results || []).map(p => [p.id, p]));
  const normalizedItems = [];

  for (const item of items) {
    const product = productMap.get(String(item.product_id));
    const qty = Math.floor(Number(item.qty));

    if (!product || !product.active) {
      return json({ error: "Sepette satışa kapalı veya bulunamayan ürün var." }, 400);
    }
    if (!Number.isInteger(qty) || qty < 1) {
      return json({ error: "Geçersiz ürün adedi." }, 400);
    }
    if (qty > Number(product.stock)) {
      return json({ error: `${product.name} için yeterli stok yok.` }, 400);
    }

    normalizedItems.push({
      product_id: product.id,
      name: product.name,
      qty,
      unit_price: Number(product.price)
    });
  }

  const total = normalizedItems.reduce(
    (sum, item) => sum + item.unit_price * item.qty,
    0
  );

  const id = crypto.randomUUID();

  await env.DB.prepare(`
    INSERT INTO orders
    (id, customer_name, phone, email, city, district, address, note,
     total, status, payment_status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', 'pending', datetime('now'))
  `).bind(
    id,
    customer.name,
    customer.phone,
    customer.email,
    customer.city,
    customer.district,
    customer.address,
    customer.note || "",
    total
  ).run();

  for (const item of normalizedItems) {
    await env.DB.prepare(`
      INSERT INTO order_items
      (order_id, product_id, product_name, quantity, unit_price)
      VALUES (?, ?, ?, ?, ?)
    `).bind(
      id,
      item.product_id,
      item.name,
      item.qty,
      item.unit_price
    ).run();
  }

  // Gerçek kart ödemesi burada PayTR / iyzico ile bağlanacak.
  return json({
    ok: true,
    order_id: id,
    payment_url: null,
    payment_status: "pending"
  });
}

async function adminLogin(request, env) {
  const body = await request.json();

  if (!env.ADMIN_PASSWORD || body.password !== env.ADMIN_PASSWORD) {
    return json({ error: "Hatalı şifre." }, 401);
  }

  const token = crypto.randomUUID();

  await env.DB.prepare(`
    INSERT INTO admin_sessions (token, created_at)
    VALUES (?, datetime('now'))
  `).bind(token).run();

  return new Response(JSON.stringify({ ok: true }), {
    headers: {
      "content-type": "application/json;charset=UTF-8",
      "set-cookie": cookieHeader("kb_admin", token, 86400)
    }
  });
}

async function adminMe(request, env) {
  if (!await authenticated(request, env)) return json({ error: "Yetkisiz." }, 401);
  return json({ ok: true });
}

async function adminLogout(request, env) {
  const token = getCookie(request, "kb_admin");
  if (token) {
    await env.DB.prepare("DELETE FROM admin_sessions WHERE token = ?").bind(token).run();
  }

  return new Response(JSON.stringify({ ok: true }), {
    headers: {
      "content-type": "application/json;charset=UTF-8",
      "set-cookie": cookieHeader("kb_admin", "", 0)
    }
  });
}

async function adminProducts(request, env) {
  if (!await authenticated(request, env)) return json({ error: "Yetkisiz." }, 401);
  await ensureCategoryMigrations(env);

  const rows = await env.DB.prepare(`
    SELECT id, name, slug, description, price, stock, image_url, category, active,
           sort_order, created_at, updated_at
    FROM products
    ORDER BY sort_order ASC, created_at DESC
  `).all();

  return json({ products: rows.results || [] });
}

async function createProduct(request, env) {
  if (!await authenticated(request, env)) return json({ error: "Yetkisiz." }, 401);

  const body = await request.json();
  const name = String(body.name || "").trim();
  if (!name) return json({ error: "Ürün adı zorunlu." }, 400);

  const id = crypto.randomUUID();
  const slug = await uniqueSlug(env, body.slug || name);
  const now = new Date().toISOString();

  await env.DB.prepare(`
    INSERT INTO products
    (id, name, slug, description, price, stock, image_url, category, active, sort_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    id,
    name,
    slug,
    String(body.description || ""),
    safeNumber(body.price),
    safeInt(body.stock),
    String(body.image_url || ""),
    validCategory(body.category),
    body.active === false ? 0 : 1,
    await topSortOrder(env),
    now,
    now
  ).run();

  return json({ ok: true, id });
}

async function updateProduct(request, env, id) {
  if (!await authenticated(request, env)) return json({ error: "Yetkisiz." }, 401);

  const body = await request.json();
  await ensureProductSchema(env);
  const existing = await env.DB.prepare("SELECT id, active, sort_order FROM products WHERE id = ?").bind(id).first();
  if (!existing) return json({ error: "Ürün bulunamadı." }, 404);
  const active = body.active === false ? 0 : 1;
  // Pasif bir ürün aktif yapılınca listenin en üstüne çıkar.
  const sortOrder = active && !Number(existing.active) ? await topSortOrder(env) : existing.sort_order;

  const name = String(body.name || "").trim();
  if (!name) return json({ error: "Ürün adı zorunlu." }, 400);

  const slug = await uniqueSlug(env, body.slug || name, id);
  const now = new Date().toISOString();

  await env.DB.prepare(`
    UPDATE products
    SET name = ?, slug = ?, description = ?, price = ?, stock = ?,
        image_url = ?, category = ?, active = ?, sort_order = ?, updated_at = ?
    WHERE id = ?
  `).bind(
    name,
    slug,
    String(body.description || ""),
    safeNumber(body.price),
    safeInt(body.stock),
    String(body.image_url || ""),
    validCategory(body.category),
    active,
    sortOrder,
    now,
    id
  ).run();

  return json({ ok: true });
}

// Ürünü satışa aç/kapat. Pasiften aktife alınan ürün listenin en üstüne çıkar.
async function setProductActive(request, env, id) {
  if (!await authenticated(request, env)) return json({ error: "Yetkisiz." }, 401);
  await ensureProductSchema(env);

  const body = await request.json().catch(() => ({}));
  const existing = await env.DB.prepare("SELECT id, active FROM products WHERE id = ?").bind(id).first();
  if (!existing) return json({ error: "Ürün bulunamadı." }, 404);

  const active = body.active ? 1 : 0;
  const now = new Date().toISOString();
  if (active && !Number(existing.active)) {
    await env.DB.prepare("UPDATE products SET active = 1, sort_order = ?, updated_at = ? WHERE id = ?")
      .bind(await topSortOrder(env), now, id).run();
  } else {
    await env.DB.prepare("UPDATE products SET active = ?, updated_at = ? WHERE id = ?")
      .bind(active, now, id).run();
  }
  return json({ ok: true });
}

// Admin panelinde sürükle-bırak ile belirlenen sıra. Gönderilen ürünler (bir
// kategorinin ürünleri) kendi mevcut sıra numaralarını yeni düzene göre
// paylaşır; böylece diğer kategorilerin yerleri değişmez.
async function reorderProducts(request, env) {
  if (!await authenticated(request, env)) return json({ error: "Yetkisiz." }, 401);
  await ensureProductSchema(env);

  const body = await request.json().catch(() => ({}));
  const ids = Array.isArray(body.ids) ? [...new Set(body.ids.map(String))] : [];
  if (!ids.length || ids.length > 500) return json({ error: "Geçersiz sıralama." }, 400);

  const placeholders = ids.map(() => "?").join(",");
  const rows = await env.DB.prepare(`SELECT id, sort_order FROM products WHERE id IN (${placeholders})`)
    .bind(...ids).all();
  const found = rows.results || [];
  if (found.length !== ids.length) return json({ error: "Ürün bulunamadı." }, 404);

  const slots = found.map((r) => Number(r.sort_order)).sort((a, b) => a - b);
  // Eşit numara varsa (eski veri) sırayı bozmamak için ardışık yap.
  for (let i = 1; i < slots.length; i++) if (slots[i] <= slots[i - 1]) slots[i] = slots[i - 1] + 1;

  await env.DB.batch(ids.map((id, i) =>
    env.DB.prepare("UPDATE products SET sort_order = ? WHERE id = ?").bind(slots[i], id)
  ));
  return json({ ok: true });
}

async function topSortOrder(env) {
  await ensureProductSchema(env);
  const row = await env.DB.prepare("SELECT MIN(sort_order) AS m FROM products").first();
  return row && row.m !== null ? Number(row.m) - 1 : 0;
}

async function deleteProduct(request, env, id) {
  if (!await authenticated(request, env)) return json({ error: "Yetkisiz." }, 401);

  const orderItem = await env.DB.prepare(
    "SELECT 1 AS found FROM order_items WHERE product_id = ? LIMIT 1"
  ).bind(id).first();
  if (orderItem) {
    return json({ error: "Sipariş geçmişinde bulunan ürün silinemez. Ürünü satışa kapatabilirsiniz." }, 409);
  }

  await env.DB.prepare("DELETE FROM products WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

async function adminOrders(request, env) {
  if (!await authenticated(request, env)) return json({ error: "Yetkisiz." }, 401);

  const rows = await env.DB.prepare(`
    SELECT *
    FROM orders
    ORDER BY created_at DESC
    LIMIT 200
  `).all();

  return json({ orders: rows.results || [] });
}

async function adminInventory(request, env) {
  if (!await authenticated(request, env)) return json({ error: "Yetkisiz." }, 401);
  await ensureCategoryMigrations(env);

  const rows = await env.DB.prepare(`
    SELECT p.id, p.name, p.category, p.stock,
           COALESCE(s.sold, 0) AS sold,
           COALESCE(s.preparing, 0) AS preparing
    FROM products p
    LEFT JOIN (
      SELECT oi.product_id,
             SUM(CASE WHEN o.status IN ('paid', 'processing', 'shipped', 'completed')
                      THEN oi.quantity ELSE 0 END) AS sold,
             SUM(CASE WHEN o.status = 'processing'
                      THEN oi.quantity ELSE 0 END) AS preparing
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      GROUP BY oi.product_id
    ) s ON s.product_id = p.id
    ORDER BY p.name COLLATE NOCASE
  `).all();

  return json({ products: rows.results || [] });
}

async function updateOrder(request, env, id) {
  if (!await authenticated(request, env)) return json({ error: "Yetkisiz." }, 401);

  const body = await request.json();
  const allowed = ["new", "paid", "processing", "shipped", "completed", "cancelled"];

  if (!allowed.includes(body.status)) {
    return json({ error: "Geçersiz sipariş durumu." }, 400);
  }

  const order = await env.DB.prepare(
    "SELECT id, status FROM orders WHERE id = ?"
  ).bind(id).first();
  if (!order) return json({ error: "Sipariş bulunamadı." }, 404);
  if (order.status === body.status) return json({ ok: true });

  let result;
  try {
    result = await env.DB.prepare(`
      UPDATE orders SET status = ? WHERE id = ? AND status = ?
    `).bind(body.status, id, order.status).run();
  } catch (error) {
    if (String(error?.message || error).includes("insufficient_stock")) {
      return json({ error: "Yeterli stok yok veya siparişteki bir ürün bulunamıyor." }, 409);
    }
    throw error;
  }

  if (!result.meta.changes) {
    const current = await env.DB.prepare(
      "SELECT status FROM orders WHERE id = ?"
    ).bind(id).first();
    if (current?.status !== body.status) {
      return json({ error: "Sipariş durumu başka bir işlemde değiştirildi. Yenileyip tekrar deneyin." }, 409);
    }
  }

  return json({ ok: true });
}

async function adminSettings(request, env) {
  if (!await authenticated(request, env)) return json({ error: "Yetkisiz." }, 401);

  const rows = await env.DB.prepare("SELECT key, value FROM settings").all();
  const settings = {};
  for (const row of rows.results || []) settings[row.key] = row.value;

  return json({ settings });
}

async function updateSettings(request, env) {
  if (!await authenticated(request, env)) return json({ error: "Yetkisiz." }, 401);

  const body = await request.json();

  for (const [key, value] of Object.entries(body)) {
    await env.DB.prepare(`
      INSERT INTO settings (key, value)
      VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).bind(key, String(value ?? "")).run();
  }

  return json({ ok: true });
}

// ---------- Ürün görselleri (admin panelinden yükleme) ----------
// Görseller D1'de saklanır; ayrı bir depolama hizmeti gerekmez. Tarayıcı görseli
// yüklemeden önce küçültüp WebP/JPEG'e çevirir, bu yüzden boyutlar küçük kalır.
const IMAGE_TYPES = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };
const MAX_IMAGE_BYTES = 1_500_000; // D1 satır sınırının (2 MB) altında
let imagesTableReady = false;

async function ensureImagesTable(env) {
  if (imagesTableReady) return;
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS product_images (
      id TEXT PRIMARY KEY,
      mime TEXT NOT NULL,
      size INTEGER NOT NULL,
      data BLOB NOT NULL,
      created_at TEXT NOT NULL
    )
  `).run();
  imagesTableReady = true;
}

async function uploadImage(request, env) {
  if (!await authenticated(request, env)) return json({ error: "Yetkisiz." }, 401);

  const mime = String(request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const ext = IMAGE_TYPES[mime];
  if (!ext) return json({ error: "Desteklenmeyen dosya türü. JPG, PNG veya WebP yükleyin." }, 415);

  const data = await request.arrayBuffer();
  if (!data.byteLength) return json({ error: "Dosya boş." }, 400);
  if (data.byteLength > MAX_IMAGE_BYTES)
    return json({ error: "Görsel çok büyük (en fazla 1,5 MB)." }, 413);

  await ensureImagesTable(env);
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 20);
  await env.DB.prepare(`
    INSERT INTO product_images (id, mime, size, data, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).bind(id, mime, data.byteLength, data, new Date().toISOString()).run();

  return json({ url: `/img/${id}.${ext}`, size: data.byteLength }, 201);
}

async function serveImage(request, env, url) {
  const match = url.pathname.match(/^\/img\/([a-f0-9]{8,40})(?:\.[a-z]+)?$/);
  if (!match) return new Response("Bulunamadı", { status: 404 });

  await ensureImagesTable(env);
  const row = await env.DB.prepare(
    "SELECT mime, data FROM product_images WHERE id = ?"
  ).bind(match[1]).first();
  if (!row) return new Response("Bulunamadı", { status: 404 });

  const body = row.data instanceof ArrayBuffer ? row.data : new Uint8Array(row.data);
  return new Response(request.method === "HEAD" ? null : body, {
    headers: {
      "content-type": row.mime,
      // Her yüklemede yeni adres üretildiği için içerik hiç değişmez.
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff"
    }
  });
}

async function authenticated(request, env) {
  const token = getCookie(request, "kb_admin");
  if (!token) return false;

  const row = await env.DB.prepare(`
    SELECT token
    FROM admin_sessions
    WHERE token = ?
      AND datetime(created_at) > datetime('now', '-1 day')
  `).bind(token).first();

  return !!row;
}

function getCookie(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function cookieHeader(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}

async function uniqueSlug(env, value, excludeId = null) {
  const base = String(value)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "urun";

  let slug = base;
  let i = 2;

  while (true) {
    const row = excludeId
      ? await env.DB.prepare("SELECT id FROM products WHERE slug = ? AND id != ?").bind(slug, excludeId).first()
      : await env.DB.prepare("SELECT id FROM products WHERE slug = ?").bind(slug).first();

    if (!row) return slug;
    slug = `${base}-${i++}`;
  }
}

function safeNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function safeInt(value) {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

// ---------- Ürün sırası (sort_order) ----------
// Sütun yoksa ilk istekte eklenir ve mevcut ürünler eski görünüm sırasına
// (en yeni üstte) göre numaralanır. Ek komut çalıştırmak gerekmez.
let productSchemaReady = false;

async function ensureProductSchema(env) {
  if (productSchemaReady) return;
  const cols = await env.DB.prepare("PRAGMA table_info(products)").all();
  const has = (cols.results || []).some((c) => c.name === "sort_order");
  if (!has) {
    try {
      await env.DB.prepare("ALTER TABLE products ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0").run();
      await env.DB.prepare(`
        UPDATE products
        SET sort_order = (
          SELECT COUNT(*) FROM products p2
          WHERE p2.created_at > products.created_at
             OR (p2.created_at = products.created_at AND p2.id < products.id)
        )
      `).run();
    } catch (e) {
      // Aynı anda gelen başka bir istek sütunu eklemiş olabilir.
      if (!/duplicate column/i.test(String(e && e.message))) throw e;
    }
  }
  productSchemaReady = true;
}

// ---------- Tek seferlik kategori taşımaları ----------
// Çekirdekler, Kuruyemişler'den ayrı bir kategori oldu. Mevcut çekirdek ürünleri
// (adında/slug'ında "çekirdek" geçen kuruyemişler) bir kez "cekirdekler"e taşınır.
// Yapıldığı settings tablosuna kaydedilir; sonradan admin panelinden yapılan
// kategori değişikliklerine dokunulmaz. Ayrıca wrangler komutu çalıştırmak gerekmez.
const CATEGORY_MIGRATION_KEY = "migration_006_cekirdekler";
let categoryMigrationsDone = false;

async function ensureCategoryMigrations(env) {
  await ensureProductSchema(env);
  if (categoryMigrationsDone) return;
  const done = await env.DB.prepare("SELECT value FROM settings WHERE key = ?")
    .bind(CATEGORY_MIGRATION_KEY).first();
  if (!done) {
    await env.DB.batch([
      env.DB.prepare(`
        UPDATE products
        SET category = 'cekirdekler', updated_at = ?
        WHERE category = 'kuruyemisler'
          AND (slug LIKE '%cekirdek%' OR name LIKE '%ekirde%')
      `).bind(new Date().toISOString()),
      env.DB.prepare(`
        INSERT INTO settings (key, value) VALUES (?, ?)
        ON CONFLICT(key) DO NOTHING
      `).bind(CATEGORY_MIGRATION_KEY, new Date().toISOString())
    ]);
  }
  categoryMigrationsDone = true;
}

function validCategory(value) {
  const category = String(value || "unlu-mamuller");
  return ["unlu-mamuller", "kuruyemisler", "cekirdekler", "kurabiyeler", "helvalar", "drajeler", "kolonyalar"].includes(category)
    ? category
    : "unlu-mamuller";
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json;charset=UTF-8"
    }
  });
}
