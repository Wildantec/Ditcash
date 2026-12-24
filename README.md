# DITCASH

## Arquitectura de produccion

- Next.js con output standalone.
- Node.js 22.
- Prisma 5.22.0.
- MariaDB 10.11 nativo.
- Base de datos: ditcash_db.
- Directorio: /var/www/ditcash.
- Servicio: ditcash.service (systemd).
- Aplicacion: 127.0.0.1:3003.
- Apache: 127.0.0.1:8081.
- Nginx: puertos publicos 80 y 443.
- URL: https://ditcash.ditec-ec.com.

## Desarrollo local

Configurar un archivo .env con una base de datos local.

    npm ci
    npx prisma generate
    npm run dev

## Operacion en produccion

Consultar estado:

    systemctl status ditcash

Consultar registros:

    journalctl -u ditcash -n 50 --no-pager

Las credenciales reales se administran en /etc/ditcash/
y no deben publicarse en GitHub.

Los respaldos automaticos se guardan
en /var/backups/ditcash/ a las 02:30 de Ecuador.

Las actualizaciones deben compilarse y validarse
en un entorno de ensayo antes de desplegarse.

La ejecucion de produccion utiliza el servidor standalone
de Next.js: .next/standalone/server.js.

No ejecutar migraciones automaticas ni utilizar Docker
para desplegar DITCASH.
