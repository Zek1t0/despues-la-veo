## Why

El seguimiento granular de anime depende de listas manuales aunque Kitsu ya ofrece registros editoriales de episodios. Incorporar esos registros permite consultar y marcar episodios desde la experiencia de Episodios existente, con fechas y procedencia cuando la fuente las informa.

## What Changes

- Ofrecer una Guía Kitsu por anime guardado y elegible, junto a Tu lista, con identidad durable y recuentos separados.
- Descargar, continuar y actualizar por acción explícita. Conservar el inventario local para lectura offline y mostrar su vigencia, cobertura y procedencia.
- Distinguir total declarado, registros conocidos, integridad del recorrido, disponibilidad editorial por fecha y progreso personal. Mostrar fechas futuras informadas como previstas.
- Admitir consultas en Web y Android de desarrollo y fixtures deterministas en TEST. Mantener cerrado el acceso público de producción y aplicar el permiso de arte a la revelación de thumbnails.
- Mantener SQLite v10 como objetivo. Exportar Backup v12 con ramas histórica y editorial e importar todas las versiones históricas admitidas, incluida v11, sin descartar registros restaurables por incompatibilidad de representación.
- Facilitar inventarios extensos de Kitsu, TMDB y Tu lista con búsqueda local de episodios y capítulos, salto de página, restauración de navegación y Marcar hasta aquí. Durante S3 y A se conserva Marcar rango como operación de marcado. B la reemplaza por Seleccionar rango, que amplía la selección provisional.
- Compactar búsqueda, paginación y confirmaciones de Episodios, dar feedback de carga y mantener una altura uniforme en el mosaico. Autorizar una vez las operaciones masivas, incluido Desmarcar todos por ámbito, y ejecutar particiones internas atómicas.
- Adoptar V4 aprobado como referencia obligatoria para Episodios y para la variante compacta del resumen en la ficha. Mostrar en la ficha el último ámbito válido y simplificar la posición manual. Incorporar una página continua con inventario acotado y desplazable, selección provisional por rango y descarga continua acotada, con optimizaciones locales condicionadas por mediciones.
- Dejar fuera del alcance la acreditación automática, retiro automático, asociación entre listas, relaciones entre obras, predicciones, calendarios, notificaciones y cambios automáticos de estado personal.

## Capabilities

### New Capabilities

### Modified Capabilities

- `anime-catalog` amplía el gate al acceso editorial explícito.
- `editorial-unit-inventory` incorpora alcance Kitsu, evidencia, paginación y revisión.
- `granular-episodic-tracking` incorpora una guía con seguimiento independiente y navegación y marcado por intervalo compartidos entre inventarios elegibles.
- `library-backup-integrity` establece la exportación v12, conserva los lectores históricos y define el round-trip editorial y el tratamiento de evidencia afectada.

## Impact

Rama `feat/anime-editorial-episode-guides`, boundary S2 `84d7e8ac3726dc93162b92fe31a583357b3c45a5`. Afecta al cliente Kitsu, repositorios granulares, proyección de Episodios y escritura y merge v12. El lector publicado rechaza v12 antes del merge. La prueba 2.1 debe demostrar viabilidad en SQLite v10 y round-trip v12 antes de integrar escrituras. La reversión operativa cierra la obtención remota y conserva unidades y decisiones en una versión capaz de leer los nuevos registros.
