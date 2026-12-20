## ADDED Requirements

### Requirement: Calendario como destino secundario de Actividad
El sistema MUST ofrecer una pantalla independiente Calendario accesible desde Actividad y mediante la ruta /calendario, con retorno contextual a Actividad y retorno funcional si se entra directamente. MUST conservar los tres destinos principales de V4, los aliases existentes y el inicio en Biblioteca. Al abrir una ficha local desde Calendario MUST conservar el contexto de consulta al regresar.

#### Scenario: Recorrido contextual
- **WHEN** se entra al Calendario desde Actividad, se consulta un día y se abre una ficha local
- **THEN** Atrás recupera mes, día y filtros del Calendario y un nuevo retorno recupera Actividad, con los tres destinos principales preservados

#### Scenario: Entrada directa
- **WHEN** se abre /calendario directamente sin historial de navegación
- **THEN** se ofrece un retorno funcional a Actividad sin añadir una pestaña ni iniciar consultas de proveedores
