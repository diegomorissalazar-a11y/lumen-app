# LUMEN v240 — Persistencia principal en IndexedDB

**Fecha:** 27-12-2026  
**Base:** v239 — `LUMEN_v239_respaldos_normalizacion.zip`.

## Problema corregido

La v239 almacenaba los respaldos incrementales de normalización en IndexedDB, pero seguía guardando la biblioteca completa en `localStorage` bajo `lumen_db_v1`. Cuando esa clave alcanzaba la cuota del navegador, la fusión quedaba cancelada aunque el respaldo se hubiera creado correctamente.

## Cambios de v240

- La biblioteca principal pasa a `lumen_primary_storage_v1` / `snapshots` en IndexedDB.
- Antes de cargar los módulos de LUMEN, el arranque busca el snapshot principal.
- Si no existe, migra `lumen_db_v1` desde localStorage, verifica la escritura mediante lectura de retorno y solo entonces elimina la clave antigua para liberar cuota.
- Si existen simultáneamente un snapshot IndexedDB y una copia local heredada, reconcilia registros por ID y `_updatedAt`, conserva registros heredados sin ID y verifica el resultado antes de retirar la copia local.
- Los guardados ordinarios se serializan en una cola de escrituras IndexedDB.
- `saveDBDurable()` espera la escritura y su verificación; las fusiones, renombrados y restauraciones de normalización utilizan esta ruta antes de declararse completados.
- Los recursos gráficos se guardan en su almacén IndexedDB existente antes de finalizar la escritura del snapshot.
- Si IndexedDB no está disponible, se conserva un modo de compatibilidad con localStorage; si la cuota también está agotada, el guardado informa el fallo y las operaciones críticas se cancelan.
- El mecanismo de respaldos de normalización de v239 se conserva.

## Archivos modificados

- `js/bootstrap.js`: apertura, migración, reconciliación y verificación del almacenamiento principal antes del arranque modular.
- `js/core/01-firebase-data.js`: lectura inicial desde el snapshot precargado.
- `js/core/18-local-persistence-actions.js`: escritura serializada y durable en IndexedDB, compactación y diagnóstico.
- `js/core/02-canonical-history-sync.js`: rutas de sincronización local redirigidas al nuevo almacenamiento.
- `js/core/09-auth-runtime.js`: rutas de autenticación/sincronización redirigidas al nuevo almacenamiento.
- `js/features/13-movies-normalization.js`: fusiones, cambios de nombre y restauraciones esperan persistencia durable.
- `index.html`, `manifest.json`: versión y caché v240.

## Auditoría v239 → v240

| Control | v239 | v240 | Variación |
|---|---:|---:|---:|
| Funciones nominales | 1.046 | 1.053 | +7 |
| Declaraciones simples de variables | 4.094 | 4.127 | +33 |
| Archivos JavaScript | 31 | 31 | 0 |
| Funciones nominales eliminadas | — | 0 | Ninguna |

Criterio idéntico a la auditoría anterior: `function nombre(...)` y declaraciones `let/const/var nombre`, sobre los 31 archivos de `js/`. No incluye pruebas de `audits/`, no cuenta exhaustivamente funciones arrow y no sustituye pruebas funcionales.

## Pruebas ejecutadas

- `node --check` en los 31 archivos JavaScript: PASS.
- `audits/test_boot_v240.js`: PASS — migración de localStorage a IndexedDB antes de cargar módulos, verificación, liberación de cuota, reconciliación con copia heredada coexistente y caché v240.
- `audits/test_primary_persistence_v240.js`: PASS — `saveDBDurable()` espera escritura IndexedDB y no intenta guardar la biblioteca principal en localStorage.
- `audits/test_itinerarios_v240.js`: PASS — regresión de itinerarios.
- `audits/test_fixes_v240.js`: PASS — regresión de metas y recorrido.
- `audits/test_normalization_backup_v240.js`: PASS — fusiones de editoriales/autores/idiomas, renombrado, restauración selectiva, preservación de registros ajenos, rollback ante fallo de persistencia y descarga alternativa.

Los mensajes de error de cuota y fallo IndexedDB que aparecen en la prueba de normalización son fallos deliberadamente simulados para comprobar el rollback y el fallback JSON; la prueba termina PASS.

## Consideraciones de datos y despliegue

- La migración es no destructiva: la clave `lumen_db_v1` solo se elimina después de escribir y leer de vuelta un snapshot válido en IndexedDB.
- Una vez migrada la biblioteca, v240 considera IndexedDB como almacenamiento principal. **No se debe volver a publicar v239 sobre el mismo perfil sin exportar/restaurar antes**, porque v239 no sabe leer el nuevo almacén principal.
- IndexedDB es local al navegador y origen. La sincronización Firestore sigue siendo el mecanismo entre dispositivos; no se cambió el esquema de nube.
- Los respaldos incrementales de normalización siguen siendo locales y exportables a JSON.
- La primera apertura de v240 puede tardar más mientras se migra la biblioteca. No cerrar la pestaña hasta que LUMEN termine de cargar.
- Se recomienda realizar una exportación general de la biblioteca antes de publicar una versión nueva, como medida preventiva.

## Pruebas manuales pendientes

1. Publicar v240 en el mismo origen donde se usa v239 y abrirla con conexión estable.
2. Esperar el mensaje de arranque y confirmar que la biblioteca conserva el mismo número de registros.
3. Abrir Mapas → Normalizar nombres → Editoriales y fusionar dos nombres de prueba.
4. Confirmar que la operación termina y que aparece un respaldo en el gestor.
5. Restaurar ese respaldo y comprobar que vuelve el nombre original.
6. Revisar la consola: no debe aparecer `QuotaExceededError` para `lumen_db_v1`; esa clave ya no debe ser el destino de escritura principal.
7. Comprobar sincronización Firestore y apertura en un segundo dispositivo.
