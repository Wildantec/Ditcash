CREATE TABLE accesos_facturacion (
  usuarioId INT NOT NULL PRIMARY KEY,
  reabrir BOOLEAN NOT NULL DEFAULT false,
  auditoria BOOLEAN NOT NULL DEFAULT false
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE auditoria_facturacion (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  fecha DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  usuarioId INT NOT NULL,
  usuario VARCHAR(191) NOT NULL,
  accion VARCHAR(191) NOT NULL,
  semanaId INT NOT NULL,
  semana VARCHAR(191) NOT NULL,
  reaperturaId INT NULL,
  vendedorId INT NULL,
  vendedor VARCHAR(191) NULL,
  detalle JSON NOT NULL,
  INDEX auditoria_facturacion_semanaId_reaperturaId_idx (semanaId, reaperturaId)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE semanas_comerciales
  ADD COLUMN reaperturaId INT NULL,
  ADD COLUMN cierreManual BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE pendientes_facturacion
  ADD COLUMN destinoId INT NULL,
  ADD COLUMN novedad TEXT NULL,
  ADD CONSTRAINT pendientes_facturacion_destinoId_fkey FOREIGN KEY (destinoId)
    REFERENCES evaluaciones_vendedores(id) ON DELETE RESTRICT ON UPDATE CASCADE;
