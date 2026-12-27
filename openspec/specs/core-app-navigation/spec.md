# core-app-navigation Specification

## Purpose

Permitir entrar rápidamente a la biblioteca local y navegar entre exploración, actividad y organización con retornos predecibles.

## Requirements

### Requirement: Biblioteca es la entrada y la barra tiene tres destinos

La app MUST iniciar en Biblioteca y la barra MUST mostrar Biblioteca, Buscar y Actividad. Ajustes MUST poder abrirse mediante icono nombrado en el encabezado. Biblioteca MUST dar acceso a Colecciones, Etiquetas, Recomendaciones, alta manual y selector local. Los destinos deben usar nomenclatura consistente y conservar rutas entrantes y contexto de retorno aplicable. Biblioteca y Actividad MUST usar /biblioteca y /actividad. Los alias /libreria y /actualizaciones MUST reemplazarse conservando parámetros y sin añadir pestañas. Alta manual MUST ofrecer retorno por flecha preservando el origen y sus criterios.

#### Scenario: Inicio y organización
- **WHEN** se abre la aplicación y se entra a Etiquetas o Recomendaciones
- **THEN** Biblioteca aparece primero, la barra conserva tres destinos y se puede regresar al origen

#### Scenario: Ruta entrante y retorno contextual
- **WHEN** se abre un enlace existente a Ajustes, Etiquetas, Organizar o una ficha y se usa Atrás
- **THEN** la ruta sigue resolviendo y se conserva el origen cuando existe o un regreso funcional a Biblioteca cuando se entra directamente

### Requirement: Calendario como destino secundario de Actividad
El sistema MUST ofrecer una pantalla independiente Calendario accesible desde Actividad y mediante la ruta /calendario, con retorno contextual a Actividad y retorno funcional si se entra directamente. MUST conservar los tres destinos principales de V4, los aliases existentes y el inicio en Biblioteca. Al abrir una ficha local desde Calendario MUST conservar el contexto de consulta al regresar.

#### Scenario: Recorrido contextual
- **WHEN** se entra al Calendario desde Actividad, se consulta un día y se abre una ficha local
- **THEN** Atrás recupera mes, día y filtros del Calendario y un nuevo retorno recupera Actividad, con los tres destinos principales preservados

#### Scenario: Entrada directa
- **WHEN** se abre /calendario directamente sin historial de navegación
- **THEN** se ofrece un retorno funcional a Actividad sin añadir una pestaña ni iniciar consultas de proveedores

### Requirement: Historial y Estadísticas como destino secundario de Actividad
La aplicación MUST ofrecer Historial y estadísticas desde Actividad como pantalla secundaria V4 con selector Historial y Estadísticas. MUST mantener Biblioteca, Buscar y Actividad como los tres destinos principales. Al abrir una ficha local desde el historial y regresar MUST recuperar la vista, el período, los filtros y el ancla aplicable. El acceso directo MUST ofrecer retorno funcional a Actividad.

#### Scenario: Consulta y regreso
- **WHEN** se abre Historial desde Actividad, se filtra por obra y se consulta su ficha
- **THEN** Atrás recupera la consulta y un segundo retorno recupera Actividad.
