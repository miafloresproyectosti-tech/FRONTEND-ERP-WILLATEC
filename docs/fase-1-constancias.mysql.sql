-- Ejecutar una sola vez, con respaldo. Alternativa a ejecutar la migración Laravel.
ALTER TABLE pagos ADD COLUMN constancia_path VARCHAR(255) NULL;
ALTER TABLE cobros ADD COLUMN constancia_path VARCHAR(255) NULL;

-- Tras verificar ambas columnas, registrar la migración si Laravel administra el historial.
INSERT INTO migrations (migration, batch)
SELECT '2026_12_16_000001_add_constancias_to_pagos_and_cobros', COALESCE(MAX(batch), 0) + 1
FROM migrations
HAVING COALESCE(SUM(CASE WHEN migration = '2026_12_16_000001_add_constancias_to_pagos_and_cobros' THEN 1 ELSE 0 END), 0) = 0;
