-- Admin panelinden yüklenen ürün görselleri.
-- Worker bu tabloyu ilk görsel yüklemesinde kendisi oluşturur (CREATE TABLE IF NOT EXISTS);
-- bu dosya yalnızca şemanın kaydı içindir, elle çalıştırmak zorunlu değildir.
CREATE TABLE IF NOT EXISTS product_images (
  id TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  data BLOB NOT NULL,
  created_at TEXT NOT NULL
);
