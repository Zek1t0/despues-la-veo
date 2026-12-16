## ADDED Requirements

### Requirement: Guía de Capítulos en la experiencia V4
El sistema MUST ofrecer el ámbito MangaDex y Tu lista con resumen y recuentos independientes para obras habilitadas. MUST conservar Lista y Mosaico, navegación y paginación, foco y desplazamiento de V4, último ámbito válido con fallback a Tu lista y posición manual independiente. MUST presentar número, títulos y volumen cuando estén disponibles y distinguir marcas, agrupaciones conocidas, avance de descarga y cobertura sin acreditar. La guía restaurada MUST poder consultarse offline.

#### Scenario: Regreso desde ficha con guía local
- **WHEN** el último ámbito válido de una obra es MangaDex y hay agrupaciones guardadas
- **THEN** la ficha resume y abre ese ámbito, conserva la posición manual y permite alternar Lista y Mosaico sin red

### Requirement: Marcas y rangos por agrupación de capítulos
El seguimiento MUST usar el UUID de la agrupación para marcar, desmarcar y editar fecha de lectura. MUST aplicar los contratos vigentes de selección provisional, revisión, confirmación, concurrencia y atomicidad por lote. Los rangos y Marcar hasta aquí MUST limitarse al mismo ámbito y a unidades existentes con orden editorial inequívoco. MUST excluir retiradas o ambiguas de los rangos y preservar las fechas de unidades ya marcadas. Un número visible repetido MUST NOT fusionar unidades.

#### Scenario: Rango entre páginas con numeración especial
- **WHEN** se selecciona un rango válido entre páginas que incluye una fracción ordenable y una unidad de orden ambiguo
- **THEN** se selecciona la fracción elegible, se excluye la unidad ambigua y se conserva el ámbito y las fechas existentes al confirmar

#### Scenario: Marcado con páginas no disponibles en Solo Leveling
- **WHEN** una agrupación observada de Solo Leveling tiene todas sus publicaciones con `isUnavailable`, identidad y orden inequívocos y estado local activo
- **THEN** el usuario puede marcarla individualmente e incluirla en un rango del mismo ámbito
