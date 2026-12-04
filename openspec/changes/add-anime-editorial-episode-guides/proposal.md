## Why

El seguimiento granular de anime depende de listas manuales aunque Kitsu ya ofrece registros editoriales de episodios. Incorporar esos registros permite consultar y marcar episodios desde la experiencia de Episodios existente, con fechas y procedencia cuando la fuente las informa.

## What Changes

- Ofrecer una Guía Kitsu por anime guardado y elegible, junto a Tu lista, con identidad durable y recuentos separados.
- Descargar, continuar y actualizar por acción explícita. Conservar el inventario local para lectura offline y mostrar su vigencia, cobertura y procedencia.
- Distinguir total declarado, registros conocidos, integridad del recorrido, disponibilidad editorial por fecha y progreso personal. Mostrar fechas futuras informadas como previstas.
- Admitir consultas en Web y Android de desarrollo y fixtures deterministas en TEST. Mantener cerrado el acceso público de producción y aplicar el permiso de arte a la revelación de thumbnails.
- Mantener SQLite v10 y Backup v11 como objetivo sujeto a una prueba de compatibilidad temprana.
- Facilitar inventarios extensos de Kitsu, TMDB y Tu lista con búsqueda local de episodios y capítulos, salto de página, restauración de navegación y la acción Marcar hasta aquí.
- Dejar fuera del alcance la acreditación automática, retiro automático, asociación entre listas, relaciones entre obras, predicciones, calendarios, notificaciones y cambios automáticos de estado personal.

## Capabilities

### New Capabilities

### Modified Capabilities

- `anime-catalog` amplía el gate al acceso editorial explícito.
- `editorial-unit-inventory` incorpora alcance Kitsu, evidencia, paginación y revisión.
- `granular-episodic-tracking` incorpora una guía con seguimiento independiente y navegación y marcado por intervalo compartidos entre inventarios elegibles.
- `library-backup-integrity` explicita restauración granular Kitsu y tratamiento de evidencia afectada.

## Impact

Rama `feat/anime-editorial-episode-guides`, boundary `d3f1c2e`. Afecta al cliente Kitsu, repositorios granulares, proyección de Episodios y merge v11. Se reutilizan las capacidades de ficha, metadata, sensibilidad y abstracción vigentes. El riesgo principal es mezclar identidad o evidencia de fuentes y alterar decisiones locales. La prueba de viabilidad bloquea las escrituras de integración si el formato vigente resulta insuficiente. La reversión operativa cierra la obtención remota y conserva unidades y decisiones ya persistidas.
