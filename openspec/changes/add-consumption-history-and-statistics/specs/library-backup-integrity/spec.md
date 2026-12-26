## ADDED Requirements

### Requirement: Portabilidad de la fecha de finalización
El respaldo v14 MUST incluir el bloque de decisiones de finalización incluso cuando está vacío. Un v14 sin ese bloque MUST rechazarse antes de escribir. El respaldo vigente MUST conservar fechas de finalización y retiros explícitos asociados a la identidad portátil de la obra. Los respaldos v1–v13 MUST seguir siendo importables bajo sus contratos históricos y MUST ignorar campos de finalización añadidos artificialmente. La ausencia del dato MUST tratarse como falta de información. La restauración MUST respetar la resolución habitual de identidad y estado, conservar decisiones locales distintas y comunicar conflictos sin decidir por relojes. MUST ignorar con aviso los registros inválidos, duplicados o sin obra restaurable. Una fecha solo MUST aplicarse a una obra cuyo estado resultante sea Completado.

#### Scenario: Restauración compatible
- **WHEN** se importa un respaldo antiguo que conserva una obra Completada o uno vigente que contiene una fecha válida para una obra Completada sin decisión local
- **THEN** el primero no altera una decisión de fecha vigente y el segundo restaura la fecha en la obra resuelta.

#### Scenario: El respaldo discrepa de una eliminación local
- **WHEN** el respaldo trae una fecha y la obra local conserva un retiro explícito
- **THEN** se mantiene el retiro y se informa el conflicto. Reimportar una decisión idéntica no produce escrituras adicionales.

#### Scenario: Bloque de decisiones obligatorio
- **WHEN** se exporta una biblioteca sin decisiones de finalización o se intenta restaurar un v14 sin el bloque de decisiones
- **THEN** el respaldo exportado incluye el bloque vacío o la importación rechaza el envoltorio antes de escribir, respectivamente.

#### Scenario: Fallo de restauración de una decisión
- **WHEN** falla la escritura de una decisión de finalización y la transacción puede continuar
- **THEN** se revierte esa escritura, se informa el fallo y se conservan las demás decisiones confirmadas.
- **AND** si falla la transacción o su confirmación se revierte la importación completa.

## MODIFIED Requirements

### Requirement: rechazo seguro del archivo completo

El sistema MUST evitar toda modificación persistente cuando la estructura principal del backup sea inválida o su versión no sea un entero admitido entre 1 y 14. La invalidez aislada de Appearance dentro de un v4 cuya biblioteca y pins sean procesables MUST NOT convertir el archivo completo en inválido.

#### Scenario: exportedAt ausente

- **GIVEN** un backup versión 1, 2, 3 o 4 que omite `exportedAt`
- **WHEN** se valida el archivo
- **THEN** la envoltura sigue siendo válida

#### Scenario: exportedAt presente con tipo inválido

- **GIVEN** un backup versión 1, 2, 3 o 4 cuyo `exportedAt` presente no es un `string`
- **WHEN** se valida el archivo
- **THEN** se rechaza el archivo completo
- **AND** no se modifica la biblioteca, pins ni Appearance

#### Scenario: JSON inválido

- **GIVEN** un archivo que no contiene JSON válido
- **WHEN** el usuario intenta importarlo
- **THEN** no se modifica la biblioteca, pins ni Appearance
- **AND** se muestra un error comprensible

#### Scenario: versión no soportada

- **GIVEN** un backup cuya versión no es un entero admitido entre 1 y 14
- **WHEN** el usuario intenta importarlo
- **THEN** no se modifica la biblioteca, pins ni Appearance
- **AND** se informa que las versiones compatibles son v1–v14

#### Scenario: corrupción estructural v3 o v4

- **GIVEN** una envoltura v3 o v4 sin arrays `items` o `pins`
- **WHEN** se valida el archivo
- **THEN** se rechaza el archivo completo antes de escribir
- **AND** no se modifica la biblioteca, pins ni Appearance

#### Scenario: Appearance v4 incompatible no invalida biblioteca

- **GIVEN** un backup v4 con arrays procesables y una Appearance inválida o desconocida
- **WHEN** se valida el archivo
- **THEN** items y pins continúan elegibles para restauración
- **AND** Appearance se marca como no aplicable

### Requirement: Backup v9 exporta organización desde su primera persistencia
El contrato histórico v9 MUST incluir colecciones, membresías y recomendaciones, aun vacías, descartadas o con contenido filtrado. MUST conservar IDs estables, datos opcionales, captura original, estados, vínculos y timestamps; los títulos y todos los datos portables v8 MUST conservar sus contratos independientes. El formato histórico v10 conserva la organización y agrega progreso manual. La exportación vigente v14 MUST conservar ambos y agregar los datos granulares. MUST obtener una instantánea coherente sin credenciales, binarios, estados de red ni preferencias locales de browsing. La sección de recomendaciones MUST ser opcional para aceptar archivos v9 anteriores que no incluían Inbox; ausencia y lista vacía MUST significar ninguna aportación, nunca borrado. MUST permitir exportar e importar todos esos datos persistidos; una versión de la aplicación que todavía no soporte una sección de recomendaciones no vacía MUST rechazarla antes de escribir, sin descartarla silenciosamente.

#### Scenario: Exportar cada entrega
- **WHEN** se exportan una colección vacía, otra poblada y recomendaciones en los tres estados desde la versión actual
- **THEN** el archivo declara v14 y contiene toda la organización, progreso manual, los bloques obligatorios y los datos portables previos, sin omitir datos persistidos

#### Scenario: Filtrado o captura sin vínculo
- **WHEN** se exporta con contenido sensible oculto y recomendaciones Pendientes
- **THEN** se incluyen registros y membresías ocultos y contexto de las recomendaciones sin fabricar títulos ni arte descargado

### Requirement: Backup v10 transporta progreso completo y mantiene historia
El formato histórico v10 y la exportación vigente v14 MUST incluir la sección de progreso aun vacía, con referencia al item del archivo, variante, posición validada o restablecimiento explícito y timestamp propio. MUST incluir títulos filtrados y no perder decimales textuales, resets ni posiciones incompatibles conservadas. MUST conservar todos los datos portables v9. MUST aceptar v1–v9 bajo sus parsers/reglas históricas sin dar autoridad a campos de progreso añadidos a esas versiones; ausencia o lista vacía MUST NOT borrar progreso local. MUST rechazar JSON, versión o envoltorio inválido antes de escribir; registros inválidos MUST reportarse y aislarse sin afectar otros válidos.

#### Scenario: Bloque vacío obligatorio
- **WHEN** se exporta v14 sin datos granulares o se intenta importar un v11 histórico sin su bloque granular obligatorio
- **THEN** se exporta el bloque granular vacío o se rechaza el archivo histórico inválido antes de escribir, respectivamente

#### Scenario: Round trip offline completo
- **WHEN** se exportan manuales, títulos multirreferenciados, decimales y resets y se restaura sin conexión
- **THEN** se conservan identidades, progreso y relojes, organización, metadata, pins, actividad y preferencias portables

#### Scenario: Historia sin autoridad nueva
- **WHEN** se importa v1–v9 con o sin campos de progreso añadidos
- **THEN** se procesa solo su contrato histórico y no se modifica ni borra progreso local

### Requirement: Backup v11 portable sin evidencia reconstruida
La exportación vigente MUST declarar v14 como único formato vigente y conservar el contrato portable v10 y los grupos, unidades, referencias, descriptor mínimo, retiro y decisiones explícitas con fecha opcional y reloj. MUST incorporar la variante editorial episódica de v12 y la variante de capítulos de v13. Los descriptores entrantes MUST NOT acreditar una guía por sí solos. El bloque granular MUST existir incluso vacío en v11, v12, v13 y v14. El sistema MUST NOT exportar un formato histórico como vigente ni omitir unidades o decisiones persistidas. MUST excluir binarios, credenciales, evidencia de caché y preferencias de navegación. Los parsers v1–v13 MUST preservar su interpretación histórica. Los parsers v1–v10 MUST NOT dar autoridad a campos granulares añadidos artificialmente. Un v11, v12, v13 o v14 sin bloque granular obligatorio es un envoltorio inválido. Una versión no admitida MUST rechazarse antes de escribir.

#### Scenario: Ausencia histórica
- **WHEN** se restaura v10 o anterior sobre una base con unidades y decisiones, con o sin campos granulares artificiales
- **THEN** no se crean ni borran unidades o decisiones y posición manual sigue su contrato histórico

#### Scenario: Bloque vacío obligatorio
- **WHEN** se exporta sin datos granulares o se intenta importar v11, v12, v13 o v14 sin el bloque obligatorio
- **THEN** se exporta el bloque vacío en v14 o se rechaza el archivo inválido antes de escribir, respectivamente

#### Scenario: Round trip
- **WHEN** se exporta v14 y se importa sobre bases TEST vacía y poblada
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
- **THEN** la exportación v14 MUST conservarla en la rama histórica con coordenada, UUID, propietario efectivo, grupo, rótulo, referencias, retiro, decisiones, fechas y relojes conforme a las reglas de merge
- **AND** MUST conservar la rama al reimportarla sin activar la unidad como episodio de la guía
