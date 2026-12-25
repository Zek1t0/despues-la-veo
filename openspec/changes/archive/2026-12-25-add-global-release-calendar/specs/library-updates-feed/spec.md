## ADDED Requirements

### Requirement: Resumen editorial en Actividad
Actividad MUST ofrecer un acceso al Calendario y un resumen compacto de hasta tres próximos eventos conocidos desde el día local actual, con estados pendientes y en curso por defecto y orden cronológico determinista. MUST reutilizar la semántica, identidad, agrupación y vigencia del calendario y abrir la ficha local desde cada evento. MUST conservar sus revisiones, historial, filtros, paginación y límites propios. Los lanzamientos proyectados MUST NOT registrarse como entradas del historial ni disparar consultas remotas.

#### Scenario: Actividad con próximos lanzamientos
- **WHEN** existen más de tres próximos eventos locales y también entradas de historial
- **THEN** se muestran hasta tres eventos agrupados según el calendario, con acceso a Calendario y fichas locales, y se conserva íntegro el historial

#### Scenario: Sin próximos eventos
- **WHEN** no existen próximos lanzamientos conocidos o la cobertura es incompleta
- **THEN** permanece disponible el acceso a Calendario con un estado local comprensible que no implica ausencia de nuevos lanzamientos en las fuentes
