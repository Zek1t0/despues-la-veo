## 1. Dominio, persistencia, backup y motor de proyección

- [x] 1.1 Definir fecha civil y decisión de finalización. Incorporar la migración transaccional V10 → V11 y centralizar mutaciones de estado, fecha y retiro. Verificar sobre una base V10 que los Completado históricos siguen sin fecha, la transición es atómica, una edición obsoleta se rechaza y borrar la obra elimina la decisión.
- [x] 1.2 Añadir Backup V14 y el merge de decisiones sobre identidades resueltas. Verificar importación V13 y versiones anteriores con los fixtures existentes aplicables, round-trip V14, retiro explícito, conflicto local, registros inválidos e idempotencia.
- [x] 1.3 Construir proyección y agregados con filtros compartidos y paginación estable. Verificar con un corpus focalizado las fronteras civiles, Sin fecha, familia prioritaria, dos UUID con igual numeración, unidades retiradas y actualización tras commits e importación.

## 2. Interfaz V4 e integración

- [x] 2.1 Integrar la fecha opcional al completar y su edición en ficha. Comprobar Hoy, fecha manual, omisión, cancelación, retiro y aviso al salir de Completado mediante los controles de estado existentes.
- [x] 2.2 Añadir el acceso desde Actividad y la pantalla secundaria con Historial y Estadísticas. Comprobar filtros compartidos, mes/año/totalidad, distinción de recuentos, Sin fecha, retorno contextual y estados de carga, vacío y error con componentes V4.

## 3. Aceptación, rendimiento y regresiones relevantes

- [x] 3.1 Revisar la experiencia offline en Web con datos deterministas, teclado, tema y ampliación. Confirmar retorno entre Actividad, Historial y ficha, protección sensible y ausencia de consultas a proveedores. Cierre de desarrollo autorizado con la evidencia Web de S2 y S3. La aceptación física de Android sigue pendiente antes de la distribución pública.
- [x] 3.2 Medir consultas de primera página, página siguiente y agregados con inventarios representativos, incluido un corpus granular de 5.000 unidades. Registrar plan y latencias, comprobar lecturas acotadas y añadir un índice solo si la evidencia lo justifica.
- [x] 3.3 Ejecutar `npx tsc --noEmit`, OpenSpec estricto y las regresiones afectadas de migración, backup, cambios de estado, seguimiento granular y navegación. Reutilizar la evidencia de los puntos anteriores. Documentar la reversión y confirmar que se mantienen gates y pendientes de distribución pública.
