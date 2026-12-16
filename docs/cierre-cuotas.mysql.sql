-- Aplicar después de cierre-disponibilidad.mysql.sql.
ALTER TABLE cuentas_por_pagar ADD COLUMN cuotas_explicitas JSON NULL;
ALTER TABLE cuentas_por_cobrar ADD COLUMN cuotas_explicitas JSON NULL;
ALTER TABLE pagos ADD COLUMN asignaciones_cuotas JSON NULL;
ALTER TABLE cobros ADD COLUMN asignaciones_cuotas JSON NULL;
INSERT INTO migrations (migration, batch)
SELECT '2026_12_16_000006_add_asignaciones_cuotas', COALESCE(MAX(batch), 0) + 1
FROM migrations
HAVING COALESCE(SUM(CASE WHEN migration = '2026_12_16_000006_add_asignaciones_cuotas' THEN 1 ELSE 0 END), 0) = 0;
