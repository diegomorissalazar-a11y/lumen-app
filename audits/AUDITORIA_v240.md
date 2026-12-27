# Auditoría LUMEN v239 → v240 — 27-12-2026

## Consistencia estructural

| Control | v239 | v240 | Variación |
|---|---:|---:|---:|
| Funciones nominales | 1.046 | 1.053 | +7 |
| Declaraciones simples de variables | 4.094 | 4.127 | +33 |
| Archivos JavaScript | 31 | 31 | 0 |
| Funciones nominales eliminadas | — | 0 | Ninguna |

Se aplicó el mismo criterio de la auditoría v239: `function nombre(...)` y declaraciones `let/const/var nombre`, sobre los 31 archivos JavaScript de `js/`. No cuenta exhaustivamente arrow functions ni representa por sí solo una prueba funcional.

### Funciones nominales añadidas

- `getLumenPrimaryStorageInfo`
- `openLumenPrimaryStorageDB`
- `prepareLumenPrimaryStorage`
- `readLumenPrimarySnapshot`
- `writeLumenPrimarySnapshot`
- `enqueueLumenPrimaryWrite`
- `saveDBDurable`

No se detectaron funciones nominales eliminadas.

### Variables añadidas

33 declaraciones simples nuevas, principalmente para la apertura/migración/verificación del almacén principal IndexedDB y la cola de escrituras. No se detectaron eliminaciones bajo el mismo criterio de recuento.

## Archivos modificados

- `js/bootstrap.js` — prepara el almacenamiento principal antes de cargar los módulos, migra y verifica el snapshot heredado, reconcilia una copia local coexistente y libera `lumen_db_v1` solo tras verificación.
- `js/core/01-firebase-data.js` — `loadDB()` usa el snapshot precargado en memoria.
- `js/core/18-local-persistence-actions.js` — persistencia principal serializada en IndexedDB, guardado durable y compactación de inicio.
- `js/core/02-canonical-history-sync.js` — reemplaza escrituras directas de `lumen_db_v1` por persistencia principal.
- `js/core/09-auth-runtime.js` — reemplaza escrituras directas de `lumen_db_v1` por persistencia principal.
- `js/features/13-movies-normalization.js` — fusiones, renombrados y restauraciones esperan `saveDBDurable()` antes de confirmarse; rollback también espera persistencia.
- `index.html`, `manifest.json` — versión/caché v240.

## Pruebas ejecutadas

- `node --check` para los 31 archivos JavaScript de la aplicación: PASS.
- `audits/test_boot_v240.js`: PASS. Simula una biblioteca local heredada, verifica su migración a IndexedDB antes de cargar módulos, confirma que la clave local se elimina solo después de verificar y prueba reconciliación con una copia local coexistente.
- `audits/test_primary_persistence_v240.js`: PASS. Confirma que `saveDBDurable()` espera la escritura verificada en IndexedDB y que la biblioteca principal ya no consume la cuota de localStorage.
- `audits/test_itinerarios_v240.js`: PASS.
- `audits/test_fixes_v240.js`: PASS.
- `audits/test_normalization_backup_v240.js`: PASS. Cubre fusiones de editoriales, autores e idiomas; cambio de nombre; restauración selectiva; conservación de registros no afectados; rollback ante fallo de persistencia; y alternativa JSON cuando IndexedDB falla.

Los errores de persistencia impresos por la prueba de normalización son fallos simulados deliberadamente y forman parte de la prueba de rollback/fallback.

## Protección de datos y límites

- La clave `lumen_db_v1` se retira solo después de que IndexedDB confirme la escritura y la lectura de retorno.
- Si la migración falla, la copia local heredada se conserva y el arranque entra en modo de compatibilidad; no se borra la fuente.
- Si existen un snapshot IndexedDB y una copia local, se reconcilian por ID y `_updatedAt` antes de retirar la copia local. Registros heredados sin ID también se conservan.
- Las escrituras ordinarias se serializan para evitar que una escritura atrasada sobrescriba otra más reciente.
- Las operaciones críticas de normalización esperan la confirmación de IndexedDB antes de marcarse como completadas.
- Firestore y su esquema de sincronización no se modificaron. No se ejecutó una prueba contra Firebase real.
- IndexedDB es local al navegador/origen. Los respaldos incrementales de normalización siguen siendo exportables a JSON y no se sincronizan automáticamente entre dispositivos.
- Después de migrar, no volver a v239 sobre el mismo perfil sin exportar/restaurar, ya que v239 no lee el almacén principal nuevo.

## Validación manual pendiente

Prueba real en Edge/iOS, fusión y restauración de una editorial de prueba, revisión de persistencia después de recargar, y sincronización Firestore entre dispositivos.
