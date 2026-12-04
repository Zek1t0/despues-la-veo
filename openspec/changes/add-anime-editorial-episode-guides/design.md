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

Identificar un episodio con `(kitsu, anime, animeId, episode, episodeId)` y UUID local. Resolver propietario y referencia bajo transacción. Usar un alcance por obra, con numeración y temporada declaradas como datos descriptivos. Una unidad sin número representable exige una proyección y orden deterministas compatibles con v10/v11, verificadas antes de materializar. El orden de proveedor y el UUID permiten desempates sin convertir la posición de descarga en un número editorial.

Reutilizar `granularRepo.ts`, la ruta `app/title/[id]/units.tsx`, `GranularPreview.tsx` y `GranularScreen.tsx`. Generalizar el modelo de ámbito y filtro, y conservar el alcance TMDB histórico y sus controles. Tu lista y Guía Kitsu tienen recuentos y selección independientes. Mostrar por separado el avance de descarga. Validar ámbito, IDs exactos y revisión al aplicar decisiones. Mantener el cursor manual y el estado del título independientes. La descarga y el refresh editorial preservan decisiones y fechas y evitan escribir en inventario manual o identidad multimedia.

### D4 · Compatibilidad y continuación

Comenzar S2 con una prueba en almacenamiento descartable. Evaluar una clave calificada Kitsu en el identificador textual de ámbito existente y un payload discriminado, conservando las claves numéricas y el lector histórico de TMDB. Encapsular el detalle físico de claves en el repositorio. Mantener el esquema v10 exacto. Usar referencias y descriptores durables compatibles con Backup v11. La lectura restaurada parte de referencias durables y decisiones, y cualquier evidencia local afectada se revalida o invalida bajo el mismo merge. Los snapshots y cursores de descarga son locales. El import no fabrica evidencia ni reconstruye un recorrido descargado.

Presupuesto inicial de **cinco GET totales por acción**, incluyendo validaciones, consulta de título si se necesita y reintentos. Hasta 20 filas por página, solicitudes secuenciales con mínimo de un segundo entre intentos y timeout del cliente de 15 segundos. Usar una operación en vuelo por ámbito y aislar la cancelación del observador que se une. El 429 aplica la admisión y espera que permita el cliente, con presupuesto remanente. Un fallo termina la operación y permite reintento explícito.

El bloque candidato se prepara fuera de la transacción. Validar que cada enlace usa el origen y la ruta de colección esperados, offset canónico que avanza y tamaño permitido. Persistir la continuación junto a revisión, conteo de relación, posición y huellas de IDs ordenados y campos estructurales de la primera y última página del prefijo aceptado. Antes de continuar, volver a leer esas páginas dentro del presupuesto, deduplicando ambas si son la misma. Comparar pertenencia, conteo, huellas y avance, y validar los nuevos IDs contra todo el prefijo. Ante divergencia, cancelar el candidato, invalidar la continuación y ofrecer reiniciar conservando las filas locales. La validación de bordes detecta desplazamientos observables. La API no ofrece aquí una garantía de snapshot consistente entre llamadas, así que cambios intermedios invisibles mantienen la evidencia conservadora.

Un bloque íntegro que consume el presupuesto con páginas pendientes se puede confirmar con evidencia parcial. Antes del commit, revalidar referencia del título, ámbito, revisión, cancelación y propiedad del trabajo. Persistir unidades, snapshot y continuación de forma atómica. Cancelación, timeout, 429 final, ciclo, contradicción o fallo intermedio descartan todo el candidato de esa acción. Si un bloque ya se confirmó, operaciones posteriores preservan ese último estado consistente. Repetir una operación equivalente conserva UUIDs y decisiones.

### N1–N2 · Consultas y páginas locales

Ampliar la lectura de `granularRepo.ts` y la proyección de pantalla para que conteo, página y búsqueda compartan los predicados de título, referencia calificada, temporada o grupo y filtros activos. Interpretar numeración con los formatos válidos del ámbito, incluidos números alternativos, y buscar sobre títulos disponibles. Ejecutar conteo y lectura acotada con la misma revisión y orden canónico estable, con UUID como desempate. Para salto directo, usar una sola ventana SQL con límite y desplazamiento calculado o una consulta equivalente de rango. Mantener la virtualización y descartar resultados obsoletos al cambiar consulta, ámbito o revisión.

Agregar Anterior, Siguiente y edición accesible del número de página en la pantalla actual. El total proviene de las coincidencias locales y la entrada inválida conserva la posición, con retroalimentación. Identificar por separado navegación local, ausencia de coincidencias y cobertura editorial incompleta. Las operaciones locales no disparan descargas ni continúan la API.

### N3 · Preferencia de navegación

Reutilizar el mecanismo vigente de preferencias locales no exportadas cuando admita claves por título y ámbito. Guardar UUID de la primera unidad visible y última página válida. Al entrar de nuevo o reiniciar, resolver el rango actual del UUID dentro de la vista aplicable. Si desapareció o quedó excluido por filtros, usar la página guardada limitada al rango actual. Con cero coincidencias, mostrar la vista vacía. Un orden nuevo recalcula el rango desde el UUID. Aislar esta preferencia del cursor personal, decisiones, SQLite v10 y Backup v11.

### N4 · Marcar hasta aquí

Al seleccionar exactamente una unidad elegible, resolver en almacenamiento un intervalo inclusivo desde el inicio del mismo ámbito según el orden canónico. Preparar un resolvedor que acepte límites de orden para reutilización futura. En esta entrega solo se expone el intervalo hasta la unidad seleccionada. Fuente y temporada o grupo aplicables delimitan el conjunto. Los filtros de presentación y la búsqueda controlan la vista, y la confirmación debe informar alcance, total que cambiará y cuántas unidades afectadas quedan ocultas por esos filtros o fuera de la página. Si hay cobertura parcial, indicar que el intervalo solo abarca unidades locales conocidas. Excluir retiradas y explicar exclusiones. Las unidades ya marcadas conservan sus fechas y quedan fuera de la mutación.

Congelar IDs elegibles, ámbito y revisión antes de confirmar. Mantener el tratamiento vigente de fechas y la confirmación explícita de episodios futuros. Revalidar alcance, elegibilidad, fechas y revisión antes de escribir. Usar particiones explícitas de hasta 500 IDs, confirmación y atomicidad por partición, con resultado visible si una posterior falla. Una revisión externa invalida el resto pendiente. El flujo distingue sus revisiones tras cada confirmación de cambios concurrentes ajenos. El marcado nunca alcanza unidades posteriores al límite ni crea registros.

## Risks / Trade-offs

- **Acoplamiento a TMDB** → separar adaptación, clave, proyección y evidencia. Se descarta adaptar Kitsu a una temporada ficticia porque confundiría agrupación, fechas y especiales.
- **Reutilización de caché frente a aislamiento físico** → probar el almacenamiento existente antes de elegir una caché separada. Una tabla nueva exigiría migración y una caché solo en memoria perdería la lectura persistida offline.
- **Datos ausentes o cambiantes** → mostrar incertidumbre, conservar el último bloque consistente y exigir reinicio al observar contradicciones. El presupuesto aumenta la cantidad de acciones en títulos largos y protege el uso del servicio.
- **Arte, permisos y cobertura** → aplicar gates independientes y usar placeholders. Se descartan otro proveedor y un catálogo nuevo en esta entrega por el coste de asociación, licencia y validación. Se descarta un barrido automático porque multiplicaría peticiones sin resolver la incertidumbre editorial.
- **Restauración y duplicados** → verificar referencias y revisiones contra SQLite descartable, incluidas colisiones y snapshots históricos. Si v10/v11 impiden representar identidad, orden, aislamiento, lectura histórica o el merge sin falsificar evidencia, detener la implementación correspondiente y presentar reducción de alcance y migración justificada para decisión del usuario.

## Migration Plan

El objetivo mantiene v10 y v11 sin migraciones. Probar primero coexistencia y round-trip desde datos históricos. La reversión cierra la obtención remota y conserva los datos granulares durables y la lectura local compatible. Un cambio de esquema o versión de backup requiere una decisión posterior antes de tocar esos contratos.
