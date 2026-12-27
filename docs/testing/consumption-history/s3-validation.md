# Validación S3 de historial y estadísticas

S2 y S2-R01 se consolidaron en `172535ac31ecb84b956b6f542e14b8abed9b48a9` en `feat/add-consumption-history-and-statistics`. Se verificaron la coincidencia con origin y el árbol limpio antes del trabajo de S3.

## Rendimiento local

`node docs/testing/consumption-history/s3-performance.cjs` mide el servicio real y registra `EXPLAIN QUERY PLAN`. Se usaron bases SQLite V11 aisladas con 30 obras, episodios y capítulos, marcas positivas y negativas, fechas conocidas y ausentes, unidades retiradas y referencias de procedencia. En el corpus mayor, la mitad de las unidades pertenecen a un inventario largo y el resto se reparte entre varias obras. Plataforma Windows, AMD Ryzen 5 5600, Node 24.23.0 y SQLite 3.54.1. Media página para centrar el ancla, páginas de 30 registros y 30 muestras por operación tras una lectura de calentamiento.

Los valores son p50 / p95 en milisegundos e incluyen la consulta y el armado del resultado local.

| Unidades | Primera página | Página siguiente | Agregado de mes y fuente | Agregado total | Ventana con ancla distante |
|---:|---:|---:|---:|---:|---:|
| 100 | 1,12 / 1,25 | 1,10 / 1,23 | 0,54 / 0,73 | 0,43 / 0,54 | 1,66 / 2,15 |
| 1.000 | 3,11 / 3,35 | 3,08 / 3,41 | 0,76 / 0,92 | 2,34 / 2,76 | 5,97 / 6,67 |
| 5.000 | 11,19 / 22,78 | 11,30 / 12,89 | 1,82 / 2,33 | 11,12 / 12,54 | 24,89 / 34,11 |

La primera página, la siguiente y la restauración del ancla usaron una lectura cada una, con hasta 31 filas devueltas a JavaScript. El agregado total devolvió 10 grupos. El agregado mensual con filtro sensible y fuente usó dos lecturas, incluida la de visibilidad. SQLite recorrió las decisiones candidatas y usó árboles temporales para ordenar o agrupar. Las uniones usaron claves de obra y unidad, y las búsquedas de procedencia usaron `granular_unit_reference_entity`. Al recuperar un ancla, el ranking se calcula en SQLite y solo se devuelve la ventana alrededor del resultado.

Se mantuvieron los índices existentes. Las cifras corresponden a la máquina de prueba y al servicio local. La latencia del renderizado Web y la de Android físico quedan fuera de esa medición.

## Regresiones y alcance pendiente

- `node docs/testing/consumption-history/s1.cjs` pasó para SQLite V10 → V11, rollback, estado y fechas, y Backup V14 con compatibilidad histórica, remapeo, conflictos y fallos de restauración.
- `node docs/testing/consumption-history/s2.cjs` pasó para filtrado sensible antes de paginar y agregar, conservación de ficha al cambiar de estado, rechazo del cursor anterior y generación de una ventana con un ancla nueva.
- `node docs/testing/granular-episodic-tracking/s1.cjs` pasó como regresión focalizada de persistencia granular, migración desde V9, rollback, orden, lotes e invalidación.
- Chrome TEST pasó con `CONSUMPTION_S3=1` y `node docs/testing/consumption-history/s2-web.cjs`. Con la ficha local cargada, se simuló desconexión, se verificó el foco con Tab y se usó zoom al 125 %. Una finalización se movió fuera de las 30 filas cargadas y el regreso recuperó su posición por ID. Al retirar la fecha, se recuperó el episodio vecino. También se comprobó el regreso al inicio y a Actividad, sin solicitudes a proveedores.
- Pasaron `npx tsc --noEmit`, `openspec validate add-consumption-history-and-statistics --strict` y la comprobación de whitespace del patch. El patch incremental aplica sobre S2 y supera `git apply --reverse --check` sobre los cambios locales con el índice real intacto.
- Se reutiliza la evidencia de [S1](s1-validation.md) y [S2](s2-validation.md), incluidas las capturas y el correctivo de Biblioteca. El harness histórico de metadata no se necesitó para acreditar el cambio de estado. La prueba focalizada de S2 cubre directamente la conservación de título, nota y valoración.
- `adb devices -l` no mostró dispositivos conectados. La aceptación física de Android de 3.1 queda pendiente.
- Los gates de producción permanecen cerrados. Siguen pendientes las obligaciones previas a distribución pública, incluidas M, T por plataforma y permisos de arte aplicables a las fuentes de anime y manga.
- Reversión del código S3: retirar el patch sobre el checkpoint S2 conserva SQLite V11 y Backup V14. Si se vuelve a una entrega anterior a S1, resguardar primero un backup V14 y recuperar la copia compatible V10 con la versión anterior, según el plan de migración.

## Aprobación externa y cierre

S3 cuenta con aprobación externa definitiva. Se autorizó cerrar 3.1 para el alcance de desarrollo ajustado con la evidencia Web existente. La aceptación física de Android sigue pendiente y es un requisito previo a la distribución pública. La aprobación mantiene SQLite V11, Backup V14, los gates de producción cerrados y las demás obligaciones de distribución pública.
