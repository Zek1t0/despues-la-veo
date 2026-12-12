## MODIFIED Requirements

### Requirement: Selección múltiple cerrada
Las marcas y desmarcas masivas MUST confirmar el conjunto exacto de IDs, revisión aplicable y exclusiones. El preset de temporada MUST limitarse a estrenados ordinarios conocidos, etiquetados como selección parcial cuando corresponda. La selección explícita puede incluir especiales y, para marcar futuros, MUST informar los episodios anunciados de forma resumida antes de la autorización. MUST revalidar conjunto, alcance, elegibilidad y versiones y obtener una sola autorización explícita. MUST ejecutar automáticamente particiones secuenciales y atómicas de hasta 500 IDs, comunicar el progreso y detenerse ante fallos o revisiones externas, informando cuántos cambios quedan aplicados y pendientes. La autorización de futuros MUST vincular ID y fecha.

#### Scenario: Selección cambiada
- **WHEN** cambia el inventario o una versión desde la confirmación
- **THEN** se exige revisar el conjunto de nuevo y se conservan exclusivamente las particiones ya confirmadas

#### Scenario: Más de 500 IDs
- **WHEN** se seleccionan 501 IDs y falla la segunda partición automática
- **THEN** la interfaz identifica el resultado parcial y conserva el resultado confirmado de la primera sin atribuir atomicidad a toda la selección

#### Scenario: Fallo intermedio
- **WHEN** falla una escritura en un lote de desmarcados
- **THEN** se revierte todo el lote y no se invalidan snapshots

#### Scenario: Desmarcado múltiple
- **WHEN** se aplica un lote válido de desmarcados
- **THEN** las selecciones marcadas se convierten en decisiones negativas durables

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
La vista granular MUST ofrecer anterior, siguiente y edición directa del número de página válido, con total calculado sobre el inventario local según búsqueda y filtros vigentes. MUST indicar el trabajo en curso al buscar, saltar, restaurar posición, descargar o actualizar. MUST agrupar los controles de página en una barra adaptable y ocultarlos con cero o una página. El indicador MUST entrar en edición numérica explícita, con confirmación o cancelación. MUST conservar virtualización y usar lecturas acotadas, sin cargar todo el inventario para saltar ni solicitar páginas del proveedor.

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
Con exactamente una unidad elegible seleccionada, el sistema MUST ofrecer Marcar hasta aquí y resolver por orden canónico todas las unidades existentes elegibles desde el inicio del ámbito hasta la seleccionada, inclusive. MUST abarcar otras páginas, preservar los límites de fuente, temporada y grupo y dejar intactas las unidades posteriores. Con dos extremos elegibles, MUST ofrecer Seleccionar rango en el ámbito compatible, ordenar ambos límites canónicamente y ampliar exclusivamente la selección provisional, incluso con límites en páginas distintas. Marcar, desmarcar, editar fechas y limpiar son acciones posteriores. No se ofrece confirmar marcado con cero cambios. En Tu lista los extremos MUST pertenecer al mismo grupo. Marcar hasta aquí MUST ocultarse si el extremo ya está marcado y el intervalo carece de cambios pendientes. Antes de confirmar, MUST mostrar el ámbito, el total real de cambios, una advertencia breve de cobertura parcial cuando corresponda. MUST conservar fechas de unidades ya marcadas, excluir retiradas, confirmar episodios futuros y aplicar los contratos vigentes de revisión, concurrencia y atomicidad por lote. MUST NOT crear unidades ni extender el intervalo a otro ámbito.

#### Scenario: Selección en otra página con cobertura parcial
- **WHEN** se selecciona una unidad y se solicita marcar hasta ella en una guía parcial
- **THEN** la vista previa incluye unidades elegibles conocidas aunque estén fuera de la página o de la búsqueda, indica alcance y parcialidad y exige confirmación antes de mutar

#### Scenario: Episodio Kitsu sin número absoluto
- **WHEN** la unidad seleccionada carece de número absoluto, aunque tenga número relativo
- **THEN** conserva el marcado y desmarcado explícitos, pero no puede definir un extremo de Marcar hasta aquí ni incluirse en el intervalo de otro episodio

#### Scenario: Revisión obsoleta o lote fallido
- **WHEN** cambia la revisión antes de ejecutar una partición o falla su escritura
- **THEN** ese lote no aplica cambios y se informa el resultado de cualquier lote confirmado previamente

#### Scenario: Dos límites y episodios anunciados
- **WHEN** se seleccionan dos extremos en orden inverso y el rango incluye episodios anunciados
- **THEN** la selección provisional abarca ambos extremos y las unidades elegibles intermedias y deja intacto el progreso; si luego se pide marcar, la barra inferior resume los cambios y las fechas futuras antes de una única autorización

### Requirement: Desmarcado de un inventario elegible
Desmarcar todos MUST congelar marcas elegibles con IDs y revisión en la fuente, temporada o grupo actual, independientemente de búsqueda, filtro y ventana. MUST informar alcance, cantidad y retiro de fechas de consumo en una única confirmación inferior. MUST preservar cursor, unidades, marcas ajenas y navegación y excluir unidades retiradas e históricas ambiguas.

#### Scenario: Desmarcado fuera de la vista
- **WHEN** el usuario autoriza Desmarcar todos con una búsqueda activa
- **THEN** se desmarcan también las coincidencias elegibles del mismo alcance que quedaron fuera de la búsqueda

### Requirement: Composición de Episodios según V4
La pantalla MUST adoptar la composición responsive de V4 con resumen completo, cursor independiente, detalles expandibles, controles de guía y seguimiento. La ficha MUST mostrar exclusivamente la proyección del último ámbito válido por obra y abrir exactamente ese ámbito. La preferencia MUST conservar fuente, referencia calificada y temporada o grupo aplicable. MUST usar Tu lista como fallback determinista. El cursor compacto MUST conservar edición y restablecimiento explícito. MUST distinguir recuentos por fuente, marcar claramente los avances sobre unidades conocidas y reservar la finalización para denominadores acreditados. El inventario MUST desplazarse en una región interna adaptativa dentro de una página exterior continua que incluye el resumen completo, las herramientas y el paginador. En Lista y Mosaico, el área de interacción y el indicador de desplazamiento interno MUST ajustarse a los límites visibles del inventario. Los gestos en los márgenes, herramientas y paginador MUST desplazar la página exterior, con transición a esta al alcanzar un extremo del inventario. Seleccionar unidades MUST preservar la altura del resumen. El foco y la posición MUST conservarse según los contratos de navegación. Las acciones MUST respetar áreas seguras y teclado.

#### Scenario: Operación sin salto de posición
- **WHEN** se marca una unidad, se cambia la selección o se actualiza una guía visible
- **THEN** se conserva el ancla y el foco mientras la unidad siga disponible, o se usa una alternativa válida, y se anuncia el resultado

### Requirement: Composición de tarjetas granulares
Las tarjetas MUST separar encabezado numérico, título, duración y decisión, y fecha editorial cuando corresponda. El mosaico MUST ajustarse al ancho y escala de fuente, mantener altura uniforme y ofrecer acceso al título completo y conservar la revelación explícita.

#### Scenario: Título largo con metadata editorial
- **WHEN** una tarjeta se muestra en Cuadrícula con un título largo
- **THEN** el título tiene jerarquía secundaria y puede consultarse completo sin disparar solicitudes de imágenes
