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
