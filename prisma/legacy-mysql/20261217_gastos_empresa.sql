CREATE TABLE gastos_empresa (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  fecha DATE NOT NULL,
  categoria VARCHAR(191) NOT NULL,
  concepto VARCHAR(191) NOT NULL,
  descripcion TEXT NULL,
  proveedor VARCHAR(191) NULL,
  comprobante VARCHAR(191) NULL,
  observacion TEXT NULL,
  valor DECIMAL(12, 2) NOT NULL,
  creadoEn DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX gastos_empresa_fecha_idx (fecha)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
