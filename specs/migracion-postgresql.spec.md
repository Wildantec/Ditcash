---
id: SPEC-001
status: IN_PROGRESS
feature: migracion-postgresql
created: 2026-12-28
updated: 2026-12-28
author: spec-generator
version: "1.0"
related-specs: []
---

# Spec: Ditcash sin Docker y con PostgreSQL

> **Estado:** `IN_PROGRESS` (plan aprobado por el usuario el 2026-12-28; todas las tareas hechas; auditado; falta el recorrido manual y pasar el VPS).
> **Ciclo de vida:** DRAFT → APPROVED → IN_PROGRESS → IMPLEMENTED → DEPRECATED

---

## 1. REQUERIMIENTOS

### Descripción
La app deja de ejecutarse en contenedores y su base pasa de MySQL 8 a PostgreSQL 17. Prisma se mantiene como librería de acceso. Los datos locales se copian y se verifican; producción (VPS) se migra después con el mismo script.

### Requerimiento de Negocio
> "Analisa todo el propyecto en general. Y primero quiero que deje de ejecutar con docker destock  que en base ya no se use prisma se va a usar posgret"

### Decisiones del usuario
1. Mantener Prisma y cambiar el motor a PostgreSQL.
2. Quitar Docker en la PC y en el servidor.
3. Migrar primero los datos locales y el VPS después.

### Entorno (medido el 2026-12-28)

| Recurso | Valor |
|---|---|
| PostgreSQL | 17, servicio de Windows, puerto 5432 |
| MySQL origen | 8.0.46 en Docker, `127.0.0.1:3309`, 27 tablas, zona UTC |
| Node | 24.14.1 |
| Prisma | 5.22.0 |

### Historias de Usuario

#### HU-01: Ejecutar sin Docker

```
Como:        responsable de Ditcash
Quiero:      ejecutar la app con npm y PostgreSQL instalado
Para:        no depender de Docker Desktop

Prioridad:   Alta
Estimación:  M
Dependencias: Ninguna
Capa:        Infraestructura
```

```gherkin
CRITERIO-1.1: Base creada desde migraciones
  Dado que:  existe una base PostgreSQL vacía
  Cuando:    se ejecuta `npm run db:deploy`
  Entonces:  se crean 27 tablas y `prisma migrate diff` no muestra diferencias

CRITERIO-1.2: Arranque sin contenedores
  Dado que:  los contenedores están detenidos
  Cuando:    se ejecuta `npm run dev`
  Entonces:  el login y todos los módulos del menú abren sin error de base
```

#### HU-02: Conservar los datos

```
Como:        responsable de Ditcash
Quiero:      copiar los datos de MySQL a PostgreSQL
Para:        seguir trabajando con la información actual

Prioridad:   Alta
Estimación:  M
Dependencias: HU-01
Capa:        Backend
```

```gherkin
CRITERIO-2.1: Copia fiel
  Dado que:  el destino está vacío
  Cuando:    se ejecuta `npm run db:migrar-mysql`
  Entonces:  conteos y contenido de cada fila coinciden en las 27 tablas

CRITERIO-2.2: Sin sobrescribir
  Dado que:  el destino ya tiene filas
  Cuando:    se ejecuta el script
  Entonces:  termina con código 1 y no cambia ningún dato

CRITERIO-2.3: Identificadores nuevos
  Dado que:  los datos se copiaron con sus id
  Cuando:    se crea un registro
  Entonces:  recibe un id mayor que el máximo existente, sin error P2002
```

#### HU-03: Mismo comportamiento

```
Como:        usuario de Ditcash
Quiero:      que búsquedas, reportes y cobros funcionen igual
Para:        no notar el cambio de base

Prioridad:   Alta
Estimación:  M
Dependencias: HU-01
Capa:        Backend
```

```gherkin
CRITERIO-3.1: Búsqueda sin distinguir mayúsculas
  Dado que:  existe la auditoría "Reapertura"
  Cuando:    se busca "reapertura"
  Entonces:  el registro aparece

CRITERIO-3.2: Cobros simultáneos
  Dado que:  una reparación tiene un saldo pendiente de 100
  Cuando:    llegan a la vez dos cobros de 100
  Entonces:  se registra uno solo y el otro recibe un error 400
```

### Reglas de Negocio
1. **MySQL solo se lee.** El script nunca escribe en el origen.
2. **El contenedor y su volumen no se borran** sin permiso del usuario.
3. **Nada se ejecuta en el VPS** en esta spec sin permiso del usuario.
4. **Los mensajes de error y permisos actuales no cambian.**

### Fuera de alcance
- Corregir las vulnerabilidades anotadas en `audit/vulnerabilidades.md`.
- Ejecutar la migración del VPS; aquí solo se entrega la guía.
- Ignorar tildes al buscar: PostgreSQL las distingue.

---

## 2. DISEÑO

### Arquitectura
`Next.js (npm) → Prisma 5.22 → PostgreSQL 17 (servicio del sistema)`. Se conserva el modelo de Prisma sin renombrar tablas ni campos, así el resto del código no cambia.

### Esquema y migraciones
- `provider = "postgresql"`; se quitan `previewFeatures` y `engineType`.
- `prisma/migrations/0_init/migration.sql` se genera con `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script`. No necesita base.
- Se usa `prisma migrate deploy`, nunca `db push`.
- El SQL antiguo de MySQL pasa a `prisma/legacy-mysql/` hasta migrar el VPS.

### Transacciones serializables
PostgreSQL cancela una operación simultánea con `P2034`, donde MySQL la hacía esperar. `lib/transaccion-serializable.ts`:

```ts
export async function reintentarConflicto<T>(operacion: () => Promise<T>, intentos = 3): Promise<T>
export function transaccionSerializable<T>(
  operacion: (tx: Prisma.TransactionClient) => Promise<T>,
  opciones?: { timeout?: number }
): Promise<T>
```
- `intentos` es el total de ejecuciones. Solo se reintenta si `error.code === 'P2034'`, con una espera corta creciente y aleatoria (50 ms × intento + hasta 50 ms). Agotados, se relanza el error original.
- `reintentarConflicto` no importa el cliente de Prisma en tiempo de ejecución de forma que impida probarla sin base.

### Diferencias de comparación
- `mode: 'insensitive'` en las comparaciones de texto libre indicadas en T-04.
- Filtros JSON con `path: ['campo']`. En MySQL la búsqueda dentro del JSON ya distinguía mayúsculas; se mantiene así.
- `apellido` se ordena con `nulls: 'first'`.

### Script de migración
`scripts/migrar-mysql-a-postgres.ts`, con las funciones puras en `scripts/lib/conversion.ts`:
- Variables: `MYSQL_URL` (origen) y `DATABASE_URL` (destino).
- `mysql2/promise` con `timezone: 'Z'`, `decimalNumbers: false`, sesión en UTC y transacción de solo lectura con vista consistente.
- `Prisma.dmmf.datamodel.models` da tablas (`dbName ?? name`), columnas (`dbName ?? name` de los campos escalares) y tipos.
- Antes de copiar compara tablas y columnas. Se detiene si falta una esperada o si el origen tiene una columna o tabla desconocida.
- Orden de inserción: orden topológico por los campos con `relationFromFields`. Sin ciclos entre modelos.
- Una sola transacción interactiva de Prisma (`timeout` 10 minutos): comprobar destino vacío, `createMany` en lotes de 500, ajustar secuencias con `pg_get_serial_sequence` y `setval`, y verificar. Si algo difiere, lanza un error y se deshace todo.
- Tablas vacías: la secuencia queda para empezar en 1.
- Verificación: conteo y comparación normalizada fila por fila (decimales con su escala, fechas en ISO, JSON con claves ordenadas).
- Nunca imprime URL, contraseñas ni contenido de filas: solo tabla, id y nombre de columna.
- Avisa, sin detenerse, de roles, placas y gasolineras que no estén en mayúsculas.

### Arquitectura y Dependencias
- Paquete nuevo: `mysql2` (desarrollo, temporal). Se quita `@prisma/config`.
- `prisma` y `@prisma/client` pasan a `dependencies`, porque el servidor los necesita.
- Se conserva npm y su `package-lock.json`.

### Seguridad
- `.env.example` sin valores reales. Auditoría: `audit/vulnerabilidades.md`.
- Respaldo local fuera del repositorio.

### Riesgos

| Riesgo | Nivel | Mitigación |
|---|---|---|
| Desplegar este código en el VPS antes del corte | Alto | Aviso en README y en la guía |
| Esquema del VPS distinto al local | Medio | El script compara columnas y se detiene |
| Más conflictos `P2034` | Medio | Reintento y prueba de CRITERIO-3.2 |

---

## 3. LISTA DE TAREAS

### Fase 0 — Preparación
- [x] **T-01** Respaldo MySQL fuera del repositorio (27 tablas)
- [x] **T-02** Usuario: crear rol y base PostgreSQL y completar `.env`

### Fase 1 — Código
- [x] **T-03** Prisma en PostgreSQL y dependencias (`prisma/schema.prisma`, `prisma/migrations/**`, `prisma/legacy-mysql/**`, `package.json`, `package-lock.json`; CRITERIO-1.1; verificar: `npx prisma validate` y `npx tsc --noEmit`)
- [x] **T-04** Comparaciones y transacciones (`lib/transaccion-serializable.ts`, `lib/servicio-tecnico-api.ts`, `app/actions/combustible.ts`, `app/actions/usuarios.ts`, `app/actions/reportes-oficina.ts`, `app/actions/reportes-estaciones.ts`, `app/api/facturacion/**`, `app/dashboard/facturacion/page.tsx`; HU-03; después de T-03; verificar: `npx tsc --noEmit`)
- [x] **T-05** Script de migración (`scripts/**`; HU-02; después de T-03; verificar: `npx tsc --noEmit`)
- [x] **T-06** Quitar Docker y documentar (`Dockerfile`, `docker-compose.yml`, `.dockerignore`, `next.config.ts`, `app/page.tsx`, `.env.example`, `.gitignore`, `README.md`; HU-01; verificar: búsqueda de "docker")

#### Tests
- [x] **T-07** Pruebas de reintento y conversiones, y script `npm test` (después de T-04 y T-05)

### Fase 2 — Datos y verificación
- [x] **T-08** Migrar datos locales y comprobar la app sin contenedores (después de T-02 y T-07)
- [x] **T-09** Guía `docs/despliegue-vps.md`

### Notas de implementación (2026-12-28)
- T-01: respaldo en la carpeta de usuario, `ditcash-respaldos/`; 27 tablas y dump completo.
- T-03: 27 tablas en `0_init`. CRITERIO-1.1 se comprueba en T-08, cuando exista la base. Next instalado pasó de 16.1.7 a 16.4.2, como pide el lock.
- T-04: `reportes-estaciones.ts` no se toca: filtra por nombre en memoria, no en la base.
- T-04: `insensitive` se traduce a `ILIKE`, con `_` y `%` como comodines. Se creó `lib/texto-insensible.ts` para escaparlos. Las consultas de gasolinera quedan con igualdad exacta (cambia lo previsto en el plan): los nombres siempre se guardan en mayúsculas y un comodín podría mezclar saldos.
- T-05: la verificación compara decimales sin ceros finales. Los importes conservan su valor exacto.
- T-07: 31 pruebas en verde.
- Ensayo en un PostgreSQL 17 temporal, ya borrado: 27 tablas sin diferencias con el esquema, copia verificada fila por fila y segunda ejecución rechazada con código 1.
- Ensayo de la app compilada sobre una copia: 20 rutas del panel con rol ADMIN y VENDEDOR sin errores, búsqueda de auditoría igual en minúsculas y mayúsculas, altas con id nuevos, semana reabierta y cerrada, y 10 de 10 pares de cobros simultáneos con un solo registro.
- Sin probar: inicio de sesión real, Inventario y Bodegas (llaman a la API contable), subida de imágenes y recorrido visual.
- T-08: datos definitivos en `ditcash_db`, verificados fila por fila. Contenedores detenidos y sin arranque automático; su volumen se conserva. Con ellos apagados, `npm run dev` responde 200 en el login y 16 páginas del panel (sesión de prueba, solo lectura).
- `npm run build` falló una vez por un aviso de seguridad de Next 16.4.2 y pasó al repetirlo. Ver VULN-007.

- 2026-12-29, T-09: el VPS ya no usaba Docker (servicio systemd y MariaDB). La guía se reescribió para instalar la versión nueva al lado y con PostgreSQL 16. Falta ensayar la copia desde MariaDB.

### QA
- [ ] Recorrido completo contra los criterios de aceptación
- [x] Auditoría con `owasp-security` (2026-12-28; sin problemas introducidos por este cambio; 14 previos en `audit/vulnerabilidades.md`)
- [ ] Commit con la skill `conventional-commits` y `status: IMPLEMENTED`
