# granular-episodic-tracking Specification

## Purpose

Registra decisiones personales por unidad serializada y presenta cobertura verificable dentro de un alcance explícito.

## Requirements

### Requirement: Identidad durable de unidades y grupos
El sistema MUST identificar cada unidad y grupo por UUID portable y propietario. Las referencias externas MUST estar acotadas por proveedor, namespace y título externo; las coordenadas editoriales son atributos. El sistema MUST rechazar asociaciones contradictorias entre UUID, referencia y propietario sin fusionar ni reasignar registros. MUST ordenar capítulos por valor decimal exacto y desempatar de forma estable.

#### Scenario: Renumeración
- **WHEN** una referencia fiable conserva identidad pero pasa de E10 a E11 o cambia de grupo
- **THEN** se conserva la unidad y su decisión

#### Scenario: Identidades incompatibles
- **WHEN** UUID y referencia identifican unidades distintas o pertenecen a otros títulos
- **THEN** se omite la asociación y se informa la colisión sin modificar identidades

#### Scenario: Capítulos con huecos
- **WHEN** existen capítulos 15, 12.5 y 12 y los tres están marcados
- **THEN** se leen como 12, 12.5 y 15 y se cuentan exactamente tres unidades sin convertir a flotantes ni crear capítulos intermedios

### Requirement: Decisiones personales explícitas y atómicas
El sistema MUST distinguir ausencia, marcado con fecha civil de consumo opcional y desmarcado explícito sin fecha de consumo. MUST admitir fecha elegida o acción Hoy explícita y mantener reloj y revisión independientes. MUST revalidar propietario, elegibilidad y versiones en transacción; una repetición con resultado idéntico MUST ser idempotente, una edición obsoleta diferente MUST rechazarse y las invalidaciones MUST publicarse tras commit. MUST conservar decisiones al retirar unidades y aplicar cascada al borrar su título.

#### Scenario: Fecha opcional
- **WHEN** se marca sin fecha, se elige Hoy o se corrige una fecha pasada
- **THEN** se registra respectivamente ausencia, día civil local o fecha elegida sin derivarla del timestamp de edición

#### Scenario: Doble pulsación y concurrencia
- **WHEN** se repite una escritura o se intenta guardar un estado diferente con versión anterior
- **THEN** la repetición idéntica no duplica ni cambia reloj y la escritura obsoleta diferente se rechaza

#### Scenario: Offline y reapertura
- **WHEN** se marca o desmarca una unidad local sin conexión y se reabre SQLite
- **THEN** se conserva la decisión y se puede consultar el descriptor sin peticiones remotas

#### Scenario: Migración y cascada
- **WHEN** se migra una base histórica o se elimina un título
- **THEN** la migración conserva filas sin inventar consumo y la eliminación quita únicamente los datos dependientes del título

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

### Requirement: Cobertura delimitada por evidencia
El numerador MUST contar decisiones positivas distintas dentro del denominador acreditado. El denominador MUST contar unidades ordinarias estrenadas de una sola revisión y alcance, o unidades de una lista manual explícita con rótulo de lista. MUST excluir futuros, separar especiales y mostrar las marcas externas al alcance por separado. Alcance vacío, parcial, contradictorio o con pertenencia incierta MUST omitir el porcentaje editorial. La cobertura global MUST exigir evidencia del conjunto completo de alcances requeridos.

#### Scenario: Temporada acreditada
- **WHEN** cuatro de doce unidades elegibles están marcadas
- **THEN** se muestra 4 de 12 y 33 % de esa temporada con su alcance

#### Scenario: Parcial vacío y lista manual
- **WHEN** se consulta una guía incompleta, un alcance vacío o una lista manual
- **THEN** se muestran conteos parciales, ningún porcentaje para el vacío y cobertura rotulada de la lista manual respectivamente

#### Scenario: Nuevos estrenos y marcas externas
- **WHEN** una revisión válida amplía el conjunto estrenado o hay marcas retiradas, especiales o de otra fuente
- **THEN** se recalcula la cobertura sin modificar marcas y las externas se muestran separadas

### Requirement: Interfaz accesible y lecturas acotadas
La ficha MUST ofrecer vista previa y ruta dedicada virtualizada, agrupación opcional, filtros y estados de carga, vacío, error y desactualización. Si se ofrece cuadrícula compacta para episodios numerados, MUST virtualizarla y reutilizar identidades y selección de la lista. MUST NOT crear celdas de unidades inexistentes desde máximos o totales. MUST ocultar sinopsis e imágenes de unidades hasta acción expresa. Biblioteca y Colecciones MUST compartir agregados por lote y no iniciar peticiones editoriales desde tarjetas. Las acciones MUST identificar la unidad y su estado mediante etiquetas accesibles y operar con teclado, lector, temas y fuente ampliada.

La ruta MUST iniciar en cuadrícula para episodios numerados compatibles y en lista para capítulos u otros formatos que requieran más espacio, respetando la vista explícita compatible. MUST mostrar un selector compacto de alcance y ofrecer filtros y acciones de gestión pertinentes. El marcado y desmarcado individual MUST iniciarse desde el menú de unidad y conservar sus confirmaciones. Los controles MUST separar alcance, resumen, presentación, filtros y gestión. Las acciones masivas MUST aparecer en una barra contextual con contador y margen inferior seguro. MUST comunicar el resultado tras commit, conservar la fecha existente cuando corresponda y reservar la elección de fecha para una acción expresa. Pulsar el cuerpo de una unidad elegible MUST alternar solo su selección provisional, sin activar un modo ni escribir. La barra contextual MUST aparecer con selección y ofrecer Marcar, Desmarcar y Limpiar según pertinencia. Las acciones individuales MUST estar en un menú separado dentro de la tarjeta y conservar la selección provisional ajena. MUST conservar confirmaciones obligatorias, disponibilidad, cobertura y vencimiento conforme a los contratos de inventario y selección.

#### Scenario: Escala y accesibilidad
- **WHEN** se navega por listas de 12, 100, 1000 o 5000 unidades en Web o Android
- **THEN** se pagina en orden estable, se monta solo una ventana y se puede operar sin perder foco ni significado

#### Scenario: Corpus de revisión de 5000 unidades
- **WHEN** TEST abre el corpus grande desde su menú o la ruta parametrizada en Web, incluida la variante manga
- **THEN** inicializa y muestra las 5000 unidades solicitadas en una base aislada y mantiene el límite de 200 unidades por rango manual

#### Scenario: Cuadrícula opcional con huecos
- **WHEN** se alterna a una cuadrícula disponible con E1 y E5 y una selección activa
- **THEN** aparecen únicamente unidades reales y se conserva la selección por identidad sin montar todas las celdas de una guía extensa

#### Scenario: Snapshots coherentes
- **WHEN** se confirma una marca y se consultan ficha, Biblioteca y Colecciones
- **THEN** las vistas muestran datos confirmados con lecturas agrupadas y sin peticiones editoriales

#### Scenario: Presentación y alcance inicial
- **WHEN** se abre un título con episodios numerados compatibles o con capítulos
- **THEN** se muestra respectivamente cuadrícula o lista por defecto, respetando la vista explícita compatible y ofreciendo un selector compacto de temporada, volumen, grupo o fuente

#### Scenario: Acción individual y selección provisional
- **WHEN** se pulsa el cuerpo de una unidad elegible o se invoca una acción desde su menú
- **THEN** la acción individual conserva la confirmación vigente. La selección solo cambia el conjunto provisional hasta confirmar. Una unidad anunciada conserva su confirmación obligatoria y las fechas existentes se preservan por defecto cuando corresponda

#### Scenario: Acciones contextuales y cobertura
- **WHEN** se consulta una guía parcial, obsoleta o el inventario manual
- **THEN** se muestran conteos con su alcance y solo se ofrece barra con denominador acreditado o lista manual explícita. Actualizar guía o gestionar unidades, rangos y grupos aparece según la capacidad del alcance

### Requirement: Eliminación de grupos manuales
La gestión MUST confirmar la eliminación de grupos manuales, incluidos los vacíos. MUST validar propietario, revisión y ausencia de referencia editorial, y trasladar en la misma transacción las unidades a Sin grupo preservando IDs, marcas, fechas, cursor y referencias de unidad. Un fallo MUST revertir el cambio completo sin modificar el formato de Backup v11.

#### Scenario: Eliminar un grupo con unidades
- **WHEN** se confirma la eliminación de un grupo manual con unidades
- **THEN** las unidades se conservan en Sin grupo y una revisión obsoleta o fallo impide publicar un cambio parcial

### Requirement: Resumen y detalle de unidades
La ficha y la ruta MUST compartir el resumen de alcance con un único recuento y denominador solo cuando el inventario es explícito o la cobertura está acreditada. MUST omitir la lista de primeras marcas y no deducir consumo del máximo. La lista MUST mostrar títulos y duración disponibles y revelar sinopsis y thumbnails de caché editorial solo por acción explícita según sensibilidad. El menú de unidad MUST ofrecer solo acciones disponibles sin seleccionar la tarjeta.

#### Scenario: Revelación explícita
- **WHEN** se abre una lista con metadata de proveedor
- **THEN** las imágenes y sinopsis permanecen ocultas hasta revelarlas, sin consultas masivas por unidad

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
