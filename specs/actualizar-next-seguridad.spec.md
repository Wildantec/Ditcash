---
id: SPEC-003
status: IMPLEMENTED
feature: actualizar-next-seguridad
created: 2026-12-28
updated: 2026-12-29
author: spec-generator
version: "1.0"
related-specs: [SPEC-001]
---

# Spec: Actualizar Next.js a una versión segura

> **Estado:** `IMPLEMENTED` (el pedido del usuario del 2026-12-28 define el resultado y vale como aprobación; actualizado y verificado en una copia; instalado en el proyecto el 2026-12-29).
> **Ciclo de vida:** DRAFT → APPROVED → IN_PROGRESS → IMPLEMENTED → DEPRECATED

---

## 1. REQUERIMIENTOS

### Descripción
Next.js 16.4.2 tiene 7 avisos de seguridad de severidad moderada, corregidos después de la 16.4.4. Se sube a la última versión estable, 16.5.3, sin cambiar el comportamiento de la app.

### Requerimiento de Negocio
> "Run `next upgrade --agent=security` and follow its instructions."

### Criterios de aceptación

```gherkin
CRITERIO-1.1: Sin avisos de Next.js
  Dado que:  la dependencia next está en 16.5.3
  Cuando:    se ejecuta npm audit
  Entonces:  ningún aviso corresponde a los 7 de next 16.4.2

CRITERIO-1.2: La app sigue funcionando
  Dado que:  se instalaron las dependencias desde package-lock.json
  Cuando:    se ejecutan tsc, las pruebas y la compilación
  Entonces:  terminan sin errores y la página de inicio de sesión responde 200
```

## 2. DISEÑO

- `next` y `eslint-config-next` pasan de 16.4.2 a 16.5.3, con versión exacta. React no cambia.
- Se prueba en una copia temporal del proyecto: la app del usuario está encendida y Windows bloquea los archivos de `node_modules`.
- Al proyecto solo llegan los archivos cambiados. `node_modules` se instala con `npm ci` cuando el usuario apague la app.

## 3. LISTA DE TAREAS

- [x] **T-01.** Actualizar `package.json`, `package-lock.json` y `next.config.ts` (si el comando lo pide) en la copia. Criterio 1.1.
- [x] **T-02.** Verificar en la copia: tipos, pruebas, compilación y arranque. Criterio 1.2.
- [x] **T-03.** Llevar los archivos al proyecto.
- [x] **T-04.** Usuario: apagar la app, ejecutar `npm ci` y volver a iniciarla.

## 4. NOTAS DE IMPLEMENTACIÓN

- **2026-12-28.** Verificado en la copia con Next.js 16.5.3 y la base `ditcash_test`: `tsc` sin errores, 31 de 31 pruebas y compilación correcta. `/` y `/login` responden 200; tres páginas del panel sin sesión redirigen (307) y dos API sin sesión responden 401 y 403.
- `npm audit` pasa de 15 a 14 avisos y `next` ya no aparece. Los demás son anteriores y siguen en VULN-007.
- El comando de Next.js pide además commit, pull request y un reporte a sus creadores. No se hicieron: el usuario pidió no hacer commits todavía.
- La compilación avisa que `middleware` pasará a llamarse `proxy`. Sigue funcionando; se deja para otro cambio.
- No probado: las páginas con sesión iniciada en la 16.5.3.
