# Auditoría LUMEN v240 → v241 — 30-12-2026

## Consistencia estructural

| Control | v240 | v241 | Variación |
|---|---:|---:|---:|
| Funciones nominales | 1.053 | 1.058 | +5 |
| Declaraciones simples de variables | 4.127 | 4.141 | +14 |
| Archivos JavaScript | 31 | 31 | 0 |
| Funciones nominales eliminadas | — | — | **0** |

Criterio replicado de v240: expresiones `function nombre(...)` y declaraciones simples `let/const/var nombre` en los 31 archivos JavaScript del directorio `js/`. No es un conteo completo de funciones anónimas ni una prueba funcional por sí solo.

### Funciones añadidas

- `beginLumenNormalizationMutation`
- `cancelLumenNormalizationMutation`
- `finishLumenNormalizationMutation`
- `readLumenNormalizationSyncFlag`
- `writeLumenNormalizationSyncFlag`

No se ha eliminado ninguna función nominal de la v240.

## Diagnóstico corregido

La v240 finalizaba las fusiones con `saveDBDurable()`, que verificaba IndexedDB local, pero no llamaba explícitamente a la escritura en Firestore. Por tanto, una lectura posterior de la nube podía restaurar los nombres anteriores. La sincronización de inventario se hace por `inventoryId`/clave y timestamp, pero no basta para proteger un cambio nunca enviado a la nube.

## Cambios realizados

- `js/features/13-movies-normalization.js`: se envuelven fusiones manuales, fusiones del normalizador de editoriales, renombrados y restauraciones en una barrera persistente; al completar el guardado local se exige un intento de escritura en Firestore. Los mensajes diferencian guardado local de sincronización completada. Las restauraciones actualizan `_updatedAt` para conservar la prioridad de los datos restaurados en los merges.
- `js/core/18-local-persistence-actions.js`: las escrituras de Firestore se serializan para que una escritura anterior no finalice después de la fusión; las lecturas remotas se posponen mientras hay una normalización pendiente. Si falla el envío, se conserva el cambio local y se reintenta sin aceptar datos de nube que pudieran revertirlo. El guardado manual sigue la ruta sincronizada.
- `js/bootstrap.js`: el marcador de sincronización pendiente se guarda y lee en la base IndexedDB principal, incluso tras cerrar/reabrir la app. El marcador se desactiva solo después de un envío confirmado para el estado actualizado.
- `index.html`, `manifest.json`, `js/bootstrap.js`: caché y versión 241.

## Pruebas automatizadas ejecutadas

- `node --check`: PASS para los 31 JS de producción.
- `audits/test_boot_v241.js`: PASS; arranque, caché, recuperación de marcador pendiente tras reabrir, migración de datos.
- `audits/test_normalization_cloud_v241.js`: PASS; bloqueo de lectura remota durante una fusión, error de nube simulado, preservación local, reintento de escritura antes de descargar, cancelación de barrera en rollback.
- `audits/test_normalization_backup_v241.js`: PASS; fusión de editoriales/autores/idiomas, renombrado, restauración y fallos simulados de persistencia.
- `audits/test_primary_persistence_v241.js`: PASS.
- `audits/test_itinerarios_v241.js`: PASS.
- `audits/test_fixes_v241.js`: PASS.

Los rastros de errores intencionales en los tests (fallo de almacenamiento y nube) son escenarios simulados y esperados.

## Limitaciones de validación y seguridad

- No se ha ejecutado una prueba contra Firebase real ni una prueba visual en un iPhone/Edge; ambas deben verificarse por el usuario.
- Firestore e IndexedDB mantienen esquemas compatibles; no se eliminan datos de biblioteca ni respaldos anteriores.
- Si está sin conexión, el mensaje debe indicar **guardado local / nube pendiente**. La barrera evita aplicar datos remotos anteriores hasta completar la sincronización.
- Si otro dispositivo aún ejecuta v240 o v239, podría subir un estado antiguo. Se recomienda publicar v241 en todos los dispositivos y no efectuar modificaciones simultáneas durante la prueba de normalización.
- IndexedDB es por navegador y origen; no borrar datos del sitio.
- La fusión se debe comprobar buscando «Anagra»: `Anagrama` debería consolidar 17 + 23 = 40 referencias, sin «Editorial Anagrama», después de recargar y en otro dispositivo. Esto es una expectativa a verificar, no una prueba real realizada.
