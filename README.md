# LUMEN v236 — Inventario consistente y obras contenidas
Fecha: 16-12-2026

## Cambios
- Revisar duplicados y conciliar registros físicos sin eliminaciones automáticas.
- Editar, vincular, fusionar referencias físicas compatibles o retirar con respaldo.
- Preservar vínculos manuales y registrar IDs retirados para evitar reapariciones al fusionar datos.
- Proteger fichas con referencias antes de eliminarlas.
- Completar el selector de obras contenidas y el conteo por obras, sin lectura adicional por el contenedor.
- Fecha de término opcional al crear obra contenida.

## Archivos modificados
`index.html`, `manifest.json`, `js/bootstrap.js`, `js/core/02-canonical-history-sync.js`, `js/core/03-navigation-entry-search.js`, `js/core/17-sync-v2.js`, `js/core/18-local-persistence-actions.js`, `js/features/04-home-plan.js`, `js/features/05-library-notes.js`, `js/features/06-year-stats.js`, `js/features/07-import-recovery.js`, `js/features/16-inventory.js`, `js/diagnostics.js`, `views/modals/add-entry.html`, `views/modals/import-restore-inventory.html`.

## Módulos protegidos
No se cambió la lógica de login, gráficos de Gephi, películas, series, discos, reglas de calendario ni estilos globales. Sin cambios a esquema bibliográfico ni exportador de historial.

## Verificación
Sintaxis JS en los 31 archivos y pruebas aisladas incluidas en `audits/`. Browser real, Firebase y restauración integral no probados.

## Cómo probar
1. Publicar `github/` y confirmar v236.
2. Respaldar datos desde la app.
3. Inventario → Revisar duplicados. Verificar con ejemplares físicos antes de resolver.
4. Editar Cuentos de Bolaño → Contiene otras obras → Seleccionar obras. Marcar 3 obras leídas, confirmar estado del volumen y estadísticas.
5. Reiniciar y sincronizar con otro dispositivo v236 antes de confiar en las eliminaciones.

## Limitación
Fusión automática de fichas bibliográficas con ID diferente NO implementada por riesgo de perder referencias; fusionar registros físicos compatibles sí está disponible.
