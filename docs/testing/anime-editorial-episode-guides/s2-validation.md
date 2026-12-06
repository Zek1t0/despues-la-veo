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

## Revisión de la viabilidad v12 en el checkpoint v3

El nuevo boundary S2 es `84d7e8ac3726dc93162b92fe31a583357b3c45a5`. HEAD, upstream y el ref remoto coincidieron. Árbol e índice limpios al iniciar. El boundary histórico de la prueba v11 permanece en `8703ecbc34696191717eb6ae782192591e91293b`. Las secciones anteriores describen esa prueba y su parche histórico. Su aserción de rechazo de fracciones y coordenadas nulas corresponde a ese boundary y no es un criterio para la ruta futura.

### Resultado de 2.1

**Bloqueada por incompatibilidad de la importación histórica con la representación v12 aprobada.** La prueba independiente `node docs/testing/anime-editorial-episode-guides/s2-viability-v12.cjs` usa escritor, lector y merge v11 reales sobre SQLite v10 descartable. El verificador de esquema pasó. Las siete unidades, sus UUID, decisiones y fechas sobrevivieron al merge y a una reimportación idempotente, sin crear snapshots. La prueba termina con éxito cuando reproduce el bloqueo, lo cual no aprueba 2.1.

| Unidad histórica aceptada por el lector y merge v11 | Resultado frente a D4.2 |
|---|---|
| Episodio entero, referencia Kitsu única, sin grupo | Conversión inequívoca. Conserva número y deja relativo y temporada como desconocidos. |
| Temporada y episodio, referencia Kitsu única, sin grupo | Conversión inequívoca. Conserva el número y la temporada explícita y deja relativo desconocido. |
| Episodio Kitsu con grupo manual existente | La rama editorial exige grupo nulo. Quitar el grupo pierde una relación. |
| Unidad con referencias episódicas Kitsu y TMDB válidas del mismo propietario | La rama editorial exige una identidad Kitsu y la histórica excluye la referencia episódica Kitsu. Dividir la unidad cambia identidad y decisiones. |
| Capítulo decimal con referencia episódica Kitsu | Convertir el decimal a número de episodio reinterpreta la coordenada. |
| Especial textual con referencia episódica Kitsu | Convertir a número ausente pierde la coordenada textual histórica. |
| Unidad con dos referencias episódicas Kitsu válidas | Escoger o dividir identidades cambia el registro histórico. |

Por inspección adicional, v11 valida las referencias no TMDB como campos de texto y el merge valida el padre contra la referencia poseída por el título. El diseño no puede asumir que v11 aplicaba de forma retroactiva el namespace episódico, un ID decimal canónico, ni cardinalidad unitaria. El caso de dos referencias no se resuelve con el desempate por UUID, porque ambas pertenecen al mismo UUID.

### Decisión pendiente para continuar

La conversión inequívoca queda precisada en el diseño, tareas y delta. Para los demás casos, la opción recomendada es aprobar una **rama de conservación histórica en v12** que mantenga íntegros coordenada, grupo, referencias y decisiones, con diagnóstico explícito y sin activarlos como unidades de la nueva guía hasta definir su interpretación. Exige una excepción acotada al contrato v12. Otra opción es aprobar una omisión explícita con diagnóstico durante la importación, que cambia el compromiso de conservación y no se aplica en esta entrega. Convertir automáticamente, dividir UUIDs o eliminar relaciones perdería información.

No se introdujeron escritor, lector ni materialización de producción. La prueba completa de round-trip v12, invalidación selectiva, consultas nuevas a 5.000 unidades y N1–N4 queda pendiente de la decisión. Recuperación prevista: conservar el respaldo original, restaurar con una versión que admita su contrato y deshabilitar la obtención remota en una versión compatible si se necesita revertir. La apertura de una base con descriptores nuevos por un binario anterior sigue sin acreditarse.

### Inventario de esta revisión

- `s2-viability-v12.cjs` reproduce la incompatibilidad histórica que bloquea el diseño v12.
- `s2-validation.md` agrega este resultado a la evidencia original.
- `design.md`, `tasks.md` y el delta de `library-backup-integrity` precisan la conversión inequívoca. El delta conserva los escenarios históricos de ausencia, bloque obligatorio y round-trip, con v12 como exportación vigente y v11 como importación histórica.
- `.expo/anime-editorial-s2.patch` contiene los cinco archivos anteriores desde el nuevo boundary; la prueba histórica `s2-viability.cjs` permanece intacta.

**Estado: 4/28.** S1 completa. 2.1 sigue abierta y 2.2–2.9 pendientes.

## Resolución aprobada y resultados de 2.1–2.8

El boundary del parche acumulado es `84d7e8ac3726dc93162b92fe31a583357b3c45a5`. Las dos secciones de bloqueo anteriores y sus pruebas permanecen como evidencia histórica. La rama histórica v12 aprobada permite conservar cualquier unidad restaurable por v11 que quede fuera de la conversión inequívoca. El validador v11 permanece semánticamente intacto.

La rama editorial guarda un JSON discriminado en `granular_units.coordinate`, con orden de consulta por número absoluto, ausencia al final y UUID. Se mantuvieron todas las columnas, índices y verificadores de SQLite v10. La rama histórica conserva la coordenada original. La clasificación editorial de una unidad v11 exige una única referencia Kitsu canónica, pertenencia al propietario, ausencia de grupo y coordenada de episodio o temporada/episodio. Se conserva temporada explícita y se deja el relativo desconocido. La exportación aplica la clasificación a registros preexistentes. El merge puede convertir una coincidencia local inequívoca bajo transacción preservando el UUID y sus atributos locales. Conservaciones explícitas de unidades Kitsu históricas quedan identificadas localmente mediante una clave de preferencias para evitar reclasificaciones posteriores. La clave no se exporta y el lector la reconstruye al restaurar la rama histórica.

La descarga nueva materializa solo descriptores editoriales. Una referencia ocupada por una unidad histórica se diagnostica y deja intacta, y las demás unidades del bloque pueden incorporarse. Las acciones parciales persisten evidencia, IDs y continuación. Los conflictos de continuación la invalidan sin borrar lo conocido. La cobertura sigue sin acreditación automática. Navegación, consulta local y preparado de intervalos viven en repositorio. La única adaptación de interfaz es la del flujo de Backup vigente y su revisión de conflictos. Los controles de la guía corresponden a S3.

| Tarea | Evidencia revisada |
|---|---|
| 2.1 | SQLite descartable, validadores v11 y v12, merge, ambas ramas, UUID, fechas, referencias no canónicas y múltiples, registros locales, conflictos e invalidación selectiva. Verificador v10 aprobado. |
| 2.2–2.4 | Transporte inyectado en el host de desarrollo, bloques de cinco GET, continuación, contradicción, cancelación, rollback, registros ausentes preservados, reloj anterior, vencimiento y total previo frente a nulo. |
| 2.5 | Selección pública de lectores v1–v12, importación vacía v1–v11, restauraciones históricas pobladas, round-trip v12, reimportación e identidad. La evidencia de caché y navegación quedan locales. |
| 2.6–2.7 | Conteo y salto a página 250 sobre 5.000 unidades, búsqueda por número absoluto/fraccionario o relativo, ámbito separado y ancla sin número tras reabrir SQLite. |
| 2.8 | Candidatos de 1.020 y 5.000 unidades, particiones de 500, rollback del segundo lote, fechas intactas, confirmación de futuro e invalidación ante revisión ajena. |

La consulta de prueba a 5.000 episodios usa el índice de referencia para el ámbito y el de propietario/UUID para las unidades. SQLite realiza el orden editorial derivado en un B-tree temporal y devuelve 20 filas por ventana. El límite corresponde a filas entregadas al consumidor, no a filas que SQLite examina u ordena internamente.

Comandos adicionales desde la raíz:

```powershell
node docs/testing/anime-editorial-episode-guides/s2-viability-v12-preservation.cjs
node docs/testing/anime-editorial-episode-guides/s2-repositories.cjs
node docs/testing/universal-media-identity/section-4-backup-v5-verification.cjs
node docs/testing/enriched-media-metadata/section-2-backups.cjs
node docs/testing/enriched-media-metadata/section-3-backups.cjs
git apply --reverse --check .expo/anime-editorial-s2.patch
```

Las dos pruebas de bloqueo se ejecutaron contra copias temporales de sus respectivos boundaries mediante `git archive` y `NODE_PATH` hacia las dependencias locales. La regresión granular S4 conserva el rechazo de una versión no admitida usando el siguiente número no soportado, v13. Las pruebas antiguas de bloqueo no cambiaron.

La regresión `controlled-sqlite-failure.cjs` sigue fallando al exigir SQLite v6 y obtener v10. Se reprodujo el mismo fallo en una copia descartable del boundary v3. El harness no se modificó y el fallo es previo a esta implementación. El rollback se verificó con las regresiones granulares y con fallos inducidos tanto en la escritura del snapshot Kitsu como en la segunda partición.

Archivos añadidos de producción: `editorialEpisode.ts`, `libraryBackupV12.ts`, `kitsuInventory.ts` y `granularLocalNavigation.ts`. Se actualizaron el dispatch de backups, validador granular compartido, estado y decisiones, exportación, merge y presentación del conflicto de backup. La prueba de preservación y la suite de repositorios son independientes de los dos harnesses de bloqueo.

La recuperación debe hacerse con un binario capaz de leer v12 y los descriptores locales. Conservar el respaldo previo si es necesario volver al binario anterior y conservar por separado el v12 para recuperar los cambios posteriores. La retirada operativa de la obtención editorial mantiene los datos existentes. No se demostró que un binario v11 pueda abrir con seguridad la base después de materializar descriptores nuevos.

**Estado de esta revisión: 12/28.** 2.1–2.8 completas. 2.9 pendiente de revisión externa. S3 pendiente.

## Revisión externa S2 · R01

La revisión fue favorable para arquitectura, SQLite v10, Backup v12, materialización, navegación e intervalos. R01 corrigió la proyección de vigencia de episodios Kitsu. Se conserva el inventario durable y se identifica qué IDs pertenecen al último recorrido iniciado. Las fechas observadas cuentan para la próxima emisión únicamente dentro de su propia ventana de siete días y si la evidencia del snapshot sigue vigente. Una continuación añade el bloque nuevo y deja intactas las horas de observación de los bloques anteriores. La comprobación de bordes sigue siendo una verificación de continuidad, con independencia de la vigencia de esas fechas.

Las fechas conocidas que quedaron fuera del recorrido, perdieron vigencia o desaparecieron de una respuesta posterior se exponen como conservadas. Un snapshot anterior sin hora por episodio se interpreta de forma conservadora hasta que haya una observación nueva. La lectura separa unidades durables, observadas y conservadas, y cuenta por separado las fechas de ambas clases. La última fecha válida sigue disponible para presentación futura y para exigir confirmación de marcado cuando todavía es futura, aun si fue retirada de la respuesta reciente. Las actualizaciones preservan las decisiones y conservan metadata descriptiva conocida cuando el bloque nuevo omite esos campos.

| Evidencia R01 | Resultado |
|---|---|
| Fecha futura inicial, actualización vacía y actualización parcial que deja fuera el episodio | La fecha pasa a conservada y queda fuera de la próxima emisión. |
| Continuación que vuelve a observar el episodio y cambio de fecha | Se usa la fecha de la nueva observación. |
| Fecha eliminada de la respuesta, lectura vencida y reapertura offline | Se conserva la última fecha con estado histórico. Sigue aplicando la confirmación prudente de marcado futuro. |
| Continuación tardía después de siete días | Los episodios de bloques previos conservan su propia hora de observación. |
| Decisiones | Estado, UUID, fecha de consumo y revisión de cada decisión se mantienen en todas las descargas. |
| Repositorios TMDB | Ventanas por temporada, filtro de pendientes y marcados, aislamiento del extremo y fecha del intervalo. |
| Repositorios Kitsu con 5.000 unidades | Conteo, ventanas de 20 y restauración de ancla en página 250 a través del repositorio definitivo, además del plan SQL aislado previo. |
| Backup público v12 | Una unidad Kitsu de rama histórica explícita se restaura y vuelve a exportar con su coordenada y decisión intactas. |

Reproducción: `node docs/testing/anime-editorial-episode-guides/s2-repositories.cjs` y `node docs/testing/anime-editorial-episode-guides/s2-viability-v12-preservation.cjs`. Se mantienen las dos pruebas históricas de bloqueo y el diagnóstico preexistente del harness que exige SQLite v6. Progreso validado **12/28**, con **2.9 pendiente de revisión externa**. El parche acumulativo parte de `84d7e8ac3726dc93162b92fe31a583357b3c45a5`.

## Cierre de S2 · 2.9

El usuario confirmó la aprobación externa definitiva del parche acumulado y del correctivo R01. La revisión abarcó los 23 archivos del parche, los siete hashes de archivos nuevos y los cinco archivos afectados por R01.

En una ejecución instrumentada en memoria de `s2-repositories.cjs` sobre SQLite descartable, se sembraron una unidad manual agrupada con marca y fecha, un cursor personal y una guía TMDB para el mismo título. Se compararon las filas antes y después de cada descarga, actualización y continuación Kitsu, incluidos los fallos inducidos. Se conservaron la identidad del título y sus referencias, el estado personal, la unidad manual, el grupo, la marca y su fecha y revisión, el cursor y el índice y snapshot TMDB. Las aserciones de R01 verificaron también las decisiones granulares completas durante la secuencia de actualizaciones.

`s2-viability-v12-preservation.cjs` confirmó la invalidación selectiva y la conservación del ámbito TMDB, además de la restauración y reexportación públicas de la rama histórica explícita de Backup v12. Se conservan las pruebas y los resultados de ambos bloqueos históricos y el diagnóstico preexistente del harness que exige SQLite v6.

**Estado de cierre: 13/28.** 2.9 está completada. S3 queda pendiente.
