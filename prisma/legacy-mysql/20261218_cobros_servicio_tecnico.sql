-- No se convierten importes históricos en pagos fechados ni se inventan deudas.
ALTER TABLE `ReparacionServicioTecnico`
 ADD COLUMN `valorACobrar` DECIMAL(12,2) NULL,
 ADD COLUMN `motivoSinCobro` TEXT NULL,
 ADD COLUMN `fechaSinCobro` DATETIME(3) NULL;
CREATE TABLE `CobroServicioTecnico` (
 `id` INTEGER NOT NULL AUTO_INCREMENT,
 `reparacionId` INTEGER NOT NULL,
 `mesId` INTEGER NOT NULL,
 `solicitudId` VARCHAR(191) NOT NULL,
 UNIQUE INDEX `CobroServicioTecnico_solicitudId_key` (`solicitudId`),
 `fecha` DATE NOT NULL,
 `importe` DECIMAL(12,2) NOT NULL,
 `anuladoEn` DATETIME(3) NULL,
 `motivoAnulacion` TEXT NULL,
 `usuarioAnulacionId` INTEGER NULL,
 `comprobante` VARCHAR(191) NULL,
 `creadoEn` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY (`id`),
 INDEX `CobroServicioTecnico_fecha_mesId_idx` (`fecha`, `mesId`),
 INDEX `CobroServicioTecnico_reparacionId_idx` (`reparacionId`),
 CONSTRAINT `CobroServicioTecnico_reparacionId_fkey` FOREIGN KEY (`reparacionId`) REFERENCES `ReparacionServicioTecnico` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT `CobroServicioTecnico_mesId_fkey` FOREIGN KEY (`mesId`) REFERENCES `MesServicioTecnico` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `AjusteCobroServicioTecnico` (
 `id` INTEGER NOT NULL AUTO_INCREMENT,
 `reparacionId` INTEGER NOT NULL,
 `usuarioId` INTEGER NOT NULL,
 `anterior` JSON NOT NULL,
 `nuevo` JSON NOT NULL,
 `creadoEn` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY (`id`),
 INDEX `AjusteCobroServicioTecnico_reparacionId_creadoEn_idx` (`reparacionId`,`creadoEn`),
 CONSTRAINT `AjusteCobroServicioTecnico_reparacionId_fkey` FOREIGN KEY (`reparacionId`) REFERENCES `ReparacionServicioTecnico` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
