## Why

La biblioteca ya conserva fechas editoriales de obras, episodios y publicaciones descargadas, pero su consulta está dispersa entre fichas e inventarios. Una vista global permite planificar el seguimiento con los datos disponibles sin conexión.

## What Changes

- Incorporar un calendario editorial local de solo lectura, con estrenos de obras, emisiones TMDB/Kitsu y publicaciones de traducciones MangaDex diferenciadas por fuente, significado y vigencia.
- Mostrar por defecto obras pendientes y en curso, con acceso mediante filtros a todos los estados guardados.
- Ofrecer una pantalla independiente con cuadrícula mensual, agenda diaria y filtros, accesible desde un resumen de hasta tres próximos eventos en Actividad. Cada evento permite abrir la ficha local.
- Reutilizar metadata, inventarios, identidad, invalidación y reloj editorial existentes mediante una proyección global por intervalo. Mantener SQLite V10 y Backup V13, e informar la cobertura reducida después de restaurar sin snapshots.
- Conservar las publicaciones individuales de MangaDex y agruparlas visualmente por capítulo y día, con filtro de idioma.
- Fuera de alcance quedan notificaciones, ICS, predicciones, nuevas fuentes, sincronización, marcado desde el calendario, migraciones y habilitación de gates. Los pendientes de distribución pública de anime y manga conservan su estado.

## Capabilities

### New Capabilities

- `global-release-calendar`: calendario local, semántica temporal, identidad editorial, cobertura, filtros y presentación.

### Modified Capabilities

- `library-updates-feed`: acceso y resumen compacto de próximos eventos en Actividad.
- `core-app-navigation`: pantalla secundaria de Calendario con retorno contextual y navegación V4.

## Impact

- Capas de dominio, lectura local, componentes de calendario, Actividad y rutas Expo Router. Sin dependencias nuevas.
- Riesgos para la biblioteca: asociar fechas a identidades equivocadas, confundir traducciones con estrenos, duplicar observaciones o mostrar evidencia caducada como vigente. Se acotan con referencias calificadas, proyección de solo lectura y validación de vigencia por fuente.
- No hay cambios de persistencia ni de formatos de backup. La reversión consiste en retirar la proyección y sus accesos visuales, manteniendo datos editoriales y personales existentes.
