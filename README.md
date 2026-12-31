# LUMEN v241 — Corrección de persistencia de fusiones y sincronización

Base: LUMEN v240. Entrega: 30-12-2026.

## Corrección principal

En v240 la fusión de «Editorial Anagrama» → «Anagrama» podía mostrar éxito tras guardar en IndexedDB, pero no escribía explícitamente el cambio a Firebase. Una lectura remota posterior podía recuperar los registros antiguos.

La v241 incorpora una barrera persistente de sincronización y fuerza el envío cloud de fusiones, renombrados y restauraciones tras verificar la persistencia local. Una lectura de nube anterior se pospone hasta que se confirme la sincronización. Los guardados cloud se serializan y la barrera permanece tras recargar si hay un envío pendiente.

La interfaz distingue:
- **Actualizadas y sincronizadas en nube**: escritura cloud confirmada.
- **Guardadas localmente; sincronización pendiente**: dato conservado en IndexedDB; se reintentará el envío.

No se incorpora ningún cambio destructivo ni se exige limpiar la base de datos.

## Archivos modificados

- `js/bootstrap.js`
- `js/core/18-local-persistence-actions.js`
- `js/features/13-movies-normalization.js`
- `index.html`
- `manifest.json`

## Módulos no modificados

Auth, itinerarios, planes lectores, lectura, estadísticas, portadas, mapas, estilos, esquema Firestore y catálogo bibliográfico fuera de normalización.

## Auditoría

- Funciones: 1.053 → 1.058 (+5)
- Variables: 4.127 → 4.141 (+14)
- Archivos JS: 31 → 31
- Funciones eliminadas: 0
- Pruebas automatizadas: 6 suites aprobadas.

El detalle se encuentra en `audits/AUDITORIA_v241.md`.

## Prueba manual recomendada

1. Publicar todos los archivos de la aplicación manteniendo `index.html` en la raíz; omitir `audits/` en GitHub si se desea.
2. Abrir LUMEN v241 en el dispositivo que tiene los cambios; verificar que muestre la versión correcta.
3. En Mapas → Normalizar → Normalizar nombres → Editoriales, buscar «Anagra» y fusionar «Editorial Anagrama» en «Anagrama» solo una vez.
4. Confirmar que el mensaje diga **sincronizadas en nube**, o **sincronización pendiente** si no hay conexión. No confundir ambas situaciones.
5. Volver a buscar «Anagra» sin recargar y después de recargar la app. Se espera un único nombre «Anagrama» con 40 referencias si antes había 17 y 23.
6. Abrir LUMEN actualizado en el otro dispositivo y verificar el mismo resultado después de sincronizar.
7. No borrar almacenamiento del navegador. No regresar a versiones anteriores ni editar simultáneamente desde otro dispositivo antes de la comprobación.

**Límite:** no hubo conexión a Firebase real durante las pruebas automatizadas; la sincronización real y la interacción móvil requieren validación manual.
