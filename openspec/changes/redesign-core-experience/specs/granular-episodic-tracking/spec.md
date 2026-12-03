## MODIFIED Requirements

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

## ADDED Requirements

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
