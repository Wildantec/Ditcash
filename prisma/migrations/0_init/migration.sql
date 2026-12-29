-- CreateTable
CREATE TABLE "usuarios" (
    "id" SERIAL NOT NULL,
    "username" TEXT NOT NULL,
    "cedula" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "nombre" TEXT,
    "rol" TEXT NOT NULL DEFAULT 'VENDEDOR',
    "roleId" INTEGER,
    "estado" TEXT NOT NULL DEFAULT 'Activo',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendedores" (
    "id" SERIAL NOT NULL,
    "cedula" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "apellido" TEXT,
    "puntosAcumulados" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "saldoGastado" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "usuarioId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendedores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campanas" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "fechaInicio" TIMESTAMP(3) NOT NULL,
    "fechaFin" TIMESTAMP(3) NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "urlImagen" TEXT,
    "valor" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "campanas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Evidencia" (
    "id" SERIAL NOT NULL,
    "urlImagen" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "clienteNombre" TEXT NOT NULL,
    "vendedorId" INTEGER NOT NULL,
    "campanaId" INTEGER NOT NULL,
    "valorPagado" DOUBLE PRECISION NOT NULL DEFAULT 2.00,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "motivoRechazo" TEXT,
    "imageHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Evidencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Premio" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "puntos" DOUBLE PRECISION NOT NULL,
    "urlImagen" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "stock" INTEGER NOT NULL DEFAULT 1,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "reservado" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Premio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Canje" (
    "id" SERIAL NOT NULL,
    "vendedorId" INTEGER NOT NULL,
    "premioId" INTEGER NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "urlEvidencia" TEXT,
    "publicIdEvidencia" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Canje_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clientes_web" (
    "id" SERIAL NOT NULL,
    "cedula" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clientes_web_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BodegaConfig" (
    "id" SERIAL NOT NULL,
    "id_bodega_araujo" TEXT NOT NULL,
    "es_principal" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BodegaConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_advertisements" (
    "id" SERIAL NOT NULL,
    "product_code" TEXT NOT NULL,
    "product_name" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "image_path" TEXT NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_advertisements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehiculos" (
    "id" SERIAL NOT NULL,
    "placa" TEXT NOT NULL,
    "marcaModelo" TEXT NOT NULL,
    "kmActual" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "kmUltimoAceite" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "intervaloAlerta" DOUBLE PRECISION NOT NULL DEFAULT 5000,
    "alertaMantenimiento" BOOLEAN NOT NULL DEFAULT false,
    "costoUltimoMantenimiento" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "tallerMantenimiento" TEXT DEFAULT 'TALLER CENTRAL',
    "numFacturaMantenimiento" TEXT DEFAULT 'S/N',
    "fechaMantenimiento" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehiculos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asignaciones_vehiculos" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "vehiculoId" INTEGER NOT NULL,
    "kmEntrega" DOUBLE PRECISION NOT NULL,
    "kmRecepcion" DOUBLE PRECISION,
    "fechaInicio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaFin" TIMESTAMP(3),

    CONSTRAINT "asignaciones_vehiculos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gasolineras" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "ciudad" TEXT,
    "numFactura" TEXT NOT NULL DEFAULT 'S/N',
    "tieneConvenio" BOOLEAN NOT NULL DEFAULT true,
    "montoRecarga" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "montoActual" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gasolineras_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registros_combustible" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "vehiculoId" INTEGER NOT NULL,
    "gasolineraId" INTEGER NOT NULL,
    "kmRecorridos" DOUBLE PRECISION NOT NULL,
    "precioTotal" DOUBLE PRECISION NOT NULL,
    "galones" DOUBLE PRECISION NOT NULL,
    "numFactura" TEXT NOT NULL,
    "clave_factura_convenio" TEXT,
    "fueraDeConvenio" BOOLEAN NOT NULL DEFAULT false,
    "metodoPago" TEXT NOT NULL DEFAULT 'CONVENIO',
    "fechaFactura" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registros_combustible_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registros_rutas_diarias" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "placaCarro" TEXT NOT NULL,
    "kmRecorridos" DOUBLE PRECISION NOT NULL,
    "procesado" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registros_rutas_diarias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kardex_vehiculos" (
    "id" SERIAL NOT NULL,
    "vehiculoId" INTEGER NOT NULL,
    "fechaTransaccion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tipoMovimiento" TEXT NOT NULL,
    "esCambioAceite" BOOLEAN,
    "kilometrajeServicio" DOUBLE PRECISION,
    "kmEnEseMomento" DOUBLE PRECISION NOT NULL,
    "kmMantenimiento" DOUBLE PRECISION NOT NULL,
    "costoTransaccion" DOUBLE PRECISION NOT NULL,
    "taller" TEXT,
    "factura" TEXT,
    "choferEnEseMomento" TEXT,
    "observaciones" TEXT,

    CONSTRAINT "kardex_vehiculos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "permisos" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "semanas_comerciales" (
    "reaperturaId" INTEGER,
    "cierreManual" BOOLEAN NOT NULL DEFAULT false,
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "mes" TEXT,
    "fechaInicio" TIMESTAMP(3) NOT NULL,
    "fechaFin" TIMESTAMP(3) NOT NULL,
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "semanas_comerciales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evaluaciones_vendedores" (
    "id" SERIAL NOT NULL,
    "semanaId" INTEGER NOT NULL,
    "vendedorId" INTEGER NOT NULL,
    "numContratos" INTEGER NOT NULL DEFAULT 0,
    "totalVentas" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "contratosFisicos" BOOLEAN NOT NULL DEFAULT false,
    "infoCompleta" BOOLEAN NOT NULL DEFAULT false,
    "requisitos" BOOLEAN NOT NULL DEFAULT false,
    "entregaMercaderia" BOOLEAN NOT NULL DEFAULT false,
    "superEstrella" BOOLEAN NOT NULL DEFAULT false,
    "observacion" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "calificacionCierre" TEXT,
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evaluaciones_vendedores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pendientes_facturacion" (
    "id" SERIAL NOT NULL,
    "evaluacionId" INTEGER NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "valor" DECIMAL(14,2) NOT NULL,
    "motivo" VARCHAR(200) NOT NULL,
    "referencia" VARCHAR(500),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadoPor" TEXT NOT NULL,
    "regularizadoEn" TIMESTAMP(3),
    "regularizadoPor" TEXT,
    "destinoId" INTEGER,
    "novedad" TEXT,

    CONSTRAINT "pendientes_facturacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accesos_facturacion" (
    "usuarioId" INTEGER NOT NULL,
    "reabrir" BOOLEAN NOT NULL DEFAULT false,
    "auditoria" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "accesos_facturacion_pkey" PRIMARY KEY ("usuarioId")
);

-- CreateTable
CREATE TABLE "auditoria_facturacion" (
    "id" SERIAL NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuarioId" INTEGER NOT NULL,
    "usuario" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "semanaId" INTEGER NOT NULL,
    "semana" TEXT NOT NULL,
    "reaperturaId" INTEGER,
    "vendedorId" INTEGER,
    "vendedor" TEXT,
    "detalle" JSONB NOT NULL,

    CONSTRAINT "auditoria_facturacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MesServicioTecnico" (
    "id" SERIAL NOT NULL,
    "mesAnio" TEXT NOT NULL,
    "presupuesto" DOUBLE PRECISION NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'ABIERTO',
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MesServicioTecnico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReparacionServicioTecnico" (
    "id" SERIAL NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cliente" TEXT NOT NULL,
    "equipoId" INTEGER NOT NULL,
    "descripcion" TEXT,
    "comprobante" TEXT,
    "valorGastado" DOUBLE PRECISION NOT NULL,
    "valorRecuperado" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "valorACobrar" DECIMAL(12,2),
    "motivoSinCobro" TEXT,
    "fechaSinCobro" TIMESTAMP(3),
    "resultadoNeto" DOUBLE PRECISION NOT NULL,
    "estadoRentabilidad" TEXT NOT NULL,
    "mesId" INTEGER NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReparacionServicioTecnico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipoServicioTecnico" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "habilitado" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "EquipoServicioTecnico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gastos_empresa" (
    "id" SERIAL NOT NULL,
    "fecha" DATE NOT NULL,
    "categoria" TEXT NOT NULL,
    "concepto" TEXT NOT NULL,
    "descripcion" TEXT,
    "proveedor" TEXT,
    "comprobante" TEXT,
    "observacion" TEXT,
    "valor" DECIMAL(12,2) NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gastos_empresa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CobroServicioTecnico" (
    "id" SERIAL NOT NULL,
    "reparacionId" INTEGER NOT NULL,
    "mesId" INTEGER NOT NULL,
    "solicitudId" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "importe" DECIMAL(12,2) NOT NULL,
    "anuladoEn" TIMESTAMP(3),
    "motivoAnulacion" TEXT,
    "usuarioAnulacionId" INTEGER,
    "comprobante" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CobroServicioTecnico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AjusteCobroServicioTecnico" (
    "id" SERIAL NOT NULL,
    "reparacionId" INTEGER NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "anterior" JSONB NOT NULL,
    "nuevo" JSONB NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AjusteCobroServicioTecnico_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_username_key" ON "usuarios"("username");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_cedula_key" ON "usuarios"("cedula");

-- CreateIndex
CREATE UNIQUE INDEX "vendedores_cedula_key" ON "vendedores"("cedula");

-- CreateIndex
CREATE UNIQUE INDEX "vendedores_usuarioId_key" ON "vendedores"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "Evidencia_imageHash_key" ON "Evidencia"("imageHash");

-- CreateIndex
CREATE UNIQUE INDEX "clientes_web_cedula_key" ON "clientes_web"("cedula");

-- CreateIndex
CREATE UNIQUE INDEX "BodegaConfig_id_bodega_araujo_key" ON "BodegaConfig"("id_bodega_araujo");

-- CreateIndex
CREATE UNIQUE INDEX "product_advertisements_product_code_key" ON "product_advertisements"("product_code");

-- CreateIndex
CREATE UNIQUE INDEX "vehiculos_placa_key" ON "vehiculos"("placa");

-- CreateIndex
CREATE UNIQUE INDEX "registros_combustible_clave_factura_convenio_key" ON "registros_combustible"("clave_factura_convenio");

-- CreateIndex
CREATE UNIQUE INDEX "roles_nombre_key" ON "roles"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "evaluaciones_vendedores_semanaId_vendedorId_key" ON "evaluaciones_vendedores"("semanaId", "vendedorId");

-- CreateIndex
CREATE INDEX "pendientes_facturacion_evaluacionId_regularizadoEn_idx" ON "pendientes_facturacion"("evaluacionId", "regularizadoEn");

-- CreateIndex
CREATE INDEX "auditoria_facturacion_semanaId_reaperturaId_idx" ON "auditoria_facturacion"("semanaId", "reaperturaId");

-- CreateIndex
CREATE UNIQUE INDEX "MesServicioTecnico_mesAnio_key" ON "MesServicioTecnico"("mesAnio");

-- CreateIndex
CREATE UNIQUE INDEX "EquipoServicioTecnico_nombre_key" ON "EquipoServicioTecnico"("nombre");

-- CreateIndex
CREATE INDEX "gastos_empresa_fecha_idx" ON "gastos_empresa"("fecha");

-- CreateIndex
CREATE UNIQUE INDEX "CobroServicioTecnico_solicitudId_key" ON "CobroServicioTecnico"("solicitudId");

-- CreateIndex
CREATE INDEX "CobroServicioTecnico_fecha_mesId_idx" ON "CobroServicioTecnico"("fecha", "mesId");

-- CreateIndex
CREATE INDEX "CobroServicioTecnico_reparacionId_idx" ON "CobroServicioTecnico"("reparacionId");

-- CreateIndex
CREATE INDEX "AjusteCobroServicioTecnico_reparacionId_creadoEn_idx" ON "AjusteCobroServicioTecnico"("reparacionId", "creadoEn");

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendedores" ADD CONSTRAINT "vendedores_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evidencia" ADD CONSTRAINT "Evidencia_vendedorId_fkey" FOREIGN KEY ("vendedorId") REFERENCES "vendedores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evidencia" ADD CONSTRAINT "Evidencia_campanaId_fkey" FOREIGN KEY ("campanaId") REFERENCES "campanas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Canje" ADD CONSTRAINT "Canje_vendedorId_fkey" FOREIGN KEY ("vendedorId") REFERENCES "vendedores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Canje" ADD CONSTRAINT "Canje_premioId_fkey" FOREIGN KEY ("premioId") REFERENCES "Premio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asignaciones_vehiculos" ADD CONSTRAINT "asignaciones_vehiculos_userId_fkey" FOREIGN KEY ("userId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asignaciones_vehiculos" ADD CONSTRAINT "asignaciones_vehiculos_vehiculoId_fkey" FOREIGN KEY ("vehiculoId") REFERENCES "vehiculos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_combustible" ADD CONSTRAINT "registros_combustible_userId_fkey" FOREIGN KEY ("userId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_combustible" ADD CONSTRAINT "registros_combustible_vehiculoId_fkey" FOREIGN KEY ("vehiculoId") REFERENCES "vehiculos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_combustible" ADD CONSTRAINT "registros_combustible_gasolineraId_fkey" FOREIGN KEY ("gasolineraId") REFERENCES "gasolineras"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_rutas_diarias" ADD CONSTRAINT "registros_rutas_diarias_userId_fkey" FOREIGN KEY ("userId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kardex_vehiculos" ADD CONSTRAINT "kardex_vehiculos_vehiculoId_fkey" FOREIGN KEY ("vehiculoId") REFERENCES "vehiculos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluaciones_vendedores" ADD CONSTRAINT "evaluaciones_vendedores_semanaId_fkey" FOREIGN KEY ("semanaId") REFERENCES "semanas_comerciales"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluaciones_vendedores" ADD CONSTRAINT "evaluaciones_vendedores_vendedorId_fkey" FOREIGN KEY ("vendedorId") REFERENCES "vendedores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pendientes_facturacion" ADD CONSTRAINT "pendientes_facturacion_evaluacionId_fkey" FOREIGN KEY ("evaluacionId") REFERENCES "evaluaciones_vendedores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pendientes_facturacion" ADD CONSTRAINT "pendientes_facturacion_destinoId_fkey" FOREIGN KEY ("destinoId") REFERENCES "evaluaciones_vendedores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReparacionServicioTecnico" ADD CONSTRAINT "ReparacionServicioTecnico_equipoId_fkey" FOREIGN KEY ("equipoId") REFERENCES "EquipoServicioTecnico"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReparacionServicioTecnico" ADD CONSTRAINT "ReparacionServicioTecnico_mesId_fkey" FOREIGN KEY ("mesId") REFERENCES "MesServicioTecnico"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CobroServicioTecnico" ADD CONSTRAINT "CobroServicioTecnico_reparacionId_fkey" FOREIGN KEY ("reparacionId") REFERENCES "ReparacionServicioTecnico"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CobroServicioTecnico" ADD CONSTRAINT "CobroServicioTecnico_mesId_fkey" FOREIGN KEY ("mesId") REFERENCES "MesServicioTecnico"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AjusteCobroServicioTecnico" ADD CONSTRAINT "AjusteCobroServicioTecnico_reparacionId_fkey" FOREIGN KEY ("reparacionId") REFERENCES "ReparacionServicioTecnico"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

