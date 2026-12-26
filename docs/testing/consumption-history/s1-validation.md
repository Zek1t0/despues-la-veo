# Validación S1 de historial y estadísticas

Base `0d7578728e292dc1573a774caa728ec1c3b0e6d6`. Las pruebas SQLite usan bases TEST aisladas con Node 24.23.0.

| Comprobación | Resultado |
|---|---|
| `node docs/testing/consumption-history/s1.cjs` | Pasó. Migración V10 → V11 con datos y rollback, ausencia y retiro explícito, cambio atómico, revisión de edición, reloj general, cascada, fechas civiles, filtros y paginación. También verifica Backup V14, bloques obligatorios, registros inválidos, remapeo de obra, conflictos e idempotencia. |
| `node docs/testing/granular-episodic-tracking/s1.cjs` | Pasó. Migración histórica, apertura y rollback, decisiones, lotes e invalidación. |
| `node docs/testing/granular-episodic-tracking/s4.cjs` | Pasó. Backup V11, dependencias, remapeo y rollback. |
| `node docs/testing/manga-editorial-chapter-guides/s2-durable.cjs` | Pasaron 6 casos. Backup V13 mixto y restauraciones históricas V1–V12. |
| `node docs/testing/universal-media-identity/section-3-persistence-verification.cjs` | Pasó. Persistencia e identidades desde esquema histórico. |
| `node docs/testing/universal-media-identity/section-4-backup-v5-verification.cjs` | Pasó. Backup V5 e importación histórica. |
| `npx tsc --noEmit` | Pasó. |
| `openspec validate add-consumption-history-and-statistics --strict` | Pasó. El delta define V14 como formato vigente y mantiene la interpretación V1–V13. |
| `git diff --cached --check` y `git apply --reverse --check` | Pasaron para el patch acumulado verificado con un índice temporal. |

La entrada de backup existente en Ajustes emite V14 y reporta los conflictos e incidencias de finalización. La pantalla de historial y el editor de fecha pertenecen a S2. Rendimiento, aceptación de interfaz y distribución pública conservan sus comprobaciones pendientes.

## Correctivo S1-R01

La prueba focalizada pasó con un fallo inyectado después de escribir una de tres decisiones. El savepoint revirtió esa escritura, el informe devolvió un fallo real y reportó las otras dos obras como modificadas. También se comprobó el rollback global ante un fallo previo al commit, la recuperación por reimportación y el rechazo de V15 con el rango V1–V14 en el mensaje.

Pasaron TypeScript, OpenSpec estricto, whitespace y la verificación en reversa del patch acumulado. Las regresiones de la tabla corresponden a la validación inicial de S1.

## Aprobación externa

S1 y S1-R01 cuentan con aprobación externa definitiva para consolidar y publicar el checkpoint de la feature.
