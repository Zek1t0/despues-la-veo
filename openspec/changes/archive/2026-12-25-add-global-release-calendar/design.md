## Context

Boundary `main` en `cbebdfe`. El Explore aprobado identificó documentos enriquecidos por referencia y snapshots editoriales locales de TMDB, Kitsu y MangaDex. Los descriptores duraderos y las decisiones granulares sobreviven independientemente de esa evidencia. La navegación V4 tiene tres destinos y Actividad posee su propio servicio de historial.

## Goals / Non-Goals

**Goals:** una lectura agrupada por intervalo y filtros, compartida por Calendario y Actividad, con identidad estable, significado, precisión, vigencia y cobertura explícitos. Cumplir los deltas de specs en Web y móvil.

**Non-Goals:** persistir eventos, cambiar el contrato de inventarios o backup, crear trabajos de red o ampliar permisos de proveedor. Se mantiene el resto del alcance excluido en la propuesta.

## Decisions

### 1. Contrato de evento y tiempo

Crear `src/core/releaseCalendar.ts` para el contrato de consulta, normalización, orden, filtros y agrupación. Un evento contiene ID de obra guardada, referencia calificada de obra, tipo (`work-release`, `episode-air`, `translation-publication`), referencia calificada de unidad o publicación cuando corresponda, fecha original, precisión, día local, etiqueta, idioma opcional y evidencia con procedencia y vigencia. La clave estable excluye fecha, texto e idioma de guía; una corrección de fecha mueve el evento. Conservar fechas civiles como `YYYY-MM-DD`, validadas con `metadataDate` y `localCivilDay`. Para publicaciones, validar el instante persistido y convertirlo usando zona horaria local y límites de medianoche del dispositivo. Evitar parsear una fecha civil como UTC y evitar sumar 24 horas para avanzar de día durante DST.

La consulta usa intervalo civil semiabierto `[desde, hasta)`, con límites equivalentes de instantes locales, y filtros explícitos. El mes visible incluye los días de relleno que se muestran en la cuadrícula. El resumen consulta desde hoy inclusive dentro de los próximos 30 días civiles y toma hasta tres filas visuales tras aplicar filtros y agrupación. El horizonte acotado puede reajustarse durante aceptación visual. Orden por día, instante cuando se conozca, tipo y clave estable, con desempate determinista. Las fechas de día civil conservan la indicación de hora desconocida.

Los estados de evidencia son vigente, retenida, vencida o indeterminada. Usar la regla de cada inventario, mantener la fecha original y distinguir disponibilidad editorial de disponibilidad de reproducción, compra o lectura. La metadata de obra posee marcas de procedencia y consulta, sin adoptar automáticamente la caducidad de las guías.

### 2. Lectura global por fuentes existentes

Crear `src/storage/releaseCalendarRepo.ts`, una lectura bajo `runSerializedStorageMutation` y una captura consistente de las filas necesarias. Reutilizar joins por propietario y referencias y consultas JSON del inventario. Acotar resultados por intervalo y aplicar estados de obra en SQL; expandir documentos/snapshots agrupadamente sin llamadas de repositorio ni consultas por cada obra, temporada, episodio o publicación. Para instantes comparar mediante límites temporales normalizados, con validación final local. El coste de llamadas SQLite debe depender del número fijo de fuentes y bloques necesarios, independientemente de la cantidad de obras. Reducir lecturas y materialización a los campos de evento y cobertura relevantes. Medir el tamaño de inventarios y la expansión JSON en S3.

| Evidencia | Lectura y normalización |
| --- | --- |
| Metadata de obra | `media_metadata`, `media_provider_references`, `saved_titles`; usar documentos validados y `fields.startDate` de TMDB/Kitsu con procedencia calificada, incluyendo documentos no seleccionados. `endDate` y el año de snapshots básicos son contexto, sin evento diario. Reusar validación de `mediaMetadataRepo.ts`, `mediaMetadataState.ts` y `metadataValidation.ts`. |
| TMDB | `granular_guide_snapshots` (`members[].airDate`) y `granular_guide_indices`; validar grupo, referencia de episodio y propietario, estado, issues y coherencia del alcance según `granularInventory.ts`. Aplicar `guideEvidenceCurrent` a snapshot e índice. Guías por idioma pueden observar un mismo ID; priorizar evidencia coherente vigente y después la consulta más reciente, con desempate estable. Si hay contradicción sin resolución inequívoca, degradar certeza u omitir asociación ambigua. |
| Kitsu | `granular_guide_snapshots` (`episodes`, `observedIds`, `airDate`, `lastKnownAirDate`, `observedAt`); recuperar unidad por referencia y respetar `kitsuInventory.ts` (`readKitsuWindowWithDb` y `hasFreshAirDate`) para vigencia por observación y retención. No acreditar cobertura parcial por tener fechas vigentes. |
| MangaDex | Snapshot `mangadex-chapters`, `feed.publications`, `feed.memberUnits`, `known`, `issues`, `unavailable`; utilizar la pertenencia por referencia de publicación y unidad local y reglas de `mangaDexLocalProjection.ts`. El feed aporta publicaciones observadas, con cobertura parcial sin acreditar y vigencia indeterminada cuando carece de contrato temporal suficiente. Conservar indicadores de indisponibilidad cuando exista evidencia. No interpretar `checked_at` de agregado como confirmación de publicación vigente. |

El dominio descarta fechas inválidas, identidades que ya no pertenecen a la obra, retiradas y asociaciones ambiguas. Un snapshot válido pero incompleto aporta eventos conocidos con indicador de cobertura. Un documento o snapshot no interpretable se aísla como evidencia no disponible; una lectura fallida se informa y puede reintentarse, sin sustituir errores por calendarios vacíos. Los descriptores de backup sin evidencia no producen fechas de unidades.

Alternativas consideradas: una consulta por obra sería sencilla pero multiplicaría los accesos SQLite. Una tabla materializada necesitaría sincronización, invalidación persistida y política de backup. La proyección agrupada mantiene una única fuente de evidencia y evita ambas complejidades.

### 3. Identidad y agrupación de MangaDex

La clave de estreno usa obra local, fuente y tipo. Para episodios agrega la referencia editorial completa, incluido su ID externo. En cada obra MangaDex, conservar cada referencia de publicación individual y su día local. Formar filas visuales por obra, referencia MangaDex de obra, UUID local inequívoco de capítulo y día después del filtro por idioma. La fila conserva todos sus miembros visibles. Cambiar filtro o fecha modifica la composición visual y no las unidades ni decisiones persistidas. Una traducción con idioma desconocido permanece etiquetada como tal, incluyendo la opción de filtro correspondiente cuando exista.

### 4. Invalidación, consistencia y presentación

Crear `src/components/calendar/useReleaseCalendar.ts` con `observeLibraryProjection` de `libraryInvalidation.ts`, lectura al foco y al regreso de `AppState`, coalescencia y descarte de respuestas de intervalos o filtros anteriores. Reutilizar `editorialClock`, `guideEvidenceCurrent`, `localCivilDay` y el patrón de `src/components/granular/useGranularDay.ts`. El repositorio puede informar la próxima transición de evidencia para volver a consultar localmente al vencer, además de medianoche y cambio de zona horaria. Las mutaciones de metadata, inventarios, biblioteca y backup que ya publican invalidación actualizan ambas vistas. Verificar que correcciones solo editoriales también disparan invalidación tras confirmar la escritura, ajustando señal existente si falta algún caso. Los cambios de calendario jamás publican escrituras ni actividad personal.

Crear `app/calendario.tsx` y `src/components/calendar/ReleaseCalendarScreen.tsx`, con cuadrícula, agenda, filtros y estado vacío/error/cobertura. `src/components/ProductionRootLayout.tsx` registra el destino secundario y el retorno a Actividad para entrada directa. Mantener la configuración de tabs y aliases V4. Abrir `/title/[id]` y conservar el estado de la pantalla previa. Compartir filas y resumen en `src/components/calendar/ReleaseCalendarSummary.tsx`, incorporado al encabezado de `app/(tabs)/actividad.tsx`. Mantener su servicio, filtros, revisión manual y paginación; las lecturas de calendario tienen estado propio para que un fallo no inutilice el historial. Respetar tema, safe areas, accesibilidad y textos en español.

### 5. Límites de persistencia y distribución

SQLite permanece V10 y no se modifican `databaseSchema.ts`, `granularSchema.ts`, `libraryBackupV13.ts` ni el formato de backup. La cobertura se explica según evidencia local disponible, también ante restauración sin snapshots. No se introduce un indicador persistente que pretenda saber el origen de una ausencia de evidencia. La vista no inicia descargas ni refrescos de proveedores. Los controles de admisión remota y pendientes M/T, plataformas y arte aplicables de anime/manga se mantienen según `anime-catalog` y `editorial-unit-inventory`; aceptar este change no acredita distribución pública. Las pruebas en TEST usan fixtures deterministas sin tráfico.

## Risks / Trade-offs

- [Expansión de JSON en bibliotecas grandes] → lecturas agrupadas, filtros por dueño/estado/intervalo, medición de consultas y resultados frente a bibliotecas mixtas pequeñas y grandes.
- [Confundir evidencia parcial o vencida con confirmación] → validación por fuente, etiqueta visible y cobertura explícita también en Actividad.
- [Desplazamiento por zona horaria] → separar día civil de instante, probar medianoche, límites de intervalo, DST y cambio de día/zona.
- [Duplicaciones o asociaciones incorrectas] → clave calificada, vínculo de unidad por referencia, resolución dentro de la fuente y exclusión de asociaciones ambiguas.
- [Lecturas concurrentes o respuestas atrasadas] → captura consistente y observación con control de revisión, cancelación de aplicación de resultados y retorno al foco.
- [Restauración con menos fechas] → conservar metadata portable y mostrar cobertura sin crear fechas a partir de unidades sin evidencia.

## Migration Plan

Desplegar la nueva proyección y luego sus superficies visuales sobre SQLite V10 y Backup V13 tal como existen. Revertir retirando las rutas, componentes y motor de lectura. No hay datos derivados que limpiar ni migración que revertir. Los datos, preferencias personales y decisiones granulares mantienen su representación existente.
