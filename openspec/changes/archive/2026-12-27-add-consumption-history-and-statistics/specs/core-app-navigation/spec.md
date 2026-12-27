## ADDED Requirements

### Requirement: Historial y Estadísticas como destino secundario de Actividad
La aplicación MUST ofrecer Historial y estadísticas desde Actividad como pantalla secundaria V4 con selector Historial y Estadísticas. MUST mantener Biblioteca, Buscar y Actividad como los tres destinos principales. Al abrir una ficha local desde el historial y regresar MUST recuperar la vista, el período, los filtros y el ancla aplicable. El acceso directo MUST ofrecer retorno funcional a Actividad.

#### Scenario: Consulta y regreso
- **WHEN** se abre Historial desde Actividad, se filtra por obra y se consulta su ficha
- **THEN** Atrás recupera la consulta y un segundo retorno recupera Actividad.
