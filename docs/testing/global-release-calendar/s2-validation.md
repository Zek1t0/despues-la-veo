# Validación S2 — add-global-release-calendar

Checkpoint S1 aprobado: `1c9a107946c2cade2d0a0d04f898b50821abd4c3`.

## Implementación y verificaciones

- **2.1 — PASS.** Observación compartida de la proyección S1 mediante `observeLibraryProjection`, foco, AppState, reloj editorial y revisión de la zona local. Las lecturas anteriores se descartan al cambiar el intervalo, reloj o foco. Se publica invalidación después de commits que actualizan únicamente la evidencia editorial y sus relojes. La prueba focalizada cubre coalescencia, descarte, reintento, límites de día, cambio de zona y vencimiento.
- **2.2 — PASS.** Calendario independiente con intervalo de semanas completas, puntos únicos por tipo, cantidades agrupadas opcionales, navegación, Hoy y agenda. Pruebas deterministas de fin de año y días adyacentes; navegación en Chrome TEST.
- **2.3 — PASS.** Filtros combinables de estado, fuente, tipo e idioma, etiquetas de vigencia/cobertura/precisión y estados de lectura. Prueba de agrupación por idioma; Chrome TEST confirmó cambio/restablecimiento de filtros, preferencias visuales accesibles y persistentes, ambos temas y ancho de 360 px. Portadas mediante MediaPoster cacheOnly; las capturas usan el fallback porque los fixtures no contienen arte local. Las preferencias se guardan en app_preferences sin migración ni extensión de Backup.
- **2.4 — PASS.** Próximos lanzamientos inmediatamente después de Actividad y antes de revisión e historial; se reutiliza readUpcomingReleases de S1. Chrome TEST verificó tres filas agrupadas, acceso, coexistencia con revisión manual, filtros de historial y paginación de 45 eventos. La revisión manual se inició explícitamente en el perfil TEST, con credenciales ausentes y resolución externa bloqueada.
- **2.5 — PASS.** Ficha local, retorno contextual, retorno a Actividad y entrada directa a Calendario verificados en Chrome TEST mediante Expo Router real. Tres destinos V4 y aliases previos conservados. Se comprobó la presentación integrada en Web; las comprobaciones de aceptación de otras plataformas corresponden a S3.

## Ejecuciones

- PASS `node docs/testing/global-release-calendar/s2-verification.cjs`.
- PASS `node docs/testing/global-release-calendar/s2-web.cjs` (Chrome headless, perfil desechable, Metro offline y SQLite local V10). La corrida final incluye el historial y la revisión manual. Durante el desarrollo se corrigieron el arranque crashpad del perfil aislado, la baseline del fixture al recargar y la exposición web del estado accesible de las preferencias.
- PASS `npx tsc --noEmit`.
- PASS OpenSpec estricto y whitespace (avisos LF/CRLF de Git).

## Capturas Chrome TEST

Directorio `.expo/global-release-calendar-s2-evidence/` (entrega separada del patch).

- `calendario-oscuro.png`, `calendario-claro.png`
- `actividad-oscuro.png`, `actividad-claro.png`
- `preferencias-oscuro.png`, `preferencias-claro.png`
- `calendario-compacto.png` (360 px)

Progreso S2: 11/16 tareas. Se conserva SQLite V10, Backup V13, gates y alcance de S1. S3 permanece pendiente; no se ejecutaron matrices anteriores ajenas a S2.

## Entrega

- Patch incremental desde el checkpoint S1: `D:/dev/add-global-release-calendar-s2.patch`, incluidos archivos nuevos.
- PASS `git apply --reverse --check`. El índice temporal se descartó y el SHA-256 del índice real coincide antes/después; HEAD continúa en el checkpoint S1.

## Correctivos de la revisión externa

La revisión visual externa de S2 fue favorable. Se conservan el diseño aprobado, las preferencias y el uso de MediaPoster con cacheOnly.

- **S2-R01 — PASS.** Agenda y Actividad consultan una sola proyección de arte por conjunto de IDs visibles únicos. Cada fila reutiliza la portada de su obra. Se omite la consulta si las portadas están desactivadas, la lista está vacía o Web usa el fallback. La prueba SQLite verifica la selección de fuente, los campos mínimos y la deduplicación.
- **S2-R02 — PASS.** La cobertura se resuelve por obra guardada, tipo de evento y referencia completa mediante providerReferencesEqual. La prueba separa referencias con el mismo proveedor e ID externo en espacios de recursos distintos.
- PASS s2-corrections.cjs, TypeScript, OpenSpec estricto y whitespace. Se mantiene la evidencia visual aprobada.
- Patch regenerado desde S1, con archivos nuevos y verificación inversa. Índice real y HEAD preservados.

## Aprobación externa definitiva

S2, incluidos los correctivos S2-R01 y S2-R02, recibió aprobación externa definitiva y aceptación visual. Se consolida este alcance con OpenSpec en 11/16 tareas.
