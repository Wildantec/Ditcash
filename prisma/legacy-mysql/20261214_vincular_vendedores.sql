-- Vincula fichas existentes por cédula sin reemplazar cuentas ya asociadas
-- ni modificar puntos, evaluaciones, evidencias o canjes.
START TRANSACTION;

UPDATE vendedores AS ficha
JOIN usuarios AS cuenta ON cuenta.cedula = ficha.cedula
LEFT JOIN vendedores AS vinculada ON vinculada.usuarioId = cuenta.id
SET ficha.usuarioId = cuenta.id
WHERE ficha.usuarioId IS NULL AND vinculada.id IS NULL;

-- Crea la ficha faltante para cuentas vendedoras sin otra ficha por la misma cédula.
INSERT INTO vendedores (cedula, nombre, activo, usuarioId, createdAt, updatedAt)
SELECT cuenta.cedula, COALESCE(NULLIF(TRIM(cuenta.nombre), ''), cuenta.username),
       TRUE, cuenta.id, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM usuarios AS cuenta
LEFT JOIN roles AS rol ON rol.id = cuenta.roleId
LEFT JOIN vendedores AS vinculada ON vinculada.usuarioId = cuenta.id
LEFT JOIN vendedores AS por_cedula ON por_cedula.cedula = cuenta.cedula
WHERE UPPER(TRIM(COALESCE(rol.nombre, cuenta.rol))) = 'VENDEDOR'
  AND vinculada.id IS NULL AND por_cedula.id IS NULL;

COMMIT;
