## Why

La biblioteca guarda marcas y estados personales, pero hoy no permite consultar cuándo se consumieron las unidades registradas ni fechar la finalización de una obra. El historial y las estadísticas aprovecharán esos datos locales y harán visible cuándo falta una fecha.

## What Changes

- Añadir Historial y Estadísticas desde Actividad, con filtros por categoría, obra y fuente. Agrupar el historial por día civil y ofrecer estadísticas por mes, año y totalidad.
- Ofrecer una fecha de finalización opcional al pasar a Completado y permitir editarla o quitarla desde la ficha.
- Proyectar marcas vigentes y finalizaciones actuales en grupos separados. Mostrar la procedencia, distinguir unidades retiradas y ofrecer un apartado sin fecha.
- Preservar las obras históricas sin fecha y los respaldos anteriores. Una migración aditiva incorporará únicamente el dato personal nuevo y su eliminación explícita.
- Quedan fuera rewatch, relectura, múltiples ocurrencias, rachas, duración real, Wrapped, comparaciones entre años y sincronización.

## Capabilities

### New Capabilities

- `consumption-history-and-statistics` cubre la fecha de finalización y las consultas personales de consumo.

### Modified Capabilities

- `core-app-navigation` incorpora un destino secundario de Actividad con retorno contextual.
- `library-backup-integrity` incorpora la fecha de finalización y sus reglas de restauración.

## Impact

Afecta a la ficha personal, Actividad, almacenamiento local y backups. Los riesgos principales son atribuir fechas a obras antiguas, reponer fechas borradas al importar y mezclar identidades de distintas fuentes. La migración parte de SQLite V10 y el formato portátil de Backup V13. Para revertir una entrega, conservar una copia previa y restituirla junto con la versión anterior tras exportar los datos nuevos con la versión actual. Los cambios posteriores a la copia requieren recuperación explícita. Se mantienen los gates y obligaciones pendientes de distribución pública.
