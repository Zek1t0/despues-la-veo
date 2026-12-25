# Validación S3 — add-global-release-calendar

Checkpoint S2 publicado y verificado en origin: `eeb4b7a8b1c284326416e8a4757a8a6110185458`. El checkpoint tenía árbol e índice limpios y 11/16 tareas.

## Aceptación e integridad

- **3.1 — PASS.** Chrome TEST con Expo Router, biblioteca mixta en SQLite local y resolución externa bloqueada. Calendario y Actividad muestran estreno TMDB, episodio TMDB y publicaciones MangaDex agrupadas por idioma. El fixture SQL agrega Kitsu, estados variados y fechas anteriores y posteriores. Se comprobó filtrado, identidad, límites del intervalo y cobertura parcial. La restauración real V13 conserva metadata, posición y decisiones duraderas. Al faltar snapshots, el estreno permanece y las emisiones quedan sin cobertura conocida.
- **3.2 — PASS.** Mediciones abajo. La expansión de Kitsu y MangaDex se ordenó por alcance y candidatos del intervalo antes de vincular unidades. MangaDex agrupa una vez la pertenencia de publicaciones, conservando la exclusión de enlaces ambiguos. TMDB conserva resolución entre idiomas y correcciones fuera del intervalo.
- **3.3 — PASS.** Comparación completa de tablas antes/después en SQLite y de tablas editoriales/personales y de historial en Chrome, incluyendo retorno desde ficha, cambio de intervalo, filtros, invalidación y reintento. Chrome registró cero solicitudes HTTP externas, cero consultas de arte Web y una única mutación, al cambiar explícitamente una preferencia del calendario. Las lecturas de Actividad ahora aplican retención en SQL de solo lectura. Las escrituras explícitas e importaciones conservan su poda. La ficha abierta desde el calendario conserva acciones manuales y usa arte cacheOnly y apertura sin refresco automático.
- **3.4 — PASS en Web.** Chrome TEST en escritorio y ancho de 360 px con zoom CSS 125%, retorno contextual, vacío, error separado del historial y reintento. Se reutilizó la evidencia aprobada de S2 para ambos temas. ADB no listó dispositivos conectados y no se encontró un AVD con el SDK consultado. Sin ejecución ni aceptación Android física o emulada ni iOS.
- **3.5 — PASS.** Pasaron las verificaciones indicadas abajo. SQLite V10 y Backup V13 se conservan. El fixture restaura datos provenientes de SQLite V6 migrado y el test relevante verifica importación V8. Los gates de proveedores y las obligaciones M/T, plataformas, arte y pendientes de distribución pública permanecen con sus estados previos.

## Mediciones

SQLite de Node en memoria en Windows, fechas fijas UTC, 20 o 500 obras en cuatro estados, con 100 unidades por inventario denso, temporadas TMDB observadas en dos idiomas y dos publicaciones por capítulo MangaDex. Mediana de tres lecturas después de un calentamiento. Las filas SQL son las devueltas al código, incluidas referencias de cobertura. No incluyen cardinalidad interna del plan SQLite.

| Obras | Unidades | Operación | Consultas | Filas SQL | Resultado | Mediana ms |
|---:|---:|---|---:|---:|---|---:|
| 20 | 1200 | Mes | 5 | 368 | 218 filas agrupadas | 98,14 |
| 20 | 1200 | Cambio de mes | 5 | 360 | 210 filas agrupadas | 78,99 |
| 20 | 1200 | Preparación de agenda y arte | 1 | 7 | 8 filas, 7 obras | 0,43 |
| 20 | 1200 | Resumen y arte | 6 | 318 | 3 filas, 3 obras | 73,26 |
| 500 | 30000 | Mes | 5 | 9200 | 5450 filas agrupadas | 2830,92 |
| 500 | 30000 | Cambio de mes | 5 | 9000 | 5250 filas agrupadas | 2463,10 |
| 500 | 30000 | Preparación de agenda y arte | 1 | 183 | 216 filas, 183 obras | 3,19 |
| 500 | 30000 | Resumen y arte | 6 | 7886 | 3 filas, 3 obras | 2116,90 |

La preparación de agenda incluye selección de filas, marcadores, deduplicación y lectura agrupada de arte sobre la proyección ya disponible. El resumen incluye motor y una consulta de arte. La ruta de arte habilitada se midió con el adaptador SQLite local, sin decodificar imágenes ni cronometrar pintura o el puente nativo. Chrome confirmó que el fallback Web evita esa consulta. La hidratación de preferencias usa una lectura puntual local por foco, separada de los números de motor y arte.

Antes de optimizar el motor se observó una mediana del mes de 870 ms para 20 obras y 22 952 ms para 500, con las mismas cinco consultas y las mismas filas de salida. MangaDex concentraba 19 352 ms y Kitsu 2530 ms en esa muestra de 500. En la muestra final fueron 1326 ms y 92 ms. Son tiempos de esta máquina, sin umbral universal de latencia.

## Ejecuciones y evidencia

- PASS `s3-local.cjs`, `s3-restore.cjs` y `s3-web.cjs`.
- PASS regresiones relevantes 1.3–1.6, `s2-corrections.cjs`, `section-6-retention.cjs` y `section-6-retention-clock.cjs`.
- PASS TypeScript, OpenSpec estricto y whitespace. S1 y S2 mantienen sus evidencias aprobadas.
- Capturas nuevas en `.expo/global-release-calendar-s3-evidence/`: calendario compacto ampliado, intervalo vacío, error de Calendario y error de Actividad. La evidencia de los dos temas se conserva en `.expo/global-release-calendar-s2-evidence/`.
- Entrega en `D:/dev/add-global-release-calendar-s3.patch`, desde S2, incluido el material nuevo. Verificación inversa e índice real intacto.

## Revisión externa y correctivo S3-R01

La revisión externa de S3 fue favorable, condicionada a la retención física del historial. El layout raíz de producción ejecuta el mantenimiento local al montar y al volver a primer plano, independientemente de la navegación. El mantenimiento reutiliza ambas podas existentes en una transacción serializada. Conserva los límites de 90 días/2000 eventos y 30 días/20 revisiones terminadas, con protección de las revisiones en curso.

Las consultas de Calendario y Actividad siguen siendo de solo lectura. La prueba focalizada verifica el filtrado lógico sin escrituras, la eliminación física por antigüedad y cantidad durante el mantenimiento, los límites exactos y la conservación de una revisión en curso. Pasaron las dos regresiones existentes de retención y OpenSpec estricto. Se reutilizó la evidencia previa de rendimiento y aceptación visual.

## Aprobación externa definitiva

El change completo recibió aprobación externa definitiva, incluido S3-R01. El cierre conserva las limitaciones de aceptación móvil documentadas y las obligaciones pendientes antes de la distribución pública.
