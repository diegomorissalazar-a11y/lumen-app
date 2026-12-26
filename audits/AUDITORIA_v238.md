# Auditoría LUMEN v237 → v238 — 26-12-2026

## Consistencia estructural

| Control | v237 | v238 | Variación |
|---|---:|---:|---:|
| Funciones nominales | 1016 | 1018 | +2 |
| Declaraciones simples de variables | 3995 | 4007 | +12 |
| Archivos JS | 31 | 31 | +0 |
| Funciones eliminadas (por nombre) | — | 0 | — |

**Funciones añadidas:** `itinerarioAbrirFicha`, `itinerarioToggleAdmin`.  
**Funciones nominales eliminadas:** Ninguna.

La comparación utiliza las mismas expresiones regulares que la auditoría anterior: `function nombre(...)` y declaraciones `let/const/var nombre`. No cuenta de modo exhaustivo funciones arrow ni equivale a prueba de funcionamiento.

## JavaScript modificados
- `js/bootstrap.js`
- `js/features/04-home-plan.js`
- `js/features/17-itineraries.js`

## Vistas/estilos modificados
- `css/12-itineraries.css`: recorrido vertical, panel de administración y botón de metas.
- `index.html`, `js/bootstrap.js`, `manifest.json`: versión/caché v238.
- `README.md`: guía y pruebas.

## Pruebas realizadas
- `node --check` para los 31 JS: **PASS**.
- `audits/test_itinerarios_v238.js`: **PASS** — regresión de itinerarios, libros únicos, traslado, persistencia.
- `audits/test_boot_v238.js`: **PASS** — 27 vistas, 30 cargas, caché versión v238.
- `audits/test_fixes_v238.js`: **PASS** — formulario de metas 2027, almacenamiento existente, resumen, cuatro estados del recorrido, sin portadas, controles.

## Límites de certificación
No se ha conectado una cuenta Firebase real ni se han ejecutado pruebas visuales manuales de Edge/iOS. Se recomienda publicar tras respaldo de datos y probar la sincronización entre dispositivos.
