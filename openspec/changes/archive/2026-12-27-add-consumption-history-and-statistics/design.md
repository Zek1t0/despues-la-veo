## Context

Base de trabajo en `main`, commit `0d7578728e292dc1573a774caa728ec1c3b0e6d6`. SQLite V10 conserva la decisión vigente por unidad y Backup V13 transporta su fecha civil opcional. El estado de la obra carece de fecha de finalización. Actividad registra cambios con retención acotada y el cursor manual representa posición.

## Goals / Non-Goals

**Goals**

- Centralizar las reglas de fecha, transiciones y portabilidad en el dominio personal existente.
- Compartir criterios entre la lista y los agregados y conservar las identidades locales al navegar y restaurar.

**Non-Goals**

- El modelo se limita a una decisión vigente por obra o unidad. Los ciclos y las ocurrencias pertenecen a un diseño futuro.
- El acceso usa exclusivamente datos locales. Quedan fuera cambios en la admisión de proveedores, requisitos de distribución pública y dependencias.

## Decisions

### Una decisión de finalización por obra

Añadir una tabla dispersa en SQLite V11 con ID de obra como clave primaria y FK con cascada, fecha civil nullable y revisión local. Fila ausente significa dato desconocido y fila con NULL significa retiro explícito. La revisión detecta ediciones obsoletas incluso si la fecha volvió a su valor anterior. La migración desde V10 crea la tabla vacía. Validar el día calendario con `granularTracking.ts`, aplicando el límite del día local a ediciones interactivas. En respaldo se valida el día calendario sin reinterpretarlo por un reloj o zona de restauración.

Integrar la escritura en `savedTitlesRepo.ts` y aplicar el retiro por cambio de estado mediante un trigger SQLite compartido por las escrituras existentes, incluida la importación. Serializar y publicar invalidación tras commit. Una transición interactiva con fecha persiste ambos valores en la misma transacción. Cancelar abandona el cambio y elegir omitir completa sin fecha. Quitar fecha o salir de Completado con una fecha guardada deja retiro explícito. Ante ausencia previa, salir preserva ausencia. Guardar Completado sobre Completado preserva la decisión salvo edición explícita. Reentrar sin fecha conserva un retiro previo y reentrar con fecha lo reemplaza. Releer estado y revisión esperados al confirmar una edición. Aplicar la cascada vigente al borrar la obra.

### Backup V14 con un bloque de decisiones

Extender `libraryBackup.ts`, un módulo V14, `libraryBackupExport.ts` y `libraryBackupMerge.ts`. V14 conserva el bloque granular obligatorio de V13 y exige `completionDecisions`, incluso vacío, con registros por ID portátil y fecha o NULL explícito. Exportar en el mismo snapshot transaccional. La revisión de edición queda en SQLite. V1–V13 siguen admitidos con ausencia de decisión entrante. Las entradas malformadas, duplicadas por obra o incompatibles con su mapeo se aíslan y se reportan dentro del flujo de importación existente. Revalidar duplicados también después del mapeo.

Resolver identidad y estado con el merge vigente antes de aplicar las decisiones de fecha. Si ese merge saca una obra de Completado, aplicar el mismo retiro en la transacción. Comparar luego cada decisión entrante con el estado y la decisión locales resultantes.

| Caso | Resultado |
|---|---|
| Falta entrada en el respaldo | Conservar la decisión resultante de aplicar el estado. |
| Entrada equivalente a la decisión local | Sin escritura adicional. |
| Fecha válida, obra Completada y sin decisión local | Incorporar fecha. |
| Retiro explícito sin decisión local | Incorporar retiro, incluso en una obra no completada para impedir resurrecciones posteriores. |
| Fecha sobre obra no completada | Omitir e informar incompatibilidad. |
| Decisiones distintas, incluida fecha contra retiro | Conservar la local e informar conflicto en el resumen. La edición posterior se hace desde la ficha. |

El merge de fecha no usa relojes ni modifica el estado. Evitar adelantar el reloj general de la obra por una edición aislada de fecha, porque el merge del resto de la ficha se decide por ese reloj.

Cada escritura de fecha usa un savepoint. Un fallo de escritura se informa como fallo de restauración después de revertir el savepoint. La obra solo se añade a la lista de cambios tras liberar el savepoint. Los fallos de control de la transacción se propagan al importador para revertir toda la operación.

### Proyección local y navegación

Crear un servicio de consulta en `src/application` y lecturas en `src/storage`. Unir `granular_decisions`, `granular_units` y `saved_titles` por sus claves y sumar una rama de finalizaciones `done`. Resolver tipo y procedencia desde la identidad granular y las referencias locales ya existentes, incluyendo Tu lista, TMDB, Kitsu y MangaDex. Evitar multiplicar filas por publicaciones o referencias. Aplicar una clasificación exclusiva por familia y luego formato, conservando acceso a obras pertinentes con clasificación incompleta mediante Todas. Tratar finalización personal como opción propia del filtro de fuente.

Compartir el universo filtrado entre historial y agregados. Usar rangos civiles semiabiertos por período y orden descendente por fecha con desempate estable por clase e ID. Paginar Sin fecha por separado con desempate estable. Aplicar filtros antes de paginar y agrupar los resultados por día en la presentación, conservando la cabecera cuando un día continúa en la página siguiente. Calcular agregados en SQL, mantener acotadas las filas materializadas y evitar consultas por unidad o expansión de inventarios. Reutilizar la cola e invalidación local con refresco tras cambios de marcas, ficha, clasificación, retiro, borrado e importación. Invalidar cursores y resultados pendientes cuando cambien filtros o el snapshot disponible. Medir antes de incorporar un índice de fecha.

Al volver de una ficha tras una invalidación, localizar el registro por clase e identidad en la consulta vigente. Si salió del filtro, elegir la fila vecina más próxima disponible entre las guardadas al navegar. Si tampoco quedan vecinos, usar la posición previa ajustada al tamaño actual. SQLite ordena el conjunto filtrado y devuelve solo una ventana alrededor del ancla, que puede quedar fuera de las páginas cargadas anteriormente. La paginación continúa con un cursor de esa nueva lectura y la vista ofrece volver al inicio.

Añadir `app/historial.tsx` desde `app/(tabs)/actividad.tsx`. Tomar de `app/calendario.tsx` y `src/components/calendar` el retorno contextual, controles de período y patrones responsive que sean reutilizables. Usar componentes y tokens V4, lista virtualizada y navegación a ficha local. Iniciar en Historial con el mes civil actual y Todos los filtros. Mantener filtros compartidos, contemplar el retorno desde ficha y consultar solo la vista activa. Aplicar las preferencias sensibles a filas y recuentos con criterios coherentes, con estados de carga, vacío y error. Conservar las reglas de anuncio, foco y tamaño de fuente.

## Risks / Trade-offs

- **Historia mutable.** Editar o desmarcar cambia la proyección. Explicar que se muestran registros vigentes y que Sin fecha queda fuera de los períodos fechados.
- **Fuentes solapadas.** La misma numeración puede representar registros diferentes. Rotular los agregados como marcas y mantener la procedencia.
- **Orden global por fecha.** El índice de decisiones actual comienza por obra. Revisar el plan y el coste de ordenar en el corpus representativo. Si la evidencia exige un índice, incluirlo en la migración V11 antes de entregarla.
- **Compatibilidad inversa.** Los clientes anteriores conservan sus formatos admitidos y no pueden leer V14. La restauración en la versión nueva mantiene importables los respaldos anteriores.
- **Distribución pública.** Mantener gates y pendientes de anime y manga, incluidos los aplicables a plataformas, fuentes editoriales y arte. La aceptación de esta vista no cambia el estado de esos pendientes.

## Migration Plan

1. Verificar V10 y crear la tabla en la evolución transaccional a V11. Verificar definición, FK, integridad y versión antes de publicar éxito. Una migración fallida revierte la transacción.
2. Emitir Backup V14 desde la aplicación actualizada y admitir V1–V14. Verificar recuperación desde una copia previa y restauración V14 con fechas, retiros y datos granulares.
3. Para volver al binario anterior, guardar primero un respaldo V14 con la versión actual y restaurar una copia previa compatible V10 junto al binario anterior. La copia previa representa su punto de captura. Conservar V14 para recuperar cambios posteriores con la versión actualizada. No degradar `user_version` sobre una base V11.
