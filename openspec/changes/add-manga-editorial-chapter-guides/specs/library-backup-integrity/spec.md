## MODIFIED Requirements

### Requirement: Backup v11 portable sin evidencia reconstruida
La exportación vigente MUST declarar v13 y conservar el contrato portable v10 y los grupos, unidades, referencias, descriptor mínimo, retiro y decisiones explícitas con fecha opcional y reloj. MUST incorporar la variante editorial episódica de v12 y la variante de capítulos de v13. Los descriptores entrantes MUST NOT acreditar una guía por sí solos. El bloque granular MUST existir incluso vacío en v11, v12 y v13. El sistema MUST NOT exportar un formato histórico como vigente ni omitir unidades o decisiones persistidas. MUST excluir binarios, credenciales, evidencia de caché y preferencias de navegación. Los parsers v1–v12 MUST preservar su interpretación histórica. Los parsers v1–v10 MUST NOT dar autoridad a campos granulares añadidos artificialmente. Un v11, v12 o v13 sin bloque granular obligatorio es un envoltorio inválido. Una versión no admitida MUST rechazarse antes de escribir.

#### Scenario: Ausencia histórica
- **WHEN** se restaura v10 o anterior sobre una base con unidades y decisiones, con o sin campos granulares artificiales
- **THEN** no se crean ni borran unidades o decisiones y posición manual sigue su contrato histórico

#### Scenario: Bloque vacío obligatorio
- **WHEN** se exporta sin datos granulares o se intenta importar v11, v12 o v13 sin el bloque obligatorio
- **THEN** se exporta el bloque vacío en v13 o se rechaza el archivo inválido antes de escribir, respectivamente

#### Scenario: Round trip
- **WHEN** se exporta v13 y se importa sobre bases TEST vacía y poblada
- **THEN** se preservan los datos portables, incluidos desmarcados, y los resultados de reimportación son semánticamente idempotentes

#### Scenario: Importación de v11 histórico
- **WHEN** se importa un Backup v11 con coordenadas y decisiones históricas ajenas a la conversión editorial Kitsu
- **THEN** se aplican las reglas históricas de validación y merge y no se fabrican descriptores editoriales ni evidencia de guía

#### Scenario: Conversión de un episodio Kitsu inequívoco en v11
- **WHEN** el lector histórico admite una unidad sin grupo con una única referencia episódica Kitsu válida del propietario efectivo y la coordenada es de episodio o temporada y episodio
- **THEN** la preparación del merge MUST convertirla al descriptor editorial episódico, conservando UUID conforme al merge, propietario, referencia, número, temporada explícita, marcas y fechas
- **AND** MUST representar como desconocidos el número relativo y la temporada ausente, y MUST NOT consultar fuentes remotas

#### Scenario: Conservación de otras unidades históricas
- **WHEN** una unidad restaurable conforme al contrato v11 queda fuera de la conversión inequívoca
- **THEN** v13 MUST conservarla en la rama histórica con coordenada, UUID, propietario efectivo, grupo, rótulo, referencias, retiro, decisiones, fechas y relojes conforme a las reglas de merge
- **AND** MUST conservar la rama al reimportarla sin activar la unidad como episodio de la guía

## ADDED Requirements

### Requirement: Restauración mixta de capítulos en Backup v13
Backup v13 MUST transportar el vínculo de obra, UUID de agrupación, referencias calificadas de sus publicaciones, descriptor durable, retiro y decisiones con fecha civil y reloj. MUST validar pertenencia al título y a la agrupación sin resolver por número visible y aplicar las reglas de conflictos, omisiones dependientes y rollback vigentes. MUST permitir round-trip y lectura offline de capítulos MangaDex, episodios Kitsu y TMDB y unidades manuales en una misma biblioteca. MUST NOT reconstruir evidencia, frescura, continuaciones o acreditación desde el archivo.

#### Scenario: Restauración mixta y reimportación
- **WHEN** se restaura dos veces un Backup v13 con capítulos MangaDex, episodios Kitsu y TMDB, unidades manuales y decisiones fechadas
- **THEN** cada unidad restaura su identidad y sus marcas según las reglas de merge y la segunda restauración no duplica unidades ni altera decisiones equivalentes

#### Scenario: Referencia de publicación contradictoria
- **WHEN** un capítulo del respaldo declara un miembro de otra obra o un miembro disputa dos UUID locales incompatibles
- **THEN** se informa el conflicto, se aíslan sus dependencias y se conservan las decisiones locales sin reasignarlas
