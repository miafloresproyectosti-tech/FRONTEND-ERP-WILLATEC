-- Ejecutar después de las fases 1 y 2, una sola vez y con respaldo.
ALTER TABLE cheque_alertas_enviadas ADD COLUMN historial_correo JSON NULL;
ALTER TABLE cuentas_por_cobrar
  ADD COLUMN correo_cobranza VARCHAR(255) NULL,
  ADD COLUMN entidad_estado TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN cobranza_automatica TINYINT(1) NOT NULL DEFAULT 0;

CREATE TABLE comunicaciones_cobranza (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cuenta_por_cobrar_id BIGINT UNSIGNED NOT NULL,
  clave VARCHAR(100) NOT NULL UNIQUE,
  tipo VARCHAR(20) NOT NULL,
  destinatario VARCHAR(255) NOT NULL,
  asunto VARCHAR(255) NOT NULL,
  estado VARCHAR(12) NOT NULL,
  intentos SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  error VARCHAR(255) NULL,
  created_at TIMESTAMP NULL,
  updated_at TIMESTAMP NULL,
  FOREIGN KEY (cuenta_por_cobrar_id) REFERENCES cuentas_por_cobrar(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

INSERT INTO migrations (migration, batch)
SELECT '2026_12_16_000003_add_cobranza_automatica', COALESCE(MAX(batch), 0) + 1
FROM migrations
HAVING COALESCE(SUM(CASE WHEN migration = '2026_12_16_000003_add_cobranza_automatica' THEN 1 ELSE 0 END), 0) = 0;
