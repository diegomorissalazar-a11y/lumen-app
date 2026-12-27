# LUMEN v239 — Respaldos seguros de normalización

**Fecha:** 27-12-2026  
**Base:** v238 — `LUMEN_v238_metas_y_recorrido_metro.zip`.

## Cambios aplicados

- Las fusiones manuales de autores, editoriales e idiomas guardan el respaldo incremental previo en una base IndexedDB independiente: `lumen_safety_backups_v1` / `normalization`.
- Los cambios de nombre canónico usan el mismo mecanismo de respaldo verificable.
- La normalización canónica específica de editoriales (`mergePublisherNames`) también queda protegida por respaldo previo.
- Si IndexedDB no está disponible o no permite escribir, LUMEN descarga un JSON del respaldo y cancela la operación sin modificar los datos.
- Si falla la persistencia de biblioteca, inventario, mapas o catálogo después de crear el respaldo, la operación intenta revertir el estado local anterior.
- Se incorpora **Respaldos y restauración** en Mapas → Normalizar nombres. Permite listar respaldos, exportar uno o todos, restaurar operaciones y migrar respaldos heredados de localStorage.
- Los respaldos heredados se conservan hasta que el usuario migre y decida eliminar explícitamente la copia local; no se borran automáticamente.
- La restauración reemplaza solo los registros capturados por la operación y conserva registros no afectados.

## Archivos modificados

- `js/features/13-movies-normalization.js`
- `views/screens/maps.html`
- `js/bootstrap.js`
- `index.html`
- `manifest.json`
- `README.md`
- `audits/` (auditoría y pruebas v239)

## Persistencia y alcance

- Los respaldos nuevos quedan en IndexedDB del navegador/dispositivo donde se ejecuta la operación. No se sincronizan con Firebase; usar Exportar JSON para archivarlos o transferirlos.
- Los datos bibliográficos continúan usando los mecanismos existentes de localStorage/Firebase.
- No se modifica el esquema de libros, inventario, influencias ni mapas.
- No se modifica autenticación, el núcleo de sincronización, itinerarios, metas lectoras ni estadísticas.
- Los respaldos heredados de `lumen_manual_norm_backup_*` y `lumen_rename_backup_*` pueden exportarse y migrarse al nuevo gestor.

## Validaciones

- `node --check` para los 31 archivos JavaScript de la aplicación.
- `audits/test_boot_v239.js`: arranque modular y caché v239.
- `audits/test_itinerarios_v239.js`: regresión de itinerarios.
- `audits/test_fixes_v239.js`: regresión de metas y recorrido.
- `audits/test_normalization_backup_v239.js`: fusiones manuales de editoriales, autores e idiomas, fusión canónica editorial, renombrado, migración de respaldos heredados, restauración selectiva, preservación de registros no afectados, rollback ante fallo de persistencia y fallback JSON cuando IndexedDB falla.

## Pruebas manuales recomendadas

1. En un perfil de prueba, abrir Mapas → Normalizar nombres → Editoriales.
2. Fusionar dos nombres de prueba y verificar que aparece un respaldo en **Respaldos y restauración**.
3. Exportar el respaldo individual y comprobar que el archivo JSON se descarga.
4. Restaurar el respaldo y verificar que las fichas afectadas vuelven a su estado anterior.
5. Probar Editar nombre canónico y luego restaurar.
6. Si existen respaldos antiguos en localStorage, exportarlos, migrarlos a IndexedDB y solo entonces, si se desea, eliminar la copia local desde el gestor.
7. Verificar sincronización real entre dispositivos después de una fusión de prueba.

No ejecutar pruebas destructivas con nombres reales sin antes exportar un respaldo general de LUMEN.
