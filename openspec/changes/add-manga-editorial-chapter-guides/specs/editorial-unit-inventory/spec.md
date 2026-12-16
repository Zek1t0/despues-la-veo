## ADDED Requirements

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
