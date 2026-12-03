## MODIFIED Requirements

### Requirement: Ficha y resúmenes accesibles coherentes
La ficha local MUST permitir acceder a «Mi progreso» en la ruta dedicada de seguimiento cuando exista, o en Mi registro cuando no exista, incluso para posiciones históricas incompatibles, con posición destacada y separada de las marcas, esquema comprensible y acceso a registrar/editar, suma elegible y restablecer bajo demanda. MUST distinguir carga, nunca registrado, restablecido, incompatibilidad y fallo recuperable; una lectura fallida MUST NOT mostrarse como ausencia confirmada. Biblioteca MUST mostrar una línea en Detalle y texto discreto en Mosaico sin superponer póster, rating o estado; miembros de Colecciones MUST reutilizar esa representación del mismo título sin copia. Biblioteca y Colecciones MUST omitir únicamente el valor del cursor si no hay una posición aplicable. Una posición histórica incompatible MUST conservarse con explicación en ficha y su resumen MUST identificar la incompatibilidad cuando corresponda, sin presentarla como avance aplicable. Las marcas granulares MUST seguir visibles según sus reglas vigentes incluso con cursor ausente, restablecido o incompatible. Ambas representaciones MUST usar lecturas agrupadas e independientes y conservar filtros sensibles y retornos según la navegación principal vigente. Web/Android MUST permitir 320 px, fuente 200 %, scroll, teclado, foco visible y lectores de pantalla con acciones nombradas y resultado anunciado. Las superficies montadas MUST actualizarse solo tras commit, sin perder borradores ni mostrar resultados obsoletos.

#### Scenario: Cambio visible en varias superficies
- **WHEN** se confirma una corrección en ficha
- **THEN** Biblioteca y Colecciones muestran la misma posición confirmada sin modificar membresías ni exigir reiniciar

#### Scenario: Accesibilidad y carga fallida
- **WHEN** se usa tema claro/oscuro con pantalla estrecha y fuente ampliada o falla la lectura
- **THEN** se puede operar con teclado/lector sin solapamientos y se ofrece reintentar conservando el último dato confirmado

#### Scenario: Combinaciones independientes en Biblioteca y Colecciones
- **WHEN** se consulta un título con solo cursor aplicable, solo marcas, ambos, o ninguno
- **THEN** se muestra respectivamente el cursor, las marcas, ambos con etiquetas independientes, o ningún resumen de progreso
- **AND** un cursor restablecido deja visibles las marcas existentes y los recuentos y etiquetas accesibles coinciden entre superficies

#### Scenario: Cursor incompatible con marcas
- **WHEN** un título conserva una posición incompatible y tiene unidades marcadas
- **THEN** se muestran las marcas con su propia etiqueta y la ficha conserva la posición histórica con su explicación de incompatibilidad

### Requirement: Numeración explícita validada
El sistema MUST admitir episodio continuo, temporada/episodio, capítulo decimal y posición especial textual. MUST exigir una selección inicial explícita del esquema y tratar los cambios de esquema como modificaciones del borrador sin conversión automática. Guardar MUST confirmar la nueva posición sin pasos intermedios. Cancelar MUST descartar el borrador y conservar la posición persistida. Episodios MUST admitir enteros 0–999999; temporadas enteros 0–9999. Capítulos MUST admitir 0–999999.999999 con hasta seis decimales, aceptar coma o punto en el formulario y conservar representación textual canónica sin ceros iniciales o finales innecesarios; el contrato portable MUST exigir esa representación canónica. MUST rechazar negativos, exponentes, separadores de miles, NaN, Infinity, precisión excedida, componentes ausentes y campos incompatibles. Especial MUST exigir 1–120 puntos de código Unicode después de trim, sin saltos de línea ni caracteres de control. Cero MUST representar una posición y no ausencia.

#### Scenario: Decimal exacto
- **WHEN** se ingresa 042,500 y se guarda
- **THEN** se conserva el capítulo como texto canónico 42.5 y se recupera sin redondeo

#### Scenario: Límites inválidos
- **WHEN** se ingresa 1000000, 1.0000001, 1e3 o un especial vacío
- **THEN** se informa el error sin modificar el progreso confirmado ni perder el borrador

#### Scenario: Cambio de esquema
- **WHEN** se cambia de temporada 2 episodio 8 a episodio continuo
- **THEN** el usuario introduce la nueva posición sin equivalencia automática, puede cancelar sin escrituras y solo Guardar confirma la nueva posición
