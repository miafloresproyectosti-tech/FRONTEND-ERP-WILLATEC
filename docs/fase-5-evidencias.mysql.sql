-- Ejecutar después de las fases 1, 2 y 4, una sola vez y con respaldo.
ALTER TABLE oc_atenciones
  ADD COLUMN receptor_entrega VARCHAR(255) NULL,
  ADD COLUMN lugar_entrega VARCHAR(255) NULL,
  ADD COLUMN evidencia_entrega_path VARCHAR(255) NULL;

INSERT INTO migrations (migration, batch)
SELECT '2026_12_16_000004_add_evidencia_to_oc_atenciones', COALESCE(MAX(batch), 0) + 1
FROM migrations
HAVING COALESCE(SUM(CASE WHEN migration = '2026_12_16_000004_add_evidencia_to_oc_atenciones' THEN 1 ELSE 0 END), 0) = 0;
