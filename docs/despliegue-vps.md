# Pasar el VPS de MariaDB a PostgreSQL

> Producción ya corre sin Docker: servicio `ditcash` de systemd, carpeta `/var/www/ditcash` y MariaDB. Esta guía instala la versión nueva **al lado**, en `/var/www/ditcash-pg`, sin modificar la antigua.
>
> El código nuevo no funciona con MySQL ni MariaDB.

| | Antigua | Nueva |
|---|---|---|
| Carpeta | `/var/www/ditcash` | `/var/www/ditcash-pg` |
| Configuración | `/etc/ditcash` | `/etc/ditcash-pg` |
| Servicio | `ditcash` | `ditcash-pg` |
| Base | MariaDB, 3306 | PostgreSQL 16 o superior, 5432 |

Todos los comandos se ejecutan como `root`.

## 1. Base de datos

La clave se genera sola y queda en un archivo que solo lee `root`:

```bash
cd /tmp && umask 077
[ -e /root/ditcash-pg.clave ] || openssl rand -hex 24 > /root/ditcash-pg.clave
sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
CREATE ROLE ditcash LOGIN PASSWORD '$(cat /root/ditcash-pg.clave)';
CREATE DATABASE ditcash_db OWNER ditcash TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER icu ICU_LOCALE 'es-EC';
REVOKE ALL ON DATABASE ditcash_db FROM PUBLIC;
SQL
```

## 2. Código y configuración

```bash
umask 022
git clone git@github-ditcash:Wildantec/Ditcash.git /var/www/ditcash-pg
cd /var/www/ditcash-pg
npm ci --include=dev
```

Configuración nueva. Copia los valores de `/etc/ditcash/production-env.json` y solo cambia la conexión a la base. No muestra ninguna clave:

```bash
install -d -m 755 /etc/ditcash-pg
node <<'JS'
const fs = require("node:fs");
const config = JSON.parse(fs.readFileSync("/etc/ditcash/production-env.json", "utf8"));
const clave = fs.readFileSync("/root/ditcash-pg.clave", "utf8").trim();
config.DATABASE_URL = `postgresql://ditcash:${clave}@127.0.0.1:5432/ditcash_db?schema=public`;
fs.writeFileSync("/etc/ditcash-pg/production-env.json", JSON.stringify(config, null, 2), { mode: 0o600 });
console.log("Variables:", Object.keys(config).join(", "));
JS
cat > /etc/ditcash-pg/load-env.cjs <<'JS'
const fs = require("node:fs");
const path = require("node:path");

const config = JSON.parse(fs.readFileSync(
    path.join(process.env.CREDENTIALS_DIRECTORY, "production-env.json"),
    "utf8"
));

const u = new URL(config.DATABASE_URL);

if (
    u.protocol !== "postgresql:" ||
    u.hostname !== "127.0.0.1" ||
    u.port !== "5432" ||
    u.pathname !== "/ditcash_db" ||
    u.username !== "ditcash"
) {
    throw new Error("Conexion de produccion incorrecta");
}

Object.assign(process.env, config);
JS
cat > /etc/systemd/system/ditcash-pg.service <<'UNIT'
[Unit]
Description=DITCASH con PostgreSQL
After=network-online.target postgresql.service
Wants=network-online.target
Conflicts=ditcash.service

[Service]
Type=simple
User=ditcash
Group=ditcash
WorkingDirectory=/var/www/ditcash-pg
Environment=HOME=/var/www/ditcash-pg
Environment=NODE_ENV=production
Environment=NEXT_TELEMETRY_DISABLED=1
LoadCredential=production-env.json:/etc/ditcash-pg/production-env.json
ExecStart=/usr/bin/node --require /etc/ditcash-pg/load-env.cjs node_modules/next/dist/bin/next start -p 3003 -H 127.0.0.1
Restart=on-failure
RestartSec=5
NoNewPrivileges=yes
UMask=0077

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
```

Función para ejecutar comandos con esa configuración. Hay que definirla de nuevo en cada sesión de consola:

```bash
ent() { CREDENTIALS_DIRECTORY=/etc/ditcash-pg node --require /etc/ditcash-pg/load-env.cjs "$@"; }
```

Tablas y compilación:

```bash
cd /var/www/ditcash-pg
ent node_modules/prisma/build/index.js migrate deploy
ent node_modules/next/dist/bin/next build
chown -R ditcash:ditcash /var/www/ditcash-pg
```

## 3. Ensayo

La copia solo lee MariaDB. Si informa de tablas o columnas distintas, hay que detenerse.

```bash
cd /var/www/ditcash-pg
export MYSQL_URL="$(node -p 'JSON.parse(require("fs").readFileSync("/etc/ditcash/production-env.json","utf8")).DATABASE_URL')"
time ent --import tsx scripts/migrar-mysql-a-postgres.ts
unset MYSQL_URL
systemd-run --unit=ditcash-ensayo -p User=ditcash -p WorkingDirectory=/var/www/ditcash-pg \
  -p LoadCredential=production-env.json:/etc/ditcash-pg/production-env.json -p Environment=NODE_ENV=production -p Environment=NEXT_TELEMETRY_DISABLED=1 \
  /usr/bin/node --require /etc/ditcash-pg/load-env.cjs node_modules/next/dist/bin/next start -p 3004 -H 127.0.0.1
```

Desde la PC, `ssh -L 3004:127.0.0.1:3004 root@IP_DEL_VPS` y abrir `http://localhost:3004`. No borrar ni cambiar imágenes: Cloudinary es el mismo que usa producción.

Al terminar: `systemctl stop ditcash-ensayo`.

## 4. Cambio

Antes del corte, la base del ensayo se aparta con otro nombre y se crea una vacía:

```bash
cd /tmp
sudo -u postgres psql -v ON_ERROR_STOP=1 <<'SQL'
ALTER DATABASE ditcash_db RENAME TO ditcash_ensayo;
CREATE DATABASE ditcash_db OWNER ditcash TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER icu ICU_LOCALE 'es-EC';
REVOKE ALL ON DATABASE ditcash_db FROM PUBLIC;
SQL
cd /var/www/ditcash-pg
ent node_modules/prisma/build/index.js migrate deploy
```

Corte. Cada paso se ejecuta solo si el anterior salió bien:

```bash
systemctl stop ditcash
umask 077
mariadb-dump --single-transaction --routines --triggers --default-character-set=utf8mb4 ditcash_db > /root/respaldo-ditcash/corte.sql
tail -1 /root/respaldo-ditcash/corte.sql
cd /var/www/ditcash-pg
export MYSQL_URL="$(node -p 'JSON.parse(require("fs").readFileSync("/etc/ditcash/production-env.json","utf8")).DATABASE_URL')"
ent --import tsx scripts/migrar-mysql-a-postgres.ts
unset MYSQL_URL
systemctl start ditcash-pg
```

`tail` debe mostrar `Dump completed` y la copia debe terminar con `Migración verificada`. El servicio nuevo usa el mismo puerto interno, 3003: el dominio y el proxy no cambian.

Después de comprobar la web:

```bash
systemctl disable ditcash
systemctl enable ditcash-pg
```

## 5. Volver atrás

```bash
systemctl disable --now ditcash-pg
systemctl enable --now ditcash
```

Una vez que los usuarios trabajan en la versión nueva, lo guardado en PostgreSQL **no** existe en MariaDB y volver atrás perdería esos cambios.

## 6. Después

- El respaldo automático actual copia MariaDB. Hay que programar uno de `ditcash_db` con `pg_dump -Fc`, con copia fuera del servidor, y probar una restauración.
- Conservar la carpeta, la configuración y la base antiguas al menos dos semanas. Borrarlas solo con aprobación.
- Revisar si los puertos 3306 y 5432 deben seguir abiertos en el firewall.

## Próximos despliegues

Definir antes la función `ent` de la sección 2.

```bash
umask 022
cd /var/www/ditcash-pg
git -c safe.directory=/var/www/ditcash-pg pull --ff-only
npm ci --include=dev
ent node_modules/prisma/build/index.js migrate deploy
ent node_modules/next/dist/bin/next build
chown -R ditcash:ditcash /var/www/ditcash-pg
systemctl restart ditcash-pg
```
