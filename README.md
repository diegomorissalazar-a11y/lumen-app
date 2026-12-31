# LUMEN v242 — Consistencia de autores, editoriales e idiomas

Versión base: v241 · Fecha: 31-12-2026.

## Cambios

- Motor común de fusiones y renombramientos de autores, editoriales e idiomas; conserva la estructura bibliográfica existente.
- Reconciliación de nombres e identificadores canónicos y alias, sin alterar las fichas no involucradas.
- Editoriales: normalización conjunta de ficha, edición consultada, edición bibliográfica, inventario y relaciones asociadas.
- Autores: mantiene autorías múltiples, referencias de autor y mapas de influencias; no fusiona por semejanza sin aprobación.
- Idiomas: integra equivalencias aprobadas con alias manuales sin confundir idioma original y de edición.
- Normalización posterior de registros antiguos o remotos, incluida la llegada de catálogos desactualizados.
- Verificación previa al mensaje de éxito, respaldos incrementales de IndexedDB y restauración.

## Archivos de aplicación modificados

`index.html`, `manifest.json`, `js/bootstrap.js`, `js/core/01-firebase-data.js`, `js/core/02-canonical-history-sync.js`, `js/core/17-sync-v2.js`, `js/features/13-movies-normalization.js`.

## Módulos protegidos y no tocados

Inicio, Mi Año, itinerarios, hábitos, estadísticas, portadas, autenticación, sistema de metas, estilos y vistas. No se eliminan registros ni se hace una migración destructiva.

## Publicación

Publicar `index.html`, `manifest.json`, las carpetas `js/`, `css/`, `views/`, `assets/` tal como están dentro del ZIP. La carpeta `audits/` puede mantenerse fuera de GitHub. Evitar subir simultáneamente versiones anteriores en otros dispositivos.

## Prueba manual recomendada

1. Confirmar que aparece v242 y que la biblioteca se carga correctamente.
2. En Mapas → Normalizar → Normalizar nombres → Editoriales, fusionar «Editorial Anagrama» hacia «Anagrama» una vez.
3. Buscar «Anagra» tras la operación. Si las 17 y 23 referencias son distintas, comprobar que queda «Anagrama» con 40.
4. Recargar, repetir la búsqueda y comprobar la misma editorial en una ficha bibliográfica y su edición consultada.
5. Verificar otro dispositivo después de completar la sincronización, sin eliminar almacenamiento ni respaldos.
6. Probar renombramiento de autor y unificación de idioma con un caso controlado antes de usar datos extensos.

Las pruebas automatizadas no representan sincronización real con Firebase. Consultar `audits/AUDITORIA_v242.md` para resultados y límites.
