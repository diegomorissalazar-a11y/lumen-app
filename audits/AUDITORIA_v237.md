# Auditoría LUMEN v236 → v237 — 24-12-2026

## Consistencia estructural

| Control | v236 | v237 | Variación |
|---|---:|---:|---:|
| Funciones nominales (regex) | 1006 | 1016 | +10 |
| Declaraciones variables simples (regex) | 3963 | 3995 | +32 |
| Archivos JavaScript | 31 | 31 | +0 |
| Funciones nominales eliminadas | — | 0 | Ninguna |

Funciones añadidas: itinerarioDiasRestantes, itinerarioIconSvg, itinerarioIdentidad, itinerarioIrAdministrar, itinerarioLocalHoy, itinerarioPendientesLibro, itinerarioProgresoAlCierre, itinerarioSetVisual, itinerarioToggleMenu, itinerarioTrasladarLibro.

La metodología de conteo utiliza expresiones regulares iguales para ambas versiones; el recuento no demuestra equivalencia semántica de todas las funciones. Las declaraciones arrow sin nombre `function` no se cuentan como funciones nominales.

## Alcance modificado

- `js/features/17-itineraries.js`: tarjetas, identidad visual, menú, presupuesto anual, traslado manual y compatibilidad de rutas sin año.
- `js/features/06-year-stats.js`: bloque resumen del plan lector en Mi Año.
- `css/12-itineraries.css`: estilos aditivos; no altera variables globales.
- `views/screens/itineraries.html`: textos de contexto.
- `index.html`, `manifest.json`, `js/bootstrap.js`: número de versión y control de caché.
- `README.md`: documentación de versión.

## Validaciones

- PASS: `node --check` en los 31 archivos JavaScript.
- PASS: `test_itinerarios_v234.js` (regresión: deduplicación, disponibilidad, cierre, continuación y año).
- PASS: `test_itinerarios_v237.js` (viabilidad 2027, libro compartido, libro leído en año previo, sin extensión, traslado manual, menú, rutas sin año y persistencia).
- PASS: `test_boot_v237.js` (27 vistas en orden, 30 cargas, recursos con versión 237).
- PASS: `test_desafio_v229.js` (metas independientes).
- PASS: `test_bibliography_v233.js` (normalización bibliográfica).
- PASS: `test_export_v230.js` (historial de lectura).

## Observaciones y riesgos

- No se ejecutó sincronización real en Firebase entre dispositivos ni restauración integral de un respaldo real.
- No se certifica el comportamiento visual interactivo completo en Edge/iOS; requiere pruebas posteriores a la publicación.
- Los itinerarios antiguos sin año siguen sin año y aparecen en sección específica para asignación manual.
- Los libros sin páginas no se tratan como libros de cero páginas; se marca estimación incompleta.
- El traslado manual mueve la relación del libro entre rutas, sin duplicar la ficha; comprobar antes de trasladar un libro parcialmente leído entre años.
- La programación de itinerarios es dinámica, no conserva una fotografía de plan original.
- El mapa de metro completo, recorrido vertical, subitinerarios y drag & drop quedan para etapas posteriores.

## Entrega
ZIP publicable con `index.html` en raíz; excluir carpeta `audits/` al subir a GitHub Pages.
