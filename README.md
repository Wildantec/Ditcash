# Ditcash

> **Aviso:** esta versión no funciona con MySQL. Usa PostgreSQL. No desplegar en el servidor antes de migrar su base de datos (ver "Migrar datos desde MySQL").

## Requisitos

- Node.js 20.9 o superior
- PostgreSQL 16 o superior

## Instalación (desarrollo)

1. Copiar `.env.example` a `.env` y completar los valores reales. El archivo `.env` no se sube al repositorio.
2. Instalar dependencias:

   ```bash
   npm ci
   ```

3. Aplicar las migraciones de Prisma sobre la base PostgreSQL:

   ```bash
   npm run db:deploy
   ```

4. Iniciar el servidor de desarrollo:

   ```bash
   npm run dev
   ```

Abrir [http://localhost:3000](http://localhost:3000) en el navegador.

## Producción

Hasta el cambio a PostgreSQL, producción sigue con la versión anterior:

- URL: https://ditcash.ditec-ec.com
- Servicio de systemd `ditcash`, en `/var/www/ditcash`, con Node.js 22 y MariaDB.
- La app escucha en `127.0.0.1:3003`, detrás de Nginx y Apache.
- Las credenciales están en `/etc/ditcash/` y no se publican en GitHub.
- Los respaldos automáticos se guardan en `/var/backups/ditcash/` a las 02:30 de Ecuador.

La versión nueva se instala al lado, como servicio `ditcash-pg`. No se usa Docker. Los pasos para ensayar, hacer el cambio, volver atrás y desplegar después están en [docs/despliegue-vps.md](docs/despliegue-vps.md).

Consultar el estado y los registros:

```bash
systemctl status ditcash
journalctl -u ditcash -n 50 --no-pager
```

## Migrar datos desde MySQL

Para pasar los datos de la base MySQL anterior a PostgreSQL:

1. Definir `MYSQL_URL` en `.env` con la conexión a la base MySQL de origen. `DATABASE_URL` debe apuntar a la base PostgreSQL de destino.
2. Confirmar que la base PostgreSQL de destino está vacía.
3. Ejecutar:

   ```bash
   npm run db:migrar-mysql
   ```

Respaldar la base MySQL antes de ejecutar la migración.

## Pruebas

```bash
npm test
```

## Roles, permisos y sesiones administrativas

Los permisos vigentes se almacenan en `Role.permisos` en la base de datos. `data/permisos.json` se conserva como fuente de importación para instalaciones existentes; la aplicación ya no lo usa en tiempo de ejecución.

Antes de iniciar la aplicación, configura `AUTH_SECRET` en el entorno con un secreto aleatorio de al menos 32 caracteres. Por ejemplo, en Linux:

```bash
openssl rand -base64 48
```

Guarda el resultado en el `.env` del servidor, no en el repositorio. Después del cambio a sesiones firmadas, los usuarios administrativos deberán iniciar sesión de nuevo.

Para vincular usuarios antiguos con sus registros `Role` e importar las matrices heredadas sin sobrescribir permisos no vacíos ya configurados en la base, primero respalda la base y el archivo de permisos. Luego ejecuta una vez:

```bash
LEGACY_PERMISSIONS_PATH=/ruta/al/permisos-produccion.json npm run migrate:roles
```

Si no se define `LEGACY_PERMISSIONS_PATH`, el comando lee `data/permisos.json` del proyecto. El script es idempotente; revisa su resumen antes de continuar con el despliegue.

## Facturación comercial

El módulo de Facturación usa `Role.permisos` con la clave `facturacion`. Asigna al rol los permisos de visualizar, crear y editar desde Seguridad Corp.; el menú y las rutas del servidor respetan esos permisos.

El módulo agrega las tablas `semanas_comerciales` y `evaluaciones_vendedores`. Las migraciones del esquema están en `prisma/migrations`. En el despliegue, respalda primero la base PostgreSQL, verifica que `DATABASE_URL` apunte al servidor correcto y aplica las migraciones:

```bash
npm run db:deploy
```
