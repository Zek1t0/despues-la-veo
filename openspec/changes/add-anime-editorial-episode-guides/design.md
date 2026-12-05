## Context

En el boundary `d3f1c2e`, Kitsu ofrece búsqueda, detalle y refresh de título en desarrollo. La guía existente ancla ámbito, índice, temporada, imagen y parte de las consultas SQL a TMDB. Las referencias y decisiones granulares ya tienen propietario e identidad durable. Ver [propuesta](proposal.md) y los [deltas](specs).

EXPLORE verificó HTTP anónimo en ambos hosts, páginas de 20, campo vivo `airdate`, IDs y relaciones de episodios. La muestra de One Piece obtuvo 40 de 1410 filas en primera y última página. Reincarnated as a Sword 2 devolvió 12 filas sin fecha y One Piece WIT siete filas sin fecha. Estas son observaciones HTTP puntuales. La aceptación funcional Web y Android se ejecutará en S4.

## Goals / Non-Goals

Compartir la proyección y las decisiones granulares, con contratos de proveedor separados para transporte y evidencia. Usar el recorrido por obra como unidad de descarga, persistencia y revisión Kitsu. Mantener el ciclo de la guía separado del refresh de título y del feed. Relaciones entre obras, reconciliación de unidades y automatizaciones de emisión quedan fuera del diseño.

## Decisions

### D1 · Adaptador, gates y arte

Extender `src/providers/kitsu/client.ts` con una operación paginada inyectable que reutilice el host configurado `https://kitsu.io/api/edge`, cola, timeout, cancelación y errores. Usar la relación anidada del anime y validar el recurso y el padre cuando el payload lo declare. Una contradicción de pertenencia invalida el bloque. La evidencia de exploración incluye un 500 con `include=media`, por lo que el diseño usa la ruta de colección validada sin depender de ese include ni de consultas masivas por episodio. Las referencias externas se mantienen como cadenas canónicas.

Normalizar numeración absoluta y relativa como descriptores, conservar títulos disponibles y validar los campos opcionales por separado. Conservar fecha civil sin conversión UTC y la precisión explícita si existe. El resolvedor de thumbnail aplica HTTPS, la política de hosts autorizados y revelación explícita. Persistir referencias permitidas y conservar placeholders si la política de arte o la sensibilidad impiden su uso. La descarga del archivo de imagen pertenece al momento de revelación. Registrar por separado aprobación funcional de desarrollo, elegibilidad externa y validación real por plataforma. Mantener TEST con inyección y gate público cerrado, incluidas rutas directas.

### D2 · Evidencia, emisión y consumo

Guardar por revisión el total declarado del anime cuando exista, el conteo de relación informado, los IDs observados en el recorrido, el estado terminal, los diagnósticos, la fecha de consulta y fuente. Separar las unidades durables ya conocidas de las observadas en la revisión actual. Una colección válida con cero filas puede coexistir con datos históricos preservados. Distinguir sin consulta válida, cero observado, parcial y recorrido completo, además de vigente o vencido. Si el reloj precede a la consulta, tratar la evidencia como no vigente. Un recorrido completo exige llegar al terminal y verificar coherencia, y solo describe lo observado.

Proyectar por separado fechas informadas anteriores, de hoy sin hora, futuras previstas y desconocidas, con confirmación para marcar episodios futuros. La próxima fecha es la menor fecha futura explícita en el alcance conocido. Conservar señales para distinguir más adelante estar al día de terminar la obra. Kitsu no acredita automáticamente, no retira unidades y no produce porcentaje sin denominador acreditado. La fecha informada describe emisión editorial según la fuente, con independencia de plataformas y regiones. La carga y la actualización son explícitas, la evidencia vence a los siete días y el snapshot sigue disponible offline.

### D3 · Ámbito durable y experiencia

Identificar un episodio con `(kitsu, anime, animeId, episode, episodeId)` y UUID local. Resolver propietario y referencia bajo transacción. Usar un alcance por obra y aplicar la representación editorial y el orden de D4.1.

Reutilizar `granularRepo.ts`, la ruta `app/title/[id]/units.tsx`, `GranularPreview.tsx` y `GranularScreen.tsx`. Generalizar el modelo de ámbito y filtro, y conservar el alcance TMDB histórico y sus controles. Tu lista y Guía Kitsu tienen recuentos y selección independientes. Mostrar por separado el avance de descarga. Validar ámbito, IDs exactos y revisión al aplicar decisiones. Mantener el cursor manual y el estado del título independientes. La descarga y el refresh editorial preservan decisiones y fechas y evitan escribir en inventario manual o identidad multimedia.

### D4 · Compatibilidad y continuación

La prueba inicial quedó detenida en 2.1 porque Backup v11 rechazó coordenadas fraccionarias y ausentes. La revisión externa confirmó el bloqueo reproducido por `docs/testing/anime-editorial-episode-guides/s2-viability.cjs` sobre el boundary S2 `8703ecbc34696191717eb6ae782192591e91293b`. Conservar esa prueba y su informe. La decisión aprobada mantiene SQLite v10 como objetivo e introduce Backup v12. Una prueba nueva y descartable debe demostrar D4.1–D4.3 antes de iniciar 2.2–2.8.

Presupuesto inicial de **cinco GET totales por acción**, incluyendo validaciones, consulta de título si se necesita y reintentos. Hasta 20 filas por página, solicitudes secuenciales con mínimo de un segundo entre intentos y timeout del cliente de 15 segundos. Usar una operación en vuelo por ámbito y aislar la cancelación del observador que se une. El 429 aplica la admisión y espera que permita el cliente, con presupuesto remanente. Un fallo termina la operación y permite reintento explícito.

El bloque candidato se prepara fuera de la transacción. Validar que cada enlace usa el origen y la ruta de colección esperados, offset canónico que avanza y tamaño permitido. Persistir la continuación junto a revisión, conteo de relación, posición y huellas de IDs ordenados y campos estructurales de la primera y última página del prefijo aceptado. Antes de continuar, volver a leer esas páginas dentro del presupuesto, deduplicando ambas si son la misma. Comparar pertenencia, conteo, huellas y avance, y validar los nuevos IDs contra todo el prefijo. Ante divergencia, cancelar el candidato, invalidar la continuación y ofrecer reiniciar conservando las filas locales. La validación de bordes detecta desplazamientos observables. La API no ofrece aquí una garantía de snapshot consistente entre llamadas, así que cambios intermedios invisibles mantienen la evidencia conservadora.

Un bloque íntegro que consume el presupuesto con páginas pendientes se puede confirmar con evidencia parcial. Antes del commit, revalidar referencia del título, ámbito, revisión, cancelación y propiedad del trabajo. Persistir unidades, snapshot y continuación de forma atómica. Cancelación, timeout, 429 final, ciclo, contradicción o fallo intermedio descartan todo el candidato de esa acción. Si un bloque ya se confirmó, operaciones posteriores preservan ese último estado consistente. Repetir una operación equivalente conserva UUIDs y decisiones.

#### D4.1 · Descriptor editorial y orden

Definir un descriptor de episodio discriminado por `kind: "episode"` con `number`, `relativeNumber` y `seasonNumber`, cada campo explícitamente numérico o `null`. Los dos primeros aceptan números JSON finitos y no negativos hasta `Number.MAX_SAFE_INTEGER`, con la precisión disponible en S1. Temporada acepta enteros no negativos seguros. Normalizar cero y rechazar textos, campos extra y valores fuera de rango. El UUID, el propietario, la referencia calificada y el título mínimo disponible pertenecen al registro de unidad. Cada episodio Kitsu tiene una referencia Kitsu validada y carece de grupo sintético. El cursor personal y los descriptores históricos conservan sus validadores.

Ordenar Kitsu por número absoluto ascendente, con unidades sin número al final y UUID ascendente como desempate en ambos grupos. La numeración relativa y la temporada son descriptores que no cambian el orden ni el ámbito. N1 interpreta una consulta numérica válida y busca igualdad con el número absoluto o relativo, y busca por el título disponible. N2 y N3 comparten el orden con búsqueda y ventana y pueden anclar cualquier UUID visible. N4 admite un extremo Kitsu con número absoluto y recorre solo unidades numeradas hasta ese límite según el mismo orden, incluso con números repetidos e IDs distintos. Las unidades sin número quedan fuera del intervalo y del conjunto de extremos, conservan navegación y búsqueda por título y pueden marcarse o desmarcarse explícitamente con los mismos contratos de fechas y revisión.

#### D4.2 · Contrato de Backup v12

El escritor vigente emitirá `version: 12`, mantendrá los campos portables previos del envoltorio y conservará `granular.enabled`, `groups` y `decisions`. En `granular.units`, la rama histórica conserva `coordinate` y su validación. La rama editorial Kitsu usa `editorial` con el descriptor de D4.1 en lugar de `coordinate`. Ambas conservan `itemId`, `id`, `references`, `groupId`, `label` y `retired`; Kitsu exige `groupId: null`. El validador v12 exige una única rama y un bloque granular incluso vacío. Prohíbe referencias Kitsu de episodio bajo la rama histórica v12 y rechaza el descriptor editorial fuera de su padre Kitsu. El UUID y la referencia se resuelven junto con el propietario, sin convertir números editoriales en identidad.

Seleccionar lectores por versión explícita. v1–v11 conservan su interpretación histórica y v12 usa su propio lector, con validadores compartidos para campos comunes cuando corresponda. Aplicar las reglas vigentes de resolución de título, grupo, unidad y decisión, aislamiento de registros dependientes, rollback global e idempotencia. Reportar y omitir unidades contradictorias y sus dependencias; rechazar un envoltorio inválido antes de escribir. Una decisión existente se conserva o entra en revisión según el merge histórico; una decisión equivalente conserva su reloj. Revalidar o invalidar evidencia local afectada y conservar ámbitos ajenos. Quedan excluidos snapshots, continuaciones, evidencia de frescura y preferencias locales de navegación. No se ofrecerá exportación v11 degradada.

En el checkpoint publicado `8703ecbc34696191717eb6ae782192591e91293b`, invocar `parseLibraryBackup(JSON.stringify({version:12,items:[],granular:{enabled:[],groups:[],units:[],decisions:[]}}))` devolvió `ok: false`, campo `version` y «Versión de backup no soportada: 12.». La prueba usó Node con el cargador TS de `docs/testing/enriched-media-metadata/sqlite-fixtures.cjs`, sin abrir una base. En `app/(tabs)/ajustes.tsx`, el flujo público retorna después del error de validación, antes de confirmar o llamar al merge. Esta evidencia cubre el lector publicado y su flujo de importación, no una ejecución física. Una versión anterior no puede restaurar v12.

#### D4.3 · Proyección y prueba SQLite v10

Probar conservar el descriptor discriminado en el JSON de `granular_units.coordinate`, bajo referencia Kitsu validada, con columnas de orden físicas compatibles y valores neutros para la rama editorial. La consulta Kitsu extrae el número únicamente de esa rama y ordena con semántica numérica SQLite y UUID. Los lectores históricos siguen usando sus coordenadas y columnas de orden. Usar la clave textual de caché calificada y payload discriminado, conservando las claves y snapshots existentes de TMDB. Compartir el predicado de ámbito entre conteo, rango y ventana. Verificar límites de filas materializadas y plan de consultas a 5.000 unidades, incluso si SQLite debe ordenar el ámbito internamente.

En 2.1, demostrar el esquema exacto con el verificador v10 y una ruta descartable de materialización, lectura offline, exportación e importación v12. Probar 2, 2.5, 3, repetidos, ausencia, numeración alternativa, decisiones con fecha, import v11, reimportación, conflictos, evidencia afectada y snapshots TMDB. Si el almacenamiento o las consultas no cumplen, detener el trabajo afectado y presentar alternativas antes de tocar el esquema.

### N1–N2 · Consultas y páginas locales

Ampliar la lectura de `granularRepo.ts` y la proyección de pantalla para que conteo, página y búsqueda compartan los predicados de título, referencia calificada, temporada o grupo y filtros activos. Interpretar numeración con los formatos válidos del ámbito, incluidos números alternativos, y buscar sobre títulos disponibles. Ejecutar conteo y lectura acotada con la misma revisión y orden canónico estable, con UUID como desempate. Para salto directo, usar una sola ventana SQL con límite y desplazamiento calculado o una consulta equivalente de rango. Mantener la virtualización y descartar resultados obsoletos al cambiar consulta, ámbito o revisión.

Agregar Anterior, Siguiente y edición accesible del número de página en la pantalla actual. El total proviene de las coincidencias locales y la entrada inválida conserva la posición, con retroalimentación. Identificar por separado navegación local, ausencia de coincidencias y cobertura editorial incompleta. Las operaciones locales no disparan descargas ni continúan la API.

### N3 · Preferencia de navegación

Reutilizar el mecanismo vigente de preferencias locales no exportadas cuando admita claves por título y ámbito. Guardar UUID de la primera unidad visible y última página válida. Al entrar de nuevo o reiniciar, resolver el rango actual del UUID dentro de la vista aplicable. Si desapareció o quedó excluido por filtros, usar la página guardada limitada al rango actual. Con cero coincidencias, mostrar la vista vacía. Un orden nuevo recalcula el rango desde el UUID. Aislar esta preferencia del cursor personal y de las decisiones, sin cambios de esquema ni exportación de la preferencia en v12.

### N4 · Marcar hasta aquí

Al seleccionar exactamente una unidad elegible, resolver en almacenamiento un intervalo inclusivo desde el inicio del mismo ámbito según el orden canónico. Preparar un resolvedor que acepte límites de orden para reutilización futura. En esta entrega solo se expone el intervalo hasta la unidad seleccionada. Fuente y temporada o grupo aplicables delimitan el conjunto. Los filtros de presentación y la búsqueda controlan la vista, y la confirmación debe informar alcance, total que cambiará y cuántas unidades afectadas quedan ocultas por esos filtros o fuera de la página. Si hay cobertura parcial, indicar que el intervalo solo abarca unidades locales conocidas. Excluir retiradas y explicar exclusiones. Las unidades ya marcadas conservan sus fechas y quedan fuera de la mutación.

Congelar IDs elegibles, ámbito y revisión antes de confirmar. Mantener el tratamiento vigente de fechas y la confirmación explícita de episodios futuros. Revalidar alcance, elegibilidad, fechas y revisión antes de escribir. Usar particiones explícitas de hasta 500 IDs, confirmación y atomicidad por partición, con resultado visible si una posterior falla. Una revisión externa invalida el resto pendiente. El flujo distingue sus revisiones tras cada confirmación de cambios concurrentes ajenos. El marcado nunca alcanza unidades posteriores al límite ni crea registros.

## Risks / Trade-offs

- **Acoplamiento a TMDB** → separar adaptación, clave, proyección y evidencia. Se descarta adaptar Kitsu a una temporada ficticia porque confundiría agrupación, fechas y especiales.
- **Reutilización de caché frente a aislamiento físico** → probar el almacenamiento existente antes de elegir una caché separada. Una tabla nueva exigiría migración y una caché solo en memoria perdería la lectura persistida offline.
- **Datos ausentes o cambiantes** → mostrar incertidumbre, conservar el último bloque consistente y exigir reinicio al observar contradicciones. El presupuesto aumenta la cantidad de acciones en títulos largos y protege el uso del servicio.
- **Arte, permisos y cobertura** → aplicar gates independientes y usar placeholders. Se descartan otro proveedor y un catálogo nuevo en esta entrega por el coste de asociación, licencia y validación. Se descarta un barrido automático porque multiplicaría peticiones sin resolver la incertidumbre editorial.
- **Restauración y duplicados** → verificar referencias y revisiones contra SQLite descartable, incluidas colisiones y snapshots históricos. Se descarta reutilizar `chapter` o `special` como contenedores porque esos modos ya tienen semántica histórica. Se descarta una guía sin marcado durable para episodios sin número o fraccionarios porque perdería seguimiento aprobado. Una migración SQLite queda condicionada al resultado de D4.3 y a aprobación posterior.

## Migration Plan

El objetivo mantiene SQLite v10 sin migración y cambia el escritor a v12 con lectores v1–v11 históricos. Probar coexistencia y round-trip antes de activar escrituras. La reversión operativa cierra la obtención remota en una versión compatible con los registros nuevos y conserva los datos durables. Volver a un binario anterior tras materializar episodios nuevos requiere una estrategia de recuperación previamente probada. La prueba actual acredita el rechazo de backups v12 por el lector anterior y no acredita lectura de la misma base local por ese binario.
