# LUMEN v238 — Metas anuales y recorrido vertical tipo metro

**Fecha:** 26-12-2026  
**Base:** v237 — `LUMEN_v237_rediseño_itinerarios.zip`.

## Cambios

- **FIX-01:** botón *Configurar metas [año]* en el encabezado de Itinerarios. Abre el formulario existente de desafío lector con el año de la vista (admite futuro, p. ej. 2027). Conserva `lumen_desafios_v1` y utiliza la sincronización actual. Al guardar, refresca resumen de itinerarios y, si corresponde, Mi Año.
- **FIX-02:** el detalle expandido presenta un recorrido vertical de estaciones, sin portadas, por libro; incluye título, autor, estado, páginas leídas/pendientes, barra de progreso y acceso a la ficha. El orden permanece modificable con flechas.
- Los controles existentes de disponibilidad, agregar, quitar y trasladar están en **Administrar libros y disponibilidad**, que conserva su estado expandido tras reordenamientos y nuevas renderizaciones.
- Se mantienen los colores y las tipografías LUMEN. No se introduce ninguna librería externa.

## Publicación

Subir a GitHub Pages los archivos de la aplicación desde la raíz del ZIP (`index.html`, `css/`, `js/`, `views/`, `assets/`, `manifest.json`). La carpeta `audits/` es documentación de desarrollo y no requiere publicarse.

## Validación

- Sintaxis revisada de 31 archivos JS con `node --check`.
- Pruebas automatizadas de itinerarios existentes, arranque modular y dos fixes nuevas: ver `audits/`.
- Los datos del usuario se conservan en el navegador/Firebase; no vienen incluidos en el ZIP.
- No se ha realizado prueba manual real en Edge/Safari ni sincronización real de dos dispositivos. Verificar antes de dar la versión por aprobada.

## Pruebas manuales sugeridas

1. Abrir Itinerarios, seleccionar 2027, pulsar *Configurar metas 2027*, guardar 30 libros y 10.950 páginas; verificar cabecera y Mi Año.
2. Abrir Mitología; revisar la línea de metro, estados, progreso y enlace a ficha.
3. Abrir *Administrar libros y disponibilidad* y probar reordenar, modificar disponibilidad, agregar y quitar un libro de prueba; confirmar guardado tras recargar.
4. Comprobar que la v238 muestra los seis itinerarios existentes sin duplicarlos.
5. Comprobar Firebase y móvil antes de reemplazar definitivamente la versión estable.

## Áreas protegidas

No se modificaron los módulos de autenticación, núcleo de sincronización, inventario, exportador ni mapas. No hay migración de la estructura de itinerarios.
