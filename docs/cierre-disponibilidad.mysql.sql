-- Ejecutar después de fase-5-evidencias.mysql.sql.
ALTER TABLE oc_recibidas ADD COLUMN disponibilidad_referencial TINYINT(1) NULL;
INSERT INTO migrations (migration, batch)
SELECT '2026_12_16_000005_add_disponibilidad_to_oc_recibidas', COALESCE(MAX(batch), 0) + 1
FROM migrations
HAVING COALESCE(SUM(CASE WHEN migration = '2026_12_16_000005_add_disponibilidad_to_oc_recibidas' THEN 1 ELSE 0 END), 0) = 0;
