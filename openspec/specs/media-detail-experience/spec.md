# media-detail-experience Specification

## Purpose

Ordenar las fichas multimedia para que la identidad y las acciones habituales se encuentren antes de la información secundaria.

## Requirements

### Requirement: Jerarquía de ficha según el origen

La ficha MUST abrir con identidad, título según idioma, tipo, año y género disponibles, portada y backdrop permitido cuando exista. La ficha local MUST destacar un desplegable de estado con guardado existente y foco restaurado, sin editor duplicado, y accesos compartidos a puntuación y colecciones. MUST ofrecer Resumen, Mi registro e Información con encabezado y barra compartida de pestañas, indicador inferior y semántica accesible, conservando borradores al alternar. Resumen MUST presentar el progreso aplicable antes de la sinopsis. Mi registro MUST ofrecer puntuación, notas, etiquetas y colecciones con edición bajo demanda. Información MUST agrupar datos generales, títulos e idiomas y metadata y procedencia según disponibilidad, preservar la atribución por campo y omitir duplicaciones de la sinopsis. Los encabezados MUST reservar margen seguro para acciones de proveedor. El acceso de puntuación MUST mostrar Calificar o el valor personal vigente y abrir el editor existente en una pulsación, con borrador y acciones Guardar y Cancelar de acuerdo con el contrato de puntuación personal. Fijar, actualizar metadata, editar o borrar MUST estar disponibles según origen, contexto y elegibilidad.

#### Scenario: Ficha guardada o manual
- **WHEN** se abre un título local incluso offline
- **THEN** el usuario identifica la obra, consulta estado y marcas aplicables, cambia el estado desde el encabezado y accede al editor de posición desde seguimiento o Mi registro según disponibilidad

#### Scenario: Ficha remota disponible o restringida
- **WHEN** se abre una ficha de proveedor
- **THEN** la acción principal es Guardar o Abrir en Biblioteca según identidad local resuelta y se conservan atribución, acciones propias, avisos, reintento pertinente y retorno a Recomendaciones cuando aplique

#### Scenario: Formato y arte faltante
- **WHEN** se abre una película, un one-shot o literatura sin arte
- **THEN** se presenta un fallback y solo los controles que admite la clasificación. La literatura serializada elegible permite unidades manuales y no presenta cursor

#### Scenario: Seguimiento vacío o sensible
- **WHEN** se abre un título elegible sin inventario o con contenido protegido
- **THEN** hay un único vacío pertinente con acción útil y sin 0/0. La protección se aplica antes de revelar arte o detalles

#### Scenario: Edición personal y alta manual
- **WHEN** se edita un borrador desde la ficha o el formulario manual rediseñado
- **THEN** Guardar confirma los cambios válidos y Cancelar descarta el borrador sin confirmación redundante
- **AND** la posición se integra en su tarjeta sin franja de ancho completo y las acciones quedan alcanzables sobre el inset inferior de Android
- **AND** se conservan las protecciones de operaciones destructivas y cambios incompatibles sobre datos persistidos
