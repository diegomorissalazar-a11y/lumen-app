# LUMEN v237 — Itinerarios anuales y resumen visual
Fecha: 24-12-2026
Versión base: v236

## Cambios implementados
- Resumen editorial anual y tarjetas sándwich compactas, con líneas mini-metro, sin portadas.
- Colores e iconos configurables, aplicados a itinerarios existentes mediante valores de presentación no destructivos.
- Menú contextual de tres puntos, preservando las acciones existentes de edición, cierre, archivo, eliminación y continuación.
- Planificación por año y visibilidad de itinerarios sin año asignado para que el usuario decida su año.
- Viabilidad dinámica según páginas pendientes conocidas, lectura anual registrada y días restantes según calendario de Santiago.
- Evita doble contabilización de la misma ficha en el total anual.
- Resumen compacto de itinerarios en Mi Año, con acceso directo.
- Traslado manual de libros no terminados entre itinerarios de años posteriores, sin alterar biblioteca ni historial.
- Continuaciones temáticas heredan identidad visual y parten del año siguiente por defecto.

## Archivos cambiados
`index.html`, `manifest.json`, `js/bootstrap.js`, `js/features/17-itineraries.js`, `js/features/06-year-stats.js`, `css/12-itineraries.css`, `views/screens/itineraries.html`, `README.md`.

## Módulos no tocados
Firebase Auth, motor de sincronización, almacenamiento central, exportadores, inventario bibliográfico, Mapas e Influencias, estadísticas restantes, tipografías, colores globales y lógica de calendario semanal.

## Publicación
El ZIP incluye `index.html` en la raíz y carpetas `js/`, `css/`, `views/`, `assets/`; `audits/` contiene informes y pruebas, y **NO se publica en GitHub**. Subir a GitHub solo los archivos y carpetas de la aplicación.

## Pruebas antes de usar
1. Crear un respaldo de la biblioteca desde LUMEN.
2. Cargar v237 y abrir Mi Año → Itinerarios.
3. Verificar la asignación de año de las rutas antiguas, incluidas las que no tienen año.
4. Probar menú de tres puntos, color/icono, edición, cierre/reapertura y una continuación.
5. Crear un itinerario para 2028 y trasladar manualmente un libro pendiente de 2027.
6. Comprobar que el libro conserva su historial, y que la suma anual no cuenta dos veces libros compartidos.
7. Comprobar sincronización entre dispositivos antes de editar simultáneamente los mismos itinerarios.

## Limitaciones de la etapa 1
El recorrido de metro vertical, el mapa interactivo global, las estaciones compartidas en mapas, las ramificaciones jerárquicas y el arrastre móvil corresponden a etapas posteriores. No hay pruebas de Firebase real ni de interacción gráfica en navegador autenticado en este entorno. Los libros sin extensión dan estimación incompleta; el cálculo de páginas históricas sin fechas precisas depende de la información disponible.
