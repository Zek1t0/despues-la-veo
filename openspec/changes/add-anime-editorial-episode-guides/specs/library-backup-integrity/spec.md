## ADDED Requirements

### Requirement: Restauración editorial Kitsu en Backup v12
Backup v12 MUST transportar UUID, identidad episódica calificada, descriptor editorial explícito y decisiones durables con estado, fecha civil de consumo y reloj. MUST validar la pertenencia a la obra, la exclusividad entre descriptor editorial y coordenada histórica y los conflictos entre UUID y referencia. MUST resolver títulos, unidades y decisiones bajo las reglas vigentes de merge e informar omisiones y dependencias contradictorias. MUST permitir lectura offline y revalidar o invalidar solo la evidencia local cuyo sustento cambie, sin reconstruir snapshots ni acreditación.

#### Scenario: Importación repetida con coincidencias entre proveedores
- **WHEN** un respaldo v12 contiene episodios Kitsu y TMDB con IDs numéricamente iguales y se importa dos veces
- **THEN** las referencias se resuelven por ámbito, las decisiones se conservan según el merge vigente y no aparecen duplicados ni evidencia nueva

#### Scenario: Descriptores editoriales inválidos o contradictorios
- **WHEN** una unidad declara simultáneamente una coordenada histórica y un descriptor editorial, o la referencia editorial contradice el UUID o propietario resuelto
- **THEN** la unidad y sus decisiones dependientes se omiten con diagnóstico, preservando los registros locales y las unidades independientes

## MODIFIED Requirements

### Requirement: Backup v11 portable sin evidencia reconstruida
La exportación vigente MUST declarar v12 y conservar el contrato portable v10 y los grupos, unidades, referencias, descriptor mínimo, retiro y decisiones explícitas con fecha opcional y reloj. MUST incorporar la variante editorial explícita de v12. Los descriptores entrantes MUST NOT acreditar una guía por sí solos. El bloque granular MUST existir incluso vacío en v11 y v12. El sistema MUST NOT exportar un formato histórico como vigente ni omitir unidades o decisiones persistidas. MUST excluir binarios, credenciales, evidencia de caché y preferencias de navegación. Los parsers v1–v11 MUST preservar su interpretación histórica. Los parsers v1–v10 MUST NOT dar autoridad a campos granulares añadidos artificialmente. Un v11 o v12 sin bloque granular obligatorio es un envoltorio inválido. Una versión no admitida MUST rechazarse antes de escribir.

#### Scenario: Ausencia histórica
- **WHEN** se restaura v10 o anterior sobre una base con unidades y decisiones, con o sin campos granulares artificiales
- **THEN** no se crean ni borran unidades o decisiones y posición manual sigue su contrato histórico

#### Scenario: Bloque vacío obligatorio
- **WHEN** se exporta sin datos granulares o se intenta importar v11 o v12 sin el bloque obligatorio
- **THEN** se exporta el bloque vacío en v12 o se rechaza el archivo inválido antes de escribir, respectivamente

#### Scenario: Round trip
- **WHEN** se exporta v12 y se importa sobre bases TEST vacía y poblada
- **THEN** se preservan los datos portables, incluidos desmarcados, y los resultados de reimportación son semánticamente idempotentes

#### Scenario: Importación de v11 histórico
- **WHEN** se importa un Backup v11 con coordenadas y decisiones históricas ajenas a la conversión editorial Kitsu
- **THEN** se aplican las reglas históricas de validación y merge y no se fabrican descriptores editoriales ni evidencia de guía

#### Scenario: Conversión de un episodio Kitsu inequívoco en v11
- **WHEN** el lector histórico admite una unidad sin grupo con una única referencia episódica Kitsu válida del propietario efectivo y la coordenada es de episodio o temporada y episodio
- **THEN** la preparación del merge MUST convertirla al descriptor editorial exportable en v12, conservando UUID conforme al merge, propietario, referencia, número, temporada explícita, marcas y fechas
- **AND** MUST representar como desconocidos el número relativo y la temporada ausente, y MUST NOT consultar fuentes remotas

#### Scenario: Conservación de otras unidades históricas
- **WHEN** una unidad restaurable conforme al contrato v11 queda fuera de la conversión inequívoca
- **THEN** v12 MUST conservarla en la rama histórica con coordenada, UUID, propietario efectivo, grupo, rótulo, referencias, retiro, decisiones, fechas y relojes conforme a las reglas de merge
- **AND** MUST conservar la rama al reimportarla sin activar la unidad como episodio de la guía
