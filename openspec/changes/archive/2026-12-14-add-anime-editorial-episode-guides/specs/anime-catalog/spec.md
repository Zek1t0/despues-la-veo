## ADDED Requirements

### Requirement: Acceso editorial Kitsu por entorno
El sistema MUST permitir descarga, continuación y actualización explícitas en Web y Android de desarrollo bajo el gate Kitsu. TEST MUST usar servicios inyectados deterministas sin tráfico externo. Los builds de producción MUST mantener cerrado el acceso remoto a episodios, incluso por rutas o acciones directas. La habilitación local MUST respetar las condiciones vigentes de uso, retención, distribución y arte aplicables.

#### Scenario: Gate por entorno
- **WHEN** se intenta descargar una guía desde desarrollo, TEST o producción
- **THEN** desarrollo Web y Android usa el transporte autorizado, TEST usa fixtures y producción rechaza la consulta sin tráfico Kitsu
