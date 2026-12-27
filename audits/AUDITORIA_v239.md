# Auditoría LUMEN v238 → v239 — 27-12-2026

## Consistencia estructural

| Control | v238 | v239 | Variación |
|---|---:|---:|---:|
| Funciones nominales | 1.018 | 1.046 | +28 |
| Declaraciones simples de variables | 4.007 | 4.094 | +87 |
| Archivos JavaScript de la aplicación | 31 | 31 | 0 |
| Funciones nominales eliminadas | — | 0 | Ninguna |

La comparación usa el mismo criterio de la auditoría v238: `function nombre(...)` y declaraciones `let/const/var nombre`, sobre los 31 archivos de `js/`. No incluye los archivos de pruebas bajo `audits/`; no cuenta exhaustivamente funciones arrow ni equivale a una prueba funcional.

### Funciones nominales añadidas

- `convertLegacyNormalizationBackup`
- `downloadLumenNormalizationJSON`
- `ensureLumenNormBackupModal`
- `exportAllLumenNormBackups`
- `exportLumenNormBackup`
- `getLumenNormBackup`
- `getLumenNormBackups`
- `lumenNormBackupId`
- `lumenNormCanonicalSnapshots`
- `lumenNormClone`
- `lumenNormEntrySnapshots`
- `lumenNormInventorySnapshots`
- `lumenNormRecordFromSnapshots`
- `lumenNormRelationSnapshots`
- `lumenNormRestoreArraySnapshot`
- `migrateLegacyLumenNormBackup`
- `migrateLegacyLumenBackupAndRefresh`
- `normalizationLegacyBackupItems`
- `openLumenNormBackupDB`
- `openNormalizationBackupManager`
- `persistNormalizationBackupOrOfferDownload`
- `putLumenNormBackup`
- `renderLumenNormBackupManager`
- `removeLegacyNormalizationBackup`
- `restoreLegacyLumenNormBackup`
- `restoreLocalStorageRaw`
- `restoreLumenNormBackup`
- `updateLumenNormBackup`

El recuento de nombres añadidos es +28 y coincide con la variación nominal. No se detectaron eliminaciones.

## Archivos modificados

- `js/features/13-movies-normalization.js`: motor IndexedDB, respaldos incrementales, restauración selectiva, exportación, migración de respaldos heredados, protección de merge/rename de autores, editoriales e idiomas y merge editorial canónico.
- `views/screens/maps.html`: acceso al administrador de respaldos.
- `js/bootstrap.js`, `index.html`, `manifest.json`: versión y caché v239.

## Pruebas ejecutadas

- `node --check` en los 31 archivos JavaScript: **PASS**.
- `audits/test_boot_v239.js`: **PASS** — 27 vistas, 30 cargas JS y caché v239.
- `audits/test_itinerarios_v239.js`: **PASS** — regresión de itinerarios.
- `audits/test_fixes_v239.js`: **PASS** — regresión de metas y recorrido.
- `audits/test_normalization_backup_v239.js`: **PASS** — fusiones manuales de editoriales/autores/idiomas, fusión canónica editorial, renombrado, IndexedDB, restauración selectiva, preservación de registros ajenos, migración legacy, rollback y descarga alternativa.

## Protección de datos

- El respaldo se escribe y verifica en IndexedDB antes de mutar registros.
- No se usa localStorage para almacenar los nuevos respaldos.
- Si IndexedDB falla, se ofrece un JSON descargable y se cancela la operación.
- Si falla el guardado de los datos después del respaldo, se intenta restaurar el estado local previo.
- Los respaldos heredados no se eliminan automáticamente. El usuario puede migrarlos y eliminar la copia local solo tras verificar que la copia IndexedDB existe.

## Límites de certificación

- Pruebas con IndexedDB simulado en Node; no equivalen a prueba visual real en Edge/iOS.
- No se probó Firebase real ni sincronización entre dos dispositivos.
- Los respaldos IndexedDB son locales al navegador/dispositivo; exportar JSON para archivo externo.
- Se recomienda validar una fusión y restauración con nombres de prueba antes de operar con datos reales.
