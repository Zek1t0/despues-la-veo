# Validación S1 — add-global-release-calendar

- 1.1: PASS pruebas focalizadas de dominio y TypeScript (ejecución previa).
- 1.2: PASS `node docs/testing/global-release-calendar/task-1.2-verification.cjs` y `npx tsc --noEmit`. SQLite en memoria: referencias, estados, intervalo, fuentes, documentos inválidos, obras sin documento y eliminación.
- 1.3: PASS task-1.3-verification.cjs, task-1.2-verification.cjs (fixture actualizado) y npx tsc --noEmit. Identidad TMDB, correcciones dentro/fuera de intervalo, idiomas, vigencia de índice/snapshot, contradicciones, especiales y retiradas.
- 1.4: PASS task-1.4-verification.cjs, pruebas 1.2–1.3 y npx tsc --noEmit. Kitsu vigente/retenida, caducidad individual y del snapshot, corrección de fecha, restauración sin evidencia y coexistencia TMDB/Kitsu.
- 1.5: PASS task-1.5-verification.cjs, prueba 1.2 actualizada y npx tsc --noEmit. Publicaciones individuales, capítulos con idéntica numeración, día local, idiomas conocidos/desconocidos, indisponibilidad y exclusión de asociaciones ambiguas.
- 1.6: PASS las seis pruebas focalizadas de S1 y npx tsc --noEmit. Proyección compartida, límite de tres filas, horizonte civil de 30 días, cobertura parcial/desconocida, transición de vigencia, snapshot corrupto aislado, fallo de lectura propagado y reintento. Las pruebas usan SQLite en memoria sin consultas remotas.

## Cierre S1

- OpenSpec estricto: PASS (6/16 tareas, S2 y S3 pendientes).
- Whitespace: PASS git diff --check y revisión de espacios finales en archivos nuevos. Git emitió únicamente avisos de conversión LF/CRLF.
- La validación de S1 cubre el dominio y las lecturas locales con fixtures deterministas. La medición de rendimiento y las revisiones de integración visual quedan para sus etapas correspondientes.

## Revisión externa de S1

- **S1-R01 — PASS.** Extracción de `guideScopeEvidence` y reutilización desde el inventario granular TMDB y el calendario. La decisión utiliza el estado persistido, los relojes de snapshot/índice, el ID y contador del alcance y los conflictos de temporada detectados por `navigableSeasons`. Los textos de issues conservan su función diagnóstica; el calendario valida su estructura y no clasifica mensajes mediante expresiones regulares. Regresiones en 1.3 para contador incompatible, conflicto duradero con diagnóstico inocuo, expiración del índice y texto diagnóstico sin conflicto estructural.
- **S1-R02 — PASS.** Extracciones protegidas mediante JSON válido y tipo de entrada, con aislamiento de miembros escalares, arrays y objetos malformados. Regresiones en 1.3, 1.4, 1.5 y 1.6 con miembros TMDB, episodios Kitsu, publicaciones y enlaces MangaDex mezclados con evidencia válida; se conserva la proyección de las entradas válidas.
- **S1-R03 — PASS funcional.** TMDB materializa primero las claves candidatas del intervalo y acota la segunda expansión a sus series y episodios, recuperando también observaciones fuera del intervalo para resolver correcciones y deduplicar. La cobertura agrega en SQL una fila por referencia con presencia de evidencia y próximas transiciones; no hidrata snapshots ni feeds completos en TypeScript. Los filtros de tipo también evitan lecturas de cobertura no solicitadas. La prueba 1.6 verifica que un reloj de observación fuera del intervalo puede seguir siendo la próxima transición; 1.3 verifica la corrección de fecha fuera del intervalo. Las mediciones exhaustivas permanecen en S3.

Validaciones posteriores a las correcciones:

- PASS las seis pruebas focalizadas S1 (task-1.1-verification.cjs a task-1.6-verification.cjs).
- PASS `npx tsc --noEmit`.
- PASS `openspec validate add-global-release-calendar --strict`.
- PASS `git diff --check` (avisos LF/CRLF únicamente).
- Progreso 6/16. SQLite V10, Backup V13 y los contratos de S1 se conservan. S2/S3 pendientes.

## Aprobación externa definitiva

La revisión externa definitiva de S1 y de los correctivos S1-R01, S1-R02 y S1-R03 fue favorable. Se registra S1 como aprobada para su consolidación en el checkpoint de la rama `feat/global-release-calendar`. OpenSpec conserva 6/16 tareas completadas. S2 y S3 permanecen pendientes.
