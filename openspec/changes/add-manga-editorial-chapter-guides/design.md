## Context

El change archivado de [anime](../archive/2026-12-14-add-anime-editorial-episode-guides/design.md) aporta V4, operaciones por revisión y transporte acotado. La guía de lectura usa esos contratos compartidos. La referencia de comparación son las 31 especificaciones principales vigentes.

### Evidencia directa aportada por el usuario

MangaDex devolvió HTTP 200 JSON con User-Agent propio. Aggregate con `includeUnavailable=1` devolvió estos resultados.

| Obra | Grupos | Publicaciones | Observación |
|---|---:|---:|---|
| Solo Leveling | 224 | 2472 | 40 grupos al excluir publicaciones no disponibles. Numeración 1–22 repetida entre agrupaciones. |
| Demon Slayer | 245 | 1457 | 39 grupos fraccionarios, incluido 205.5. |
| 19 Days | 560 | 3083 | 71 grupos fraccionarios y ausencia de volúmenes. |

Se observaron `id`, `others` y `count`. En Demon Slayer y 19 Days la respuesta CORS devolvió localhost:8236. Falta probar la lectura JSON desde el navegador real. POWBlock puede responder HTML. La evidencia corresponde a esas consultas y deja abiertas estabilidad, cobertura y disponibilidad por plataforma.

## Goals / Non-Goals

Compartir la misma pantalla, repositorios y contratos de mutación, con un adaptador y una política de orden para MangaDex. El resultado es una guía de metadata y marcas locales. Quedan fuera el lector de páginas, los proxies, el arte remoto y la equivalencia editorial entre proveedores.

## Decisions

### 1. Adaptador y vinculación

Incorporar `src/providers/mangadex/` con parser, cliente y gate de producto. En el detalle local, aceptar una referencia MangaDex proporcionada explícitamente y verificar su UUID de obra y su referencia cruzada con la identidad MangaUpdates guardada antes de confirmar el vínculo. Un enlace ausente o contradictorio deja la obra sin vincular. Validar el ID efectivo de MangaUpdates sin coerción numérica con pérdida y preservar la clasificación e identidad primaria de la biblioteca. Usar `src/core/providerReference.ts` y el flujo de persistencia de referencias existente.

Consultar Aggregate con la política fija `includeUnavailable=1` y conservar su estructura de agrupaciones. Validar forma, membresías y límites, y calificar los UUID con la obra MangaDex. Tratar `count` como dato de la fuente y usar únicamente IDs efectivamente recibidos como evidencia de continuidad. El feed usa consultas paginadas y acotadas para enriquecer publicaciones ya conocidas dentro del ámbito, con verificación de pertenencia. Títulos y timestamps de esas publicaciones conservan su procedencia. Las fechas editoriales originales quedan desconocidas cuando solo hay fechas de traducción.

Normalizar `links.mu` cuando identifica inequívocamente el ID público moderno de MangaUpdates en base 36. Admitir solo el token canónico ASCII en minúsculas, positivo y sin ceros iniciales. Convertir todos sus dígitos con aritmética entera exacta y comprobar la conversión inversa al mismo token. Comparar el resultado decimal canónico, como texto, con `externalId` de la referencia guardada `mangaupdates / series`. Rechazar URLs, signos, espacios, valores de tipo incorrecto, caracteres inválidos y valores solo numéricos cuya codificación moderna o histórica no pueda acreditarse. Una referencia numérica sin evidencia inequívoca queda pendiente de verificación. El fixture de Solo Leveling convierte `6z1uqw7` a `15180124327` y comprueba el recorrido inverso. [Campo links.mu](https://gitlab.com/mangadex-pub/mangadex-api-docs/blob/main/3-enumerations.md) · [Codificación de IDs modernos](https://github.com/henrik9999/mangaupdates-old-id-mapping) · [Referencia pública de Solo Leveling](https://www.wikidata.org/wiki/Q106588507)

Tratar `isUnavailable` como disponibilidad remota de las páginas de una publicación. Una agrupación observada conserva sus miembros, UUID, marcas y elegibilidad aunque todas sus publicaciones estén indisponibles. La disponibilidad remota queda fuera de la regla que determina el estado local `retired`. Una unidad local activa con identidad inequívoca puede marcarse individualmente aunque su orden sea ambiguo. El orden inequívoco se exige para los rangos, incluido Marcar hasta aquí.

### 2. Identidad, almacenamiento y Backup v13

Separar el UUID local, las referencias `mangadex / manga / UUID de obra / chapter / UUID de publicación` y el descriptor visible. El representante es un miembro más. Comparar agrupaciones entrantes con las durables del mismo ámbito mediante la intersección de sus miembros. Solo una correspondencia mutua uno a uno permite mantener el UUID y agregar referencias verificadas. Un split, merge, desaparición, reasignación de miembro o ausencia de solapamiento conserva las unidades y decisiones anteriores. Las identidades en conflicto quedan fuera de operaciones masivas y de cualquier reasignación automática. Una agrupación nueva inequívoca recibe un UUID propio. Una respuesta incompleta o fallida carece de autoridad para declarar ausencias.

Encajar descriptor, referencias y decisiones en el esquema existente de `src/storage/granularSchema.ts`. Usar la coordenada JSON para el descriptor tipado y claves existentes para orden compatible, con un discriminante y un ámbito propios en el snapshot local. Representar el volumen como descriptor opcional de la agrupación. Verificar índices, unicidad, transacciones y lectura offline en bases v10 previas y nuevas antes de avanzar. Si el encaje exige DDL o una reescritura de los registros históricos, detener esta sección y revisar el alcance.

Añadir `src/core/libraryBackupV13.ts` y extender el despacho en `src/core/libraryBackup.ts`, la exportación y el merge en `src/storage/libraryBackupExport.ts`, `src/storage/libraryBackupMerge.ts` y `src/storage/granularBackup.ts`. El bloque granular transporta la variante capítulo junto a Kitsu, TMDB y Tu lista. Resolver primero propietario y referencias calificadas, luego UUID efectivo y decisiones. Mantener los lectores v1–v12, relojes, conflictos revisables y rollback transaccional. Excluir caché, continuación, evidencia de frescura y preferencias de navegación del backup.

### 3. V4 y operaciones

Reusar `app/title/[id]/units.tsx`, `GranularScreen.tsx`, `GranularPreview.tsx`, `GranularEditorialSummary.tsx` y `ObservedPersonalProgress.tsx`. Adaptar vocabulario a Capítulos y Leído, presentar volúmenes disponibles y usar placeholders. La ficha conserva el último ámbito válido y abre ese mismo ámbito, con Tu lista como fallback. Mostrar marcas sobre agrupaciones conocidas y cobertura sin acreditar.

Extender `granularLocalNavigation.ts` y `granularRepo.ts` para usar el mismo orden en ventana, ancla y rangos. Conservar fracciones como texto y ordenar las coordenadas numéricas sin redondeo. Cuando la fuente permite distinguir la secuencia por volumen, usar ese dato. Un desempate técnico puede estabilizar la lista, mientras el rango excluye unidades cuyo orden editorial sea ambiguo. Reusar selecciones congeladas por revisión, confirmación, lotes y reconciliación tras commit.

### 4. Descarga y aceptación

Reutilizar los controles de origen HTTPS y ruta, cancelación, deduplicación, timeout, presupuesto, espaciado, `429` y espera indicada por la fuente. En Android usar el User-Agent propio cuando el runtime lo permita. En Web verificar CORS con el origen real de desarrollo y los encabezados que el navegador puede enviar. No alterar el origen ni sortear un desafío. HTML de POWBlock, incluso con HTTP 200, es un error de transporte. Una respuesta grande o inválida no reemplaza el último inventario válido.

Aggregate es una respuesta de inventario sin continuación paginada en este diseño. Confirmarla atómicamente tras revalidar obra y revisión. Acotar el feed por páginas, filas, tiempo y solicitudes antes de habilitar transporte real. Encadenar solo páginas válidas, monotónicas y del mismo ámbito. Si se cancela o falla un bloque, conservar lo confirmado y ofrecer reanudación solo con contexto vigente. Un feed vacío o fallido carece de autoridad para retirar grupos. Generalizar la proyección por revisión y la hidratación por ventana del repositorio compartido. Medir consultas representativas antes de cambiar índices o estructuras.

## Risks / Trade-offs

La aceptación de desarrollo aprobada comprende revisión manual Web, el sondeo Web acotado con registro del resultado, pruebas deterministas de transporte y regresiones locales. Un bloqueo de transporte documentado permite terminar la comprobación manteniendo cerrado el gate de esa plataforma. La comprobación manual y la sonda en runtime Android quedan como requisitos previos a toda distribución pública. Los gates remotos permanecen cerrados hasta disponer de evidencia suficiente y cumplir las condiciones aplicables.

- **Agrupación mutable** → conservar referencias calificadas y marcas aun cuando cambie el representante. Aislar conflictos sin deducir equivalencias por número.
- **Disponibilidad y cobertura** → conservar distinción entre grupos conocidos, publicaciones y marcas. La indisponibilidad de páginas y el agotamiento del recorrido dejan la cobertura sin acreditar.
- **CORS, límites y POWBlock** → mantener cerrado cada gate remoto de desarrollo hasta validar su plataforma. TEST queda aislado con transporte inyectado.
- **Permisos** → el acceso técnico no acredita uso, retención, distribución o arte. Conservar los pendientes de anime y evaluar los permisos aplicables a MangaDex antes de habilitación pública.

## Migration Plan

SQLite mantiene v10 → v10, sin migración ni DDL. Backup pasa de exportación v12 a v13 y conserva lectura v1–v12. Verificar exportación e importación en bases descartables, antes y después de escribir capítulos. Para revertir antes de escrituras, desactivar la entrada y volver al binario previo. Después de escrituras, conservar una copia v13 con un lector compatible y restaurar la copia anterior a la primera escritura en almacenamiento separado si se necesita volver al binario previo. La copia anterior no incluye actividad posterior, que queda resguardada en v13.

Los gates de producción permanecen cerrados. Antes de distribución pública siguen siendo obligatorios la sonda nativa de transporte MangaDex en Android de desarrollo aislado y la ejecución del APK candidato Android release con almacenamiento descartable según el [checklist archivado](../../../docs/testing/anime-editorial-episode-guides/s4-validation.md#requisito-obligatorio-antes-de-distribución-pública). Registrar el resultado real del sondeo, plataforma y User-Agent configurado, respetando límites y bloqueos. Comprobar además lectura mixta v13 offline, gates Kitsu y MangaDex cerrados, ausencia de MediaReview, ausencia de solicitudes automáticas o arte y registrar versión, hash, entorno y resultados.
