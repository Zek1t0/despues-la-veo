## ADDED Requirements

### Requirement: Seguimiento Kitsu independiente en Episodios
El sistema MUST integrar Guía Kitsu y Tu lista en el resumen y la ruta de Episodios existentes, con recuentos independientes, Lista y Cuadrícula, filtros, tarjetas, menús, selección provisional y barra contextual. MUST permitir operaciones individuales y múltiples con los contratos de revisión, confirmación, concurrencia, atomicidad y fechas vigentes. Obtener, actualizar o restaurar la guía MUST preservar unidades manuales, grupos, marcas y fechas existentes, cursor, estado e identidad del título, bajo las reglas explícitas de merge de backup. MUST NOT asociar unidades manuales y editoriales. Los controles TMDB MUST conservar su comportamiento. La guía Kitsu MUST presentar la obra sin selector de temporada sintética.

#### Scenario: Actualización con selección provisional
- **WHEN** cambia la revisión de la guía antes de confirmar una operación
- **THEN** se invalida la confirmación obsoleta y no se mutan decisiones

#### Scenario: Alternancia entre fuentes
- **WHEN** la misma numeración está en Tu lista y en Guía Kitsu
- **THEN** cambiar de fuente conserva los recuentos, los UUID, las marcas y el cursor de cada ámbito aplicable

### Requirement: Revelación accesible de detalles Kitsu
La guía MUST respetar preferencias sensibles y contratos de spoilers y accesibilidad. MUST revelar imágenes y sinopsis solo por acción expresa permitida. MUST omitir solicitudes al thumbnail hasta que se cumplan revelación, sensibilidad y política de arte.

#### Scenario: Tarjeta cerrada o revelación impedida
- **WHEN** la tarjeta está cerrada o la preferencia sensible o el permiso de arte impiden mostrar la imagen
- **THEN** no se solicita el thumbnail y los controles aplicables conservan accesibilidad

### Requirement: Búsqueda local de unidades granulares
Los inventarios elegibles Kitsu, TMDB y manuales MUST permitir buscar episodios y capítulos por numeración válida, incluida la alternativa aplicable, y título disponible. La búsqueda MUST abarcar el ámbito local completo, respetar identidad, fuente, temporada o grupo y filtros activos, y MUST NOT iniciar solicitudes remotas.

#### Scenario: Coincidencia fuera de la página visible
- **WHEN** una unidad de otra página coincide con la numeración alternativa o el título
- **THEN** aparece en los resultados locales del mismo ámbito y se excluyen coincidencias de otros ámbitos

#### Scenario: Guía incompleta sin coincidencias
- **WHEN** una búsqueda no tiene coincidencias en una guía parcial
- **THEN** se informa la ausencia de resultados locales y, por separado, la cobertura incompleta

### Requirement: Páginas locales navegables
La vista granular MUST ofrecer anterior, siguiente y edición directa del número de página válido, con total calculado sobre el inventario local según búsqueda y filtros vigentes. MUST conservar virtualización y usar lecturas acotadas, sin cargar todo el inventario para saltar ni solicitar páginas del proveedor.

El ámbito Kitsu MUST ordenar por número absoluto ascendente, con episodios sin número al final y UUID como desempate. Búsqueda, ventanas y restauración MUST compartir ese orden. La búsqueda por número MUST reconocer valores fraccionarios y numeración relativa sin alterar el orden.

#### Scenario: Salto en un inventario extenso filtrado
- **WHEN** se ingresa una página válida para la vista filtrada
- **THEN** se muestra esa página y el total local aplicable, con lecturas acotadas
- **AND** una entrada fuera del rango conserva la página y muestra el error

### Requirement: Posición de navegación local recuperable
La vista MUST recordar la posición por título y ámbito y restaurarla al volver y después de reiniciar. MUST preferir el ancla por identidad durable y usar como alternativa una página válida, ajustada a los resultados actuales. La preferencia MUST permanecer local, excluida del backup y sin modificar cursor personal, marcas ni esquema SQLite.

#### Scenario: Cambio de orden o desaparición del ancla
- **WHEN** se vuelve a Episodios tras reordenar el inventario o retirar el ancla de la vista
- **THEN** se abre la página actual de la unidad si está disponible, o la página guardada ajustada al rango

### Requirement: Marcado inclusivo hasta la unidad seleccionada
Con exactamente una unidad elegible seleccionada, el sistema MUST ofrecer Marcar hasta aquí y resolver por orden canónico todas las unidades existentes elegibles desde el inicio del ámbito hasta la seleccionada, inclusive. MUST abarcar otras páginas, preservar los límites de fuente, temporada y grupo y dejar intactas las unidades posteriores. Antes de confirmar, MUST mostrar el ámbito, el total real de cambios, las unidades afectadas fuera de la vista y la advertencia de cobertura parcial cuando corresponda. MUST conservar fechas de unidades ya marcadas, excluir retiradas, confirmar episodios futuros y aplicar los contratos vigentes de revisión, concurrencia y atomicidad por lote. MUST NOT crear unidades ni extender el intervalo a otro ámbito.

#### Scenario: Selección en otra página con cobertura parcial
- **WHEN** se selecciona una unidad y se solicita marcar hasta ella en una guía parcial
- **THEN** la vista previa incluye unidades elegibles conocidas aunque estén fuera de la página o de la búsqueda, indica alcance y parcialidad y exige confirmación antes de mutar

#### Scenario: Episodio Kitsu sin número absoluto
- **WHEN** la unidad seleccionada carece de número absoluto, aunque tenga número relativo
- **THEN** conserva el marcado y desmarcado explícitos, pero no puede definir un extremo de Marcar hasta aquí ni incluirse en el intervalo de otro episodio

#### Scenario: Revisión obsoleta o lote fallido
- **WHEN** cambia la revisión antes de confirmar un lote o falla su escritura
- **THEN** ese lote no aplica cambios y se informa el resultado de cualquier lote confirmado previamente
