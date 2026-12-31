# Auditoría LUMEN v241 → v242 — 31-12-2026

## Consistencia estructural

| Control | v241 | v242 | Variación |
|---|---:|---:|---:|
| Funciones nominales | 1,058 | 1,067 | +9 |
| Declaraciones simples de variables | 4,141 | 4,134 | -7 |
| Archivos JavaScript | 31 | 31 | 0 |
| Funciones nominales eliminadas | — | — | **0** |

Criterio replicado de v241: regex `function nombre(...)` y declaraciones `let/const/var nombre` en los 31 JS. La reducción de declaraciones de variables se debe a la consolidación de los procedimientos de fusión; ninguna función nominal preexistente se eliminó. El conteo estructural no sustituye las pruebas funcionales.

### Funciones añadidas

- `canonicalPublisherDisplayName`
- `lumenRunManualNormMerge`
- `lumenTaxonomyApply`
- `lumenTaxonomyAssert`
- `lumenTaxonomyAuthorReplace`
- `lumenTaxonomyCanonicalMerge`
- `lumenTaxonomyFields`
- `lumenTaxonomyMatch`
- `lumenTaxonomyResiduals`

### Funciones eliminadas

**Ninguna**.

### Archivos JavaScript modificados

- `js/bootstrap.js`
- `js/core/01-firebase-data.js`
- `js/core/02-canonical-history-sync.js`
- `js/core/17-sync-v2.js`
- `js/features/13-movies-normalization.js`

## Modificaciones funcionales

- Un único ejecutor de normalización y guardado protegido por respaldo, usado por el panel de Normalizar nombres, el normalizador de editoriales y el de idiomas.
- Reemplazo de alias y de IDs canónicos en fichas, ediciones bibliográficas, inventario y relaciones aplicables, con reglas distintas para autorías múltiples e idiomas de la obra/edición.
- En la edición de nombre canónico, conservación del ID cuando no existe previamente otra identidad de destino.
- Los alias manuales de idiomas ahora son consultados por el normalizador general; las importaciones y relecturas no pueden reintroducir el alias retirado por omitir esa tabla.
- El catálogo remoto se reconcilia con los alias consolidados locales antes de guardarse. Se respetan las barreras de sincronización pendientes de v241.
- Verificación posterior de nombres originales y referencias a IDs retirados, lectura tras guardar en IndexedDB y mensajes diferenciados para almacenamiento local y nube.

## Pruebas automatizadas ejecutadas

1. `node --check` en los **31 JS** de producción: PASS.
2. `audits/test_boot_v242.js`: PASS (arranque, migración, caché v242).
3. `audits/test_fixes_v241.js`: PASS (metas e itinerarios).
4. `audits/test_itinerarios_v241.js`: PASS (motor de itinerarios).
5. `audits/test_normalization_cloud_v241.js`: PASS (barrera local/nube y conflictos simulados).
6. `audits/test_primary_persistence_v241.js`: PASS (persistencia principal).
7. `audits/test_normalization_flow_v242.js`: PASS (flujo completo, respaldos, restauración, renombrado y fallos inducidos).
8. `audits/test_taxonomies_v242.js`: PASS (tres modelos y campos secundarios con recarga simulada).
9. `audits/test_anagrama_40_v242.js`: PASS (**17+23=40** sobre datos sintéticos, posterior recarga, importación de nombre antiguo, catálogo remoto antiguo e inventario remoto antiguo).

## Límites de la validación

- Los ensayos usaron **datos simulados**; no se accedió a la biblioteca privada ni a Firebase real del usuario. Se debe verificar la operación en el navegador y la persistencia después de recargar y sincronizar.
- IndexedDB local y el catálogo canónico histórico deben conservarse. No borrar datos del navegador ni publicar simultáneamente una versión antigua en otro dispositivo.
- Si el conteo real no termina en 40, revisar el identificador de cada ficha antes de suponer que las 17+23 referencias son registros únicos.
- No se cambió la taxonomía de géneros, historia, clasificación audiovisual ni datos no relacionados.
