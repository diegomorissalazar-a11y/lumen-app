# LUMEN v245 — Protección de cierre de lectura y fechas automáticas

Fecha: 02-01-2027 (Santiago de Chile).

## Cambios
- El botón «✓ Terminé» permanece deshabilitado si el progreso visible es inferior al 100 %: página exacta final en modo páginas o 100 % en modo ebook.
- La función `finishBook()` repite la validación y no marca un libro como leído si no está completamente avanzado; rechaza cierres duplicados.
- Fecha de finalización obtenida de `todaySantiagoStr()` al cerrar; mes y año derivados automáticamente de esa fecha.
- En la ficha, mes y año de lectura son de solo lectura; para corregirlos, rectificar explícitamente la fecha de finalización.
- Compatibilidad: los libros leídos anteriormente sin una fecha exacta conservan sus mes/año históricos y no reciben fechas inventadas.
- No se modifican registros de lecturas históricos, Firebase, importaciones, itinerarios ni otras secciones.

## Archivos con cambios funcionales
- `js/features/08-reading-progress.js`
- `js/core/03-navigation-entry-search.js`
- `js/features/05-library-notes.js`
- `views/modals/progress.html`
- `views/modals/add-entry.html`

## Archivos con cambios de versión
- `index.html`
- `js/bootstrap.js`
- `manifest.json`

## Verificaciones realizadas
- `node --check`: 31 JavaScript sin errores.
- `audits/test_finish_guard_v245.js`: validación del botón y función, fecha local, 100 % ebook y conservación histórica.
- `audits/test_boot_v245.js`, `test_week_boundary_v244.js`, `test_map_read_status_v243.js`, `test_taxonomies_v242.js`, `test_normalization_flow_v242.js`, `test_itinerarios_v241.js`, `test_primary_persistence_v241.js`: aprobados.
- Auditoría comparativa en `audits/AUDITORIA_v245.md`.

## Prueba manual recomendada
1. Abrir una lectura con avance parcial; «Terminé» debe estar deshabilitado.
2. Escribir la página final completa; el botón debe habilitarse sin guardar previamente.
3. Terminar y abrir su ficha: comprobar estado «Leído», fecha, mes y año.
4. Editar fecha final en una ficha leída: mes y año deben seguir la fecha y no permitir cambios independientes.
5. Verificar en otro dispositivo la sincronización real. No se ha comprobado en esta ejecución.

## Publicación
El ZIP contiene exactamente dos carpetas de primer nivel: `github/` (publicable, 75 archivos) y `audits/` (informes y pruebas). Publicar el contenido de `github/` en la raíz de GitHub Pages.
