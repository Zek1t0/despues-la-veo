# Validación de la sección 2

| Tarea | Resultado |
|---|---|
| 2.1 | `s2-viability.cjs` pasó antes de implementar el repositorio. En SQLite v10 nuevo y existente, se comparó `sqlite_master` antes y después, se verificaron claves foráneas y se leyó tras reabrir. El capítulo y la decisión coexistieron con la coordenada histórica intacta. |
| 2.2 | `s2-durable.cjs` verifica UUID, marcas y fechas ante cambio de representante, números repetidos, split, merge, desaparición, ausencia de solapamiento y conflicto de revisión. Solo se usan UUID recibidos. Con evidencia incompleta, se preservan membresías previas ante cambios ambiguos. También comprueba aislamiento por obra, vínculo confirmado y rollback de la escritura de miembros. |
| 2.3–2.4 | El escritor vigente emite v13. Se comprobó importación v1–v12 con registros válidos y round-trip v13 mixto con capítulos, anime Kitsu, TMDB y Tu lista sobre bases vacía y poblada. Pasaron reimportación idempotente, referencias contradictorias, omisión de dependencias, rollback global tras la escritura y restauración desde copia previa. El archivo excluye snapshots y continuaciones. |
| R01 | El fixture reducido de Solo Leveling incluye `isUnavailable: true` en la agrupación de Aggregate con `id`, `others` y `count`. Su indisponibilidad se conserva como observación remota sin retiro local. |

Archivos principales en `src/core/editorialChapter.ts`, `src/storage/mangaDexInventory.ts`, `src/core/libraryBackupV13.ts` y el despacho, merge y exportación compartidos. Ajustes usa v13 y el informe de conflictos de importación identifica capítulos. Las pruebas están en `s1-editorial.cjs`, `s2-viability.cjs` y `s2-durable.cjs`.

- Pruebas focalizadas 10/10, prueba de viabilidad, TypeScript, OpenSpec estricto y whitespace verificados.
- Pasaron las regresiones de repositorios y portabilidad v12 de anime y los round-trips existentes de metadata v7/v8.
- La regresión Web existente pasó la importación v12 desde Ajustes y la lectura de Episodios en Chrome con un perfil descartable y cero tráfico externo. El primer intento quedó bloqueado al iniciar Crashpad dentro del sandbox. El round-trip v13 se verificó en SQLite descartable.
- El harness `controlled-sqlite-failure.cjs` original se detuvo al exigir SQLite v6. Su lógica de fallo por registro pasó usando v10 como expectativa en memoria, con el archivo histórico intacto. La prueba nueva ejercitó además el rollback global de v13.

## Corrección S2-R01

- La secuencia A+B marcada → división A/B → solo B reproduce el fallo anterior. Tras cerrar y reabrir SQLite, el conflicto sigue pendiente. Se preservan UUID, miembros, descriptor, marca y fecha. Una observación vacía o con membresía incompleta tampoco resuelve el conflicto.
- Una fusión permanece pendiente si reaparece solo una de las agrupaciones originales. Se resuelve cuando todas las unidades afectadas reaparecen en grupos separados, completos y con sus miembros durables exactos.
- El backup v13 transporta las referencias durables sin el snapshot ni sus conflictos. Tras restaurarlo, observar solo B vuelve a detectar el conflicto por la ausencia de A. La restitución completa de A+B resuelve el caso conservando la marca original.
- Pasaron la prueba de viabilidad SQLite v10, los cinco casos focalizados de S2, TypeScript, OpenSpec estricto y whitespace. El cambio de código se limita a `mangaDexInventory.ts`.

Se utilizaron bases y perfiles descartables. Los gates remotos siguen cerrados. Quedan pendientes la integración de capítulos en V4, el flujo de descarga, la validación remota y los requisitos de Android release y permisos.
