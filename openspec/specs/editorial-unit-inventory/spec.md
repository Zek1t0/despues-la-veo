# editorial-unit-inventory Specification

## Purpose

Gestiona inventarios locales de unidades manuales y guías TMDB con evidencia editorial explícita y conservación de decisiones personales.

## Requirements

### Requirement: Guía TMDB explícita y acotada
La descarga MUST requerir acción explícita y una referencia TMDB tv del propietario, validada y admitida por los gates existentes, también para anime. MUST reutilizar credenciales, admisión y cancelación vigentes, deduplicar en curso y limitar el trabajo a una consulta de serie si se necesita el índice y una por temporada elegida. MUST respetar 429 y no hacer peticiones por cada episodio ni ampliar gates Kitsu/MangaUpdates.

#### Scenario: Compatibilidad y temporada cero
- **WHEN** un anime tiene referencia tv acreditada y el usuario solicita T0
- **THEN** se puede consultar esa agrupación de especiales bajo el gate TMDB

#### Scenario: Sin referencia acreditada
- **WHEN** solo coincide el nombre con una serie remota
- **THEN** se ofrece lista manual sin vincular ni consultar automáticamente

#### Scenario: Rate limit y cancelación
- **WHEN** el proveedor responde 429 o se cancela la carga
- **THEN** se respeta la admisión y se conserva la guía previa sin escrituras de retirada

### Requirement: Revisiones editoriales verificables
El inventario MUST guardar fuente, alcance, revisión, consulta, completitud y discrepancias. Una temporada acreditada MUST tener respuesta completa validada, identidades inequívocas, pertenencia confirmada y concordancia con evidencia independiente y vigente del conteo del mismo alcance. Las páginas faltantes, filas contradictorias, fallos y cancelaciones MUST impedir acreditar o retirar. Una revisión acreditada del mismo alcance puede retirar ausencias sin perder identidades ni decisiones; una mudanza de grupo verificada preserva ambas. El snapshot previo MUST seguir disponible con fecha y estado visible. La evidencia vence a los siete días y no es vigente si el reloj precede a la consulta. Este cambio MUST degradar solo la acreditación, conservar guía, identidades, descriptores y decisiones y permitir operar marcas offline.

#### Scenario: Respuesta parcial
- **WHEN** faltan páginas o discrepan listado y contador
- **THEN** no se retiran unidades ni se publica una revisión acreditada

#### Scenario: Retirada y cambio de fuente
- **WHEN** una revisión completa confirma ausencia o se selecciona otra fuente
- **THEN** la retirada conserva identidad y marca y el cambio de fuente no combina inventarios ni fusiona manuales con remotas

#### Scenario: Datos obsoletos
- **WHEN** vence la ventana de vigencia, el reloj precede a la consulta o una contradicción invalida la evidencia activa
- **THEN** se muestran conteos con fecha y parcialidad u obsolescencia sin porcentaje vigente y sin borrar datos ni bloquear marcado/desmarcado offline

### Requirement: Disponibilidad con precisión declarada
La guía MUST distinguir estrenado según fuente, anunciado, desconocido y retirado, con procedencia y fecha de consulta. MUST preservar fechas civiles e instantes con zona cuando existan. Una fecha civil del día actual sin hora MUST mostrar «Hoy · hora desconocida» y quedar fuera de estrenados hasta el día siguiente. MUST evitar afirmaciones de streaming regional. Una marca futura MUST exigir confirmación explícita y permanecer fuera de cobertura de estrenados.

#### Scenario: Cambio de día o zona
- **WHEN** una unidad tiene fecha civil de hoy, otra fecha futura y otra ninguna
- **THEN** la primera conserva su día sin conversión UTC, la futura se anuncia y la tercera admite marca sin acreditar disponibilidad

#### Scenario: Marcado futuro
- **WHEN** se intenta marcar un episodio anunciado
- **THEN** solo se guarda después de confirmar y no suma a estrenados

### Requirement: Inventario manual editable y recuperable
El sistema MUST permitir creación y edición offline de unidades en series, anime y formatos serializados elegibles, incluidos manga, manhwa, manhua, cómics y literatura episódica explícitamente clasificada. MUST validar numeraciones canónicas y ofrecer rango entero inclusivo de hasta 200 unidades con vista previa, detección de coincidencias en el mismo grupo y modo manual y confirmación. MUST omitir coincidencias declaradas o cancelar; si cambian antes de confirmar MUST revalidar sin escribir. Crear unidades MUST dejar sus decisiones ausentes. Retirar MUST preservar identidad y decisiones, y restaurar MUST recuperar la unidad. La guía remota y las unidades manuales MUST coexistir sin adoptarse automáticamente.

#### Scenario: Rango sin marcas
- **WHEN** se confirma un rango con dos coincidencias detectadas
- **THEN** se crean solo las unidades nuevas anunciadas, sin marcas ni decimales o especiales implícitos

#### Scenario: Rango obsoleto o fallido
- **WHEN** surge una coincidencia tras la vista previa o falla la transacción
- **THEN** no se aplica ningún cambio

#### Scenario: Edición y retiro
- **WHEN** se cambia etiqueta, grupo o número de una unidad manual y luego se retira
- **THEN** se conserva UUID y decisión y puede volver a activarse

### Requirement: Inventario por obra Kitsu
Cada anime guardado elegible con referencia Kitsu válida MUST tener un alcance editorial propio. Cada unidad MUST conservar un UUID durable vinculado a proveedor, obra, espacio de nombres e ID de episodio. El inventario MUST conservar la numeración absoluta y relativa, títulos, sinopsis, thumbnail, duración y fechas cuando estén disponibles y sean válidos. Los campos opcionales ausentes o inválidos MUST quedar desconocidos. Temporadas, secuelas y especiales referenciados como obras propias MUST permanecer independientes.

#### Scenario: Numeración compartida entre obras
- **WHEN** dos obras Kitsu contienen un episodio número 1 o una guía TMDB contiene un ID externo igual
- **THEN** cada unidad conserva su identidad y ámbito, sin temporada sintética ni agrupación por coincidencia

#### Scenario: Registro válido con metadata incompleta
- **WHEN** Kitsu devuelve un ID válido con fecha inválida y sin título
- **THEN** el sistema conserva la unidad y muestra los campos desconocidos sin inventar valores

### Requirement: Descriptor durable de episodio editorial Kitsu
El sistema MUST conservar un descriptor editorial explícito, separado del cursor personal, con número absoluto entero o fraccionario o ausente, número relativo opcional y temporada declarada opcional. MUST conservar identidad y elegibilidad de las decisiones explícitas cuando falte numeración. El descriptor MUST NOT cambiar la validación de coordenadas manuales ni inventar números o grupos.

#### Scenario: Numeración fraccionaria, ausente o repetida
- **WHEN** una obra tiene episodios 2, 2.5, 3 y sin número, o dos unidades con el mismo número
- **THEN** la guía conserva las diferencias y la ausencia, identifica cada unidad por referencia y UUID y permite restaurarla offline

#### Scenario: Referencia ocupada por una unidad histórica
- **WHEN** la descarga encuentra un episodio cuya referencia pertenece a una unidad conservada en la rama histórica
- **THEN** el sistema MUST preservar la unidad y diagnosticar el conflicto sin adoptar, dividir ni duplicar su identidad
- **AND** MUST permitir incorporar otros episodios válidos con cobertura conservadora

### Requirement: Descarga Kitsu acotada y reanudable
El sistema MUST consultar páginas secuenciales y espaciadas de hasta 20 registros, dentro de bloques de hasta cinco GET autorizados explícitamente por el usuario, deduplicar por alcance y validar host, ruta, identidad, avance y coherencia entre páginas. MUST revalidar la continuación ante cambios y separar el progreso de descarga del de consumo. Un bloque válido MUST poder incorporarse como parcial sin duplicar IDs. Un ciclo, identidades repetidas o contradictorias, cambio de ámbito, cancelación, timeout, 429 o fallo intermedio MUST conservar el último inventario consistente, con reintento explícito cuando corresponda.

#### Scenario: Presupuesto agotado con páginas pendientes
- **WHEN** se valida el bloque y quedan páginas por consultar
- **THEN** se guarda como parcial y se ofrece continuar con revalidación

#### Scenario: Continuación contradictoria o fallida
- **WHEN** cambia una página revalidada, se repite un ID o falla una solicitud del bloque
- **THEN** no se agrega ese bloque y se conserva el inventario consistente, indicando reinicio cuando haya contradicción

#### Scenario: Descarga continua con límite o interrupción
- **WHEN** el usuario autoriza una descarga y quedan páginas luego de un bloque válido
- **THEN** la sesión encadena bloques automáticamente mientras haya páginas pendientes y permanezca dentro de sus límites acumulados de solicitudes y duración, revalidando la continuidad de cada bloque
- **AND** si llega al límite, se cancela o falla, conserva los bloques confirmados y ofrece reanudación explícita cuando la continuidad siga siendo válida

### Requirement: Evidencia y disponibilidad editorial Kitsu
El sistema MUST distinguir total declarado, registros conocidos, recorrido paginado, disponibilidad individual, fechas pasadas, previstas y sin confirmar, y progreso personal. MUST mostrar fuente y fecha de consulta, distinguir inventario desconocido, vacío observado, parcial y de recorrido completo, y mantener lectura offline con indicación de antigüedad al vencer a los siete días. MUST conservar fechas futuras explícitas y su procedencia, incluida la próxima fecha informada entre las observaciones vigentes del recorrido correspondiente cuando exista. Una fecha pasada MUST indicar evidencia editorial según fuente y MUST NOT afirmar disponibilidad en streaming. La completitud del recorrido MUST NOT acreditar estreno, habilitar un denominador sin evidencia suficiente ni provocar retiros o cambios de estado. El sistema MUST NOT acreditar automáticamente, inferir periodicidad ni crear registros desde el total declarado.

#### Scenario: Doce declarados y ocho con fecha pasada
- **WHEN** hay doce declarados, ocho registros con fecha pasada y cuatro con fechas futuras informadas
- **THEN** se muestran esos recuentos y la próxima fecha prevista según Kitsu, separados de las marcas personales y de la integridad del recorrido

#### Scenario: Fechas insuficientes
- **WHEN** hay doce declarados y solo ocho fechas pasadas, y el resto carece de fechas o filas
- **THEN** no se atribuye un estreno pendiente confirmado ni se inventan fechas o unidades

#### Scenario: Inventario vacío, desconocido y vencido
- **WHEN** una consulta válida devuelve cero filas, nunca hubo consulta válida o un inventario existente vence
- **THEN** se distingue cero observado de cobertura desconocida y el vencido sigue consultable y operable offline

### Requirement: Vinculación explícita de la guía MangaDex
Para obras guardadas de manga, manhwa y manhua, el sistema MUST usar MangaDex como única fuente editorial de capítulos y conservar MangaUpdates para discovery. El usuario MUST confirmar la asociación de obra tras verificar la referencia cruzada con la identidad calificada guardada. El sistema MUST NOT emparejar por título, sustituir la identidad de biblioteca ni asociar unidades entre proveedores.

El sistema MUST normalizar `links.mu` cuando su codificación como ID moderno en base 36 sea inequívoca, verificar la conversión reversible y comparar el decimal canónico exacto con el ID de serie MangaUpdates guardado. MUST rechazar referencias inválidas o ambiguas y conservar el vínculo sin confirmar.

#### Scenario: Referencia cruzada de Solo Leveling
- **WHEN** la ficha MangaDex declara `links.mu` igual a `6z1uqw7` y la serie guardada tiene ID decimal `15180124327`
- **THEN** la comparación exacta verifica la referencia y permite que el usuario confirme el vínculo

#### Scenario: Referencia cruzada ausente o contradictoria
- **WHEN** la ficha MangaDex seleccionada tiene un título coincidente pero carece de la referencia MangaUpdates esperada o declara otra
- **THEN** la guía no queda vinculada y el título guardado conserva su identidad y actividad

#### Scenario: Codificación ambigua o inválida
- **WHEN** el valor de `links.mu` es inválido o solo contiene dígitos y carece de evidencia que distinga su codificación moderna de un ID histórico
- **THEN** el sistema deja el vínculo sin confirmar

### Requirement: Agrupaciones y continuidad del inventario MangaDex
La guía MUST incorporar una unidad con UUID local durable por agrupación observada en Aggregate, con referencias calificadas para sus publicaciones. El feed MUST limitarse a enriquecer unidades conocidas. El sistema MUST conservar fracciones, especiales, números repetidos y volumen opcional sin fusionar por numeración. Cambios de representante MUST conservar la unidad y sus decisiones cuando exista continuidad inequívoca por miembros dentro de la obra. Splits, merges, desapariciones y conflictos MUST preservar decisiones existentes y MUST NOT reasignarlas automáticamente. Un recorrido incompleto MUST NOT inferir retiradas.

La guía MUST conservar las agrupaciones observadas con publicaciones `isUnavailable`. La indisponibilidad de las páginas MUST NOT inferir retiro local ni modificar UUID, referencias o decisiones.

#### Scenario: Cambio de representante y número repetido
- **WHEN** cambia el representante de una agrupación con continuidad inequívoca por miembros y otra agrupación muestra el mismo número
- **THEN** la primera conserva UUID y marcas, y la otra permanece independiente

#### Scenario: División o fusión de agrupaciones
- **WHEN** una unidad previa coincide por miembros con varias agrupaciones nuevas o varias unidades previas coinciden con una nueva
- **THEN** se conserva el historial anterior y ninguna marca se transfiere a otra agrupación automáticamente

#### Scenario: Publicaciones no disponibles de Solo Leveling
- **WHEN** el inventario observado de Solo Leveling incluye una agrupación cuyas publicaciones tienen `isUnavailable`
- **THEN** la agrupación y sus referencias siguen en el inventario y una actualización de disponibilidad conserva su UUID, su estado local de retiro y sus marcas

### Requirement: Evidencia de capítulos y admisión del transporte MangaDex
La descarga y el refresh MUST requerir acción explícita, ámbito verificado y admisión de la plataforma. MUST aplicar límites de solicitud y tiempo, cancelación, validación de respuestas, reanudación acotada cuando corresponda y preservación del último estado confirmado ante fallos. POWBlock u otra respuesta HTML MUST tratarse como error de transporte y MUST NOT eludirse. Aggregate MUST determinar el inventario conocido y el número de publicaciones MUST NOT acreditarse como cantidad de capítulos únicos. Las fechas de traducción MUST NOT mostrarse como estreno original. La cobertura MUST permanecer sin acreditar. TEST MUST ser determinista sin tráfico externo. Los gates remotos de producción MUST permanecer cerrados incluso en entradas directas. Desarrollo remoto MUST limitarse a plataformas validadas. El sistema MUST NOT usar proxies ni solicitar arte o páginas de lectura.

#### Scenario: Respuesta HTML al actualizar
- **WHEN** MangaDex devuelve HTML incluso con HTTP 200 durante una actualización
- **THEN** se informa error de transporte y se conservan agrupaciones, marcas y el último estado confirmado

#### Scenario: Agrupación con traducciones y recorrido agotado
- **WHEN** la descarga termina y una agrupación tiene tres publicaciones con fechas de traducción
- **THEN** se conoce una agrupación con tres publicaciones, la fecha original sigue desconocida y la cobertura permanece sin acreditar
