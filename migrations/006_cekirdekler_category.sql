-- Çekirdekler, Kuruyemişler kategorisinden ayrıldı.
-- Worker bu taşımayı ilk istekte kendisi bir kez yapar (settings: migration_006_cekirdekler);
-- bu dosya yalnızca kayıt içindir, elle çalıştırmak zorunlu değildir.
UPDATE products
SET category = 'cekirdekler', updated_at = datetime('now')
WHERE category = 'kuruyemisler'
  AND (slug LIKE '%cekirdek%' OR name LIKE '%ekirde%');

INSERT INTO settings (key, value) VALUES ('migration_006_cekirdekler', datetime('now'))
ON CONFLICT(key) DO NOTHING;
