## MODIFIED Requirements

### Requirement: edición concentrada y presentación pasiva
El sistema MUST permitir editar la puntuación solamente desde el detalle completo, MUST mostrarla pasivamente en las apariencias Detalle y Mosaico de Biblioteca y de una etiqueta abierta, y MUST excluir edición o presentación de Search y de los collages de Etiquetas.

#### Scenario: edición desde detalle completo
- **WHEN** el usuario abre el detalle completo de un título
- **THEN** puede ver la puntuación confirmada y abrir el editor en una pulsación desde Calificar o la puntuación actual

#### Scenario: filas Detalle de Biblioteca y Etiquetas
- **WHEN** el título aparece en la apariencia Detalle de Biblioteca o de una etiqueta abierta
- **THEN** la puntuación personal se muestra como información pasiva y diferenciada de TMDB
- **AND** la fila no incorpora un control anidado de edición

#### Scenario: Mosaico de Biblioteca y etiqueta abierta
- **WHEN** un título calificado aparece en el Mosaico de Biblioteca o de una etiqueta abierta
- **THEN** la puntuación personal se muestra mediante la misma presentación pasiva
- **AND** no se agrega un control de rating independiente

#### Scenario: Search permanece sin puntuación personal
- **WHEN** un título aparece en la apariencia Detalle o Mosaico de Search
- **THEN** no se muestra su puntuación personal ni un control de puntuación personal

#### Scenario: collage de Etiquetas permanece sin puntuación personal
- **WHEN** un título aporta una imagen o placeholder a un collage de Etiquetas
- **THEN** el collage no muestra su puntuación personal ni reserva espacio para ella

### Requirement: el editor es accesible y responsive
El sistema MUST ofrecer ajuste exacto en todo el rango sin presentar 91 botones, MUST anunciar el valor confirmado y el borrador, MUST ofrecer Guardar y Cancelar, MUST ofrecer acciones claramente etiquetadas para incrementar, disminuir y quitar, y MUST ser operable con teclado web y targets táctiles razonables.

#### Scenario: interacción accesible
- **WHEN** una persona navega el editor mediante lector de pantalla, teclado o tacto
- **THEN** puede distinguir el valor confirmado del borrador, ajustar este último en pasos de `0.1`, quitar la puntuación del borrador y confirmar o cancelar

#### Scenario: ancho reducido y web
- **WHEN** el editor se usa en un móvil angosto o en web
- **THEN** mantiene legibles el valor, los controles y sus estados sin rediseñar la pantalla completa

#### Scenario: apertura y cancelación sin escritura
- **WHEN** el usuario pulsa Calificar o la puntuación actual
- **THEN** se abre directamente el editor con la puntuación previa o una propuesta de `7.0` si no tenía valor
- **AND** abrir, ajustar o cancelar no escribe ni cambia el reloj del título

### Requirement: cambios rápidos convergen a la última intención
El sistema MUST aplicar los ajustes y el retiro de puntuación al borrador. MUST persistir únicamente al accionar Guardar con un cambio válido. Cancelar MUST descartar el borrador, conservar el valor persistido y su `updatedAt`, y devolver la sección y el foco de origen. Un fallo MUST recuperar el último valor confirmado, conservar el borrador para reintentar y comunicar el error. Las escrituras confirmadas MUST serializarse, converger a la última intención y conservar el orden lógico de sus `updatedAt`.

#### Scenario: secuencia rápida
- **WHEN** el usuario ajusta el borrador varias veces y elige quitar la puntuación antes de pulsar Guardar
- **THEN** los ajustes previos no escriben y Guardar confirma únicamente el valor final del borrador, `null`
- **AND** el storage final coincide con la última intención confirmada

#### Scenario: falla una intención superada
- **WHEN** falla una escritura que ya fue reemplazada por una intención posterior
- **THEN** esa falla no restaura un valor obsoleto sobre la intención más reciente

#### Scenario: falla la última intención
- **WHEN** falla la última escritura relevante
- **THEN** la UI vuelve al último valor confirmado y comunica el error
