# consumption-history-and-statistics Specification

## Purpose

Permitir consultar el consumo personal registrado y entender qué parte cuenta con fecha, separando finalizaciones de obras y marcas de unidades.

## Requirements

### Requirement: Fecha personal de finalización
Al pasar a Completado, la aplicación MUST ofrecer omitir la fecha, elegir Hoy o indicar un día civil válido hasta el día local actual. La ficha completada MUST permitir añadir, corregir y quitar la fecha. Confirmar la transición con fecha MUST guardar conjuntamente estado y fecha. Las obras ya completadas MUST conservarse sin fecha cuando se desconoce. Salir de Completado MUST retirar la fecha con aviso en el flujo interactivo y volver a Completado MUST permitir indicar una fecha nueva. Borrar la obra MUST eliminar el dato asociado.

#### Scenario: Completar y corregir
- **WHEN** se completa una obra sin fecha y luego se elige una fecha válida desde la ficha
- **THEN** primero figura en Sin fecha y luego en el día elegido. Una fecha inexistente o futura se rechaza sin alterar los datos guardados.

#### Scenario: Salir de Completado
- **WHEN** se cambia de estado una obra completada con fecha y después se vuelve a completar omitiendo la fecha
- **THEN** la finalización vuelve a figurar en Sin fecha y la fecha anterior sigue retirada.

### Requirement: Historial de consumo registrado
El historial MUST funcionar offline y paginar en orden estable agrupado por fecha civil descendente. MUST ofrecer un apartado independiente Sin fecha y distinguir finalizaciones de obras actualmente completadas y decisiones granulares positivas vigentes, incluidas las de unidades retiradas rotuladas como tales. MUST mostrar la procedencia de las marcas, conservar identidades UUID distintas y excluir decisiones negativas. MUST actualizarse al corregir, quitar o restaurar datos. Las fechas MUST proceder exclusivamente de las fechas de consumo o finalización registradas, sin inferencias desde metadatos, actividad, posición manual, importaciones o relojes de modificación.

#### Scenario: Dos fuentes y una marca retirada
- **WHEN** una unidad manual y una editorial tienen el mismo número y día y una conserva su marca tras retirarse
- **THEN** ambas se muestran con sus fuentes y la retirada se identifica. Si el día cruza una página, la navegación conserva cada fila una sola vez.

#### Scenario: Biblioteca histórica incompleta
- **WHEN** una obra completada sin fecha tiene posición manual y una unidad marcada sin fecha
- **THEN** la finalización y la marca aparecen por separado en Sin fecha y la posición no crea filas.

### Requirement: Estadísticas y filtros de consumo
Historial y Estadísticas MUST admitir filtros por categoría, obra y fuente de registro. La categoría MUST priorizar la familia anime, manga, manhwa o manhua sobre el formato. Estadísticas MUST ofrecer mes, año y totalidad y mostrar por separado finalizaciones y marcas de episodios, capítulos y especiales. Mes y año MUST contar únicamente fechas en su intervalo civil. Totalidad MUST incluir las marcas y finalizaciones sin fecha y mostrar su subtotal explícito. Los recuentos de marcas MUST respetar la identidad de las decisiones y no equipararse a finalizaciones. La vista MUST distinguir ausencia de registros y error de lectura.

#### Scenario: Película de anime y un capítulo sin fecha
- **WHEN** una película de anime se finaliza con fecha y hay un capítulo marcado sin fecha
- **THEN** la película cuenta en Anime y en finalizaciones del período correspondiente. El capítulo cuenta como marca sin fecha en Totalidad y no incrementa ningún mes o año.

#### Scenario: Filtro por fuente
- **WHEN** se selecciona una guía editorial
- **THEN** se muestran y cuentan únicamente marcas procedentes de esa guía. Las finalizaciones tienen procedencia personal y pueden consultarse mediante su propio filtro.
