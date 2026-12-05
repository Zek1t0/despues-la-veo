# S2 · Prueba temprana de viabilidad

## Boundary y estado

- Change: `add-anime-editorial-episode-guides`.
- Rama: `feat/anime-editorial-episode-guides`.
- Boundary exacto: `8703ecbc34696191717eb6ae782192591e91293b`. HEAD, upstream y `git ls-remote` coincidieron. Árbol e índice limpios al comenzar.
- Resultado de 2.1: **viabilidad completa sin demostrar**. Progreso **4/28**. El criterio para comenzar 2.2–2.8 sigue pendiente. 2.9 queda pendiente de revisión externa.
- Artefactos de planificación revisados: proposal, design, tasks y los cuatro deltas. D1–D4 y N1–N4 conservan el alcance aprobado.

## Decisión de almacenamiento

Se comprobó una clave de caché calificada como `kitsu:anime:2` con payload discriminado dentro de la tabla de snapshots v10. El ámbito TMDB histórico usa `2`; ambos coexistieron para el mismo propietario. La alternativa es viable para la caché, pero queda como evidencia de prueba. **Todavía no hay representación durable aprobada para todo el inventario Kitsu en Backup v11.**

El normalizador S1 entrega `2.5` y `null` como valores distintos. SQLite v10 admite guardar el JSON de ambos en `granular_units.coordinate`, pero el exportador v11 valida con `parseProgressPosition`. La variante `episode` exige un entero y la unidad exige una coordenada. Con ambos casos se observó que la exportación falla y el importador omite la unidad con un diagnóstico. Usar `chapter` o `special` cambiaría su interpretación histórica. Además, `granularOrder` asigna a todos los especiales la misma clave numérica, aunque sus textos contengan números distintos. Un descriptor textual calificado por la referencia Kitsu podría servir de contenedor, pero exigiría acordar su semántica, su validación, su orden y la degradación en lectores anteriores.

## Comandos reproducibles

Desde la raíz del repositorio:

```powershell
node docs/testing/anime-editorial-episode-guides/s2-viability.cjs
node docs/testing/anime-editorial-episode-guides/s1-editorial.cjs
node docs/testing/granular-episodic-tracking/s1.cjs
node docs/testing/granular-episodic-tracking/s2.cjs
node docs/testing/granular-episodic-tracking/s3.cjs
node docs/testing/granular-episodic-tracking/s4.cjs
npx tsc --noEmit
openspec validate add-anime-editorial-episode-guides --strict
openspec validate --specs --strict
git diff --check
git apply --reverse --check .expo/anime-editorial-s2.patch
```

La prueba de viabilidad termina con éxito si reproduce las aserciones esperadas, incluida la incompatibilidad de v11. Usa SQLite real en archivos temporales, evolución y verificación de esquema del proyecto, normalizador S1, lectores de inventario y exportador, importador y merge reales. Bloquea la base predeterminada y la red.

## Matriz y resultados

| Caso | Resultado |
|---|---|
| SQLite v10 y referencias foráneas | Verificador real aprobado en origen y destino descartables. |
| Coexistencia Kitsu, TMDB y manual | Mismo propietario, ID externo `2` en ambos proveedores y numeración coincidente. Las referencias separan unidades y las lecturas TMDB/manual mantienen su ámbito. |
| Caché calificada y payload discriminado | Inserción experimental en v10. El snapshot histórico TMDB conservó contenido y acreditación. |
| Materialización y round-trip de episodios enteros | Dos unidades Kitsu con el mismo número conservaron UUID independientes y la fecha de consumo tras exportación, importación y reimportación v11. |
| Lectura offline después de importar | El lector granular recuperó las unidades y decisiones. El destino carecía de snapshots, frescura y acreditación inventadas. |
| Fracción y coordenada ausente | Bloqueo reproducido en exportación e importación v11, con el esquema v10 intacto. |
| Invalidación Kitsu por importación | Pendiente de integración. La coexistencia con un snapshot TMDB previo se verificó aparte. |
| S1 y regresiones históricas granulares/backup | Aprobadas. El harness histórico de activación conserva el fallo ya documentado en S1 y no se reclasifica como regresión S2. |
| OpenSpec | Change y 31 specs principales aprobados en modo estricto. |

Las pruebas históricas incluyen una medición con 5.000 unidades, importación histórica, conflictos y rollback. Esa cobertura corresponde al código publicado. N1–N4, el nuevo resolvedor por lotes y la invalidación Kitsu siguen pendientes. No hubo aceptación física ni escrituras en bases personales.

## Alternativas para decidir antes de reanudar

1. **Acordar una representación calificada dentro de v11.** Mantener SQLite v10 y la estructura JSON actual, con un descriptor Kitsu reversible leído solo cuando la referencia lo califica. Requiere aprobar la interpretación nueva y probar degradación de lectores anteriores, orden sin número y recuperación del descriptor. La prueba halló que reutilizar `special` sin este acuerdo cambia la interpretación.
2. **Introducir una variante editorial en un backup versionado.** Representar número opcional y fraccionario de forma explícita, con parser histórico intacto. SQLite v10 podría conservarse si el verificador y las consultas admiten la representación elegida. Requiere aprobar el cambio de contrato y su interoperabilidad.
3. **Reducir el alcance de materialización.** Mantener episodios fraccionarios o sin número en el inventario de lectura de la caché. Esos episodios quedarían fuera del marcado durable y de la exportación, por lo que requiere revisar el alcance aprobado de D2–D4.

Para preservar el alcance funcional, recomiendo evaluar primero la opción 1 con un contrato de compatibilidad explícito y pruebas de lector anterior. Si se exige que los lectores anteriores interpreten el descriptor con la misma semántica, la opción 2 hace explícita la frontera de compatibilidad.

## Archivos de esta entrega

- `docs/testing/anime-editorial-episode-guides/s2-viability.cjs` reproduce la prueba y el bloqueo.
- `docs/testing/anime-editorial-episode-guides/s2-validation.md` registra el resultado y las alternativas.
- `.expo/anime-editorial-s2.patch` exporta estos dos archivos desde el boundary S1.
