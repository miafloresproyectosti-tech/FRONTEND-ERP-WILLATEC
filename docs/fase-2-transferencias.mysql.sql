-- Ejecutar tras Fase 1, una sola vez y con respaldo.
CREATE TABLE transferencias_comprobantes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  comprobante_id BIGINT UNSIGNED NOT NULL,
  solicitante_id BIGINT UNSIGNED NOT NULL,
  revisor_id BIGINT UNSIGNED NULL,
  origen VARCHAR(10) NOT NULL,
  destino VARCHAR(10) NOT NULL,
  estado VARCHAR(12) NOT NULL DEFAULT 'pendiente',
  motivo TEXT NOT NULL,
  motivo_revision TEXT NULL,
  revisado_en TIMESTAMP NULL,
  created_at TIMESTAMP NULL,
  updated_at TIMESTAMP NULL,
  INDEX transferencias_comprobantes_comprobante_id_estado_index (comprobante_id, estado),
  FOREIGN KEY (comprobante_id) REFERENCES comprobantes(id) ON DELETE RESTRICT,
  FOREIGN KEY (solicitante_id) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (revisor_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

INSERT INTO migrations (migration, batch)
SELECT '2026_12_16_000002_create_transferencias_comprobantes', COALESCE(MAX(batch), 0) + 1
FROM migrations
HAVING COALESCE(SUM(CASE WHEN migration = '2026_12_16_000002_create_transferencias_comprobantes' THEN 1 ELSE 0 END), 0) = 0;
