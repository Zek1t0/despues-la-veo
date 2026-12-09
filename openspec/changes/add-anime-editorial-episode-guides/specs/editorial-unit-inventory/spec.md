## ADDED Requirements

### Requirement: Inventario por obra Kitsu
Cada anime guardado elegible con referencia Kitsu válida MUST tener un alcance editorial propio. Cada unidad MUST conservar un UUID durable vinculado a proveedor, obra, espacio de nombres e ID de episodio. El inventario MUST conservar la numeración absoluta y relativa, títulos, sinopsis, thumbnail, duración y fechas cuando estén disponibles y sean válidos. Los campos opcionales ausentes o inválidos MUST quedar desconocidos. Temporadas, secuelas y especiales referenciados como obras propias MUST permanecer independientes.

#### Scenario: Numeración compartida entre obras
- **WHEN** dos obras Kitsu contienen un episodio número 1 o una guía TMDB contiene un ID externo igual
- **THEN** cada unidad conserva su identidad y ámbito, sin temporada sintética ni agrupación por coincidencia

#### Scenario: Registro válido con metadata incompleta
- **WHEN** Kitsu devuelve un ID válido con fecha inválida y sin título
- **THEN** el sistema conserva la unidad y muestra los campos desconocidos sin inventar valores

### Requirement: Descriptor durable de episodio editorial Kitsu
El sistema MUST conservar un descriptor editorial explícito, separado del cursor personal, con número absoluto entero o fraccionario o ausente, número relativo opcional y temporada declarada opcional. MUST conservar identidad y elegibilidad de las decisiones explícitas cuando falte numeración. El descriptor MUST NOT cambiar la validación de coordenadas manuales ni inventar números o grupos.

#### Scenario: Numeración fraccionaria, ausente o repetida
- **WHEN** una obra tiene episodios 2, 2.5, 3 y sin número, o dos unidades con el mismo número
- **THEN** la guía conserva las diferencias y la ausencia, identifica cada unidad por referencia y UUID y permite restaurarla offline

#### Scenario: Referencia ocupada por una unidad histórica
- **WHEN** la descarga encuentra un episodio cuya referencia pertenece a una unidad conservada en la rama histórica
- **THEN** el sistema MUST preservar la unidad y diagnosticar el conflicto sin adoptar, dividir ni duplicar su identidad
- **AND** MUST permitir incorporar otros episodios válidos con cobertura conservadora

### Requirement: Descarga Kitsu acotada y reanudable
El sistema MUST consultar páginas secuenciales y espaciadas de hasta 20 registros, dentro de bloques de hasta cinco GET autorizados explícitamente por el usuario, deduplicar por alcance y validar host, ruta, identidad, avance y coherencia entre páginas. MUST revalidar la continuación ante cambios y separar el progreso de descarga del de consumo. Un bloque válido MUST poder incorporarse como parcial sin duplicar IDs. Un ciclo, identidades repetidas o contradictorias, cambio de ámbito, cancelación, timeout, 429 o fallo intermedio MUST conservar el último inventario consistente, con reintento explícito cuando corresponda.

#### Scenario: Presupuesto agotado con páginas pendientes
- **WHEN** se valida el bloque y quedan páginas por consultar
- **THEN** se guarda como parcial y se ofrece continuar con revalidación

#### Scenario: Continuación contradictoria o fallida
- **WHEN** cambia una página revalidada, se repite un ID o falla una solicitud del bloque
- **THEN** no se agrega ese bloque y se conserva el inventario consistente, indicando reinicio cuando haya contradicción

#### Scenario: Descarga continua con límite o interrupción
- **WHEN** el usuario autoriza una descarga y quedan páginas luego de un bloque válido
- **THEN** la sesión encadena bloques automáticamente mientras haya páginas pendientes y permanezca dentro de sus límites acumulados de solicitudes y duración, revalidando la continuidad de cada bloque
- **AND** si llega al límite, se cancela o falla, conserva los bloques confirmados y ofrece reanudación explícita cuando la continuidad siga siendo válida

### Requirement: Evidencia y disponibilidad editorial Kitsu
El sistema MUST distinguir total declarado, registros conocidos, recorrido paginado, disponibilidad individual, fechas pasadas, previstas y sin confirmar, y progreso personal. MUST mostrar fuente y fecha de consulta, distinguir inventario desconocido, vacío observado, parcial y de recorrido completo, y mantener lectura offline con indicación de antigüedad al vencer a los siete días. MUST conservar fechas futuras explícitas y su procedencia, incluida la próxima fecha informada entre las observaciones vigentes del recorrido correspondiente cuando exista. Una fecha pasada MUST indicar evidencia editorial según fuente y MUST NOT afirmar disponibilidad en streaming. La completitud del recorrido MUST NOT acreditar estreno, habilitar un denominador sin evidencia suficiente ni provocar retiros o cambios de estado. El sistema MUST NOT acreditar automáticamente, inferir periodicidad ni crear registros desde el total declarado.

#### Scenario: Doce declarados y ocho con fecha pasada
- **WHEN** hay doce declarados, ocho registros con fecha pasada y cuatro con fechas futuras informadas
- **THEN** se muestran esos recuentos y la próxima fecha prevista según Kitsu, separados de las marcas personales y de la integridad del recorrido

#### Scenario: Fechas insuficientes
- **WHEN** hay doce declarados y solo ocho fechas pasadas, y el resto carece de fechas o filas
- **THEN** no se atribuye un estreno pendiente confirmado ni se inventan fechas o unidades

#### Scenario: Inventario vacío, desconocido y vencido
- **WHEN** una consulta válida devuelve cero filas, nunca hubo consulta válida o un inventario existente vence
- **THEN** se distingue cero observado de cobertura desconocida y el vencido sigue consultable y operable offline
