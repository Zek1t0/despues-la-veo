# Validación de la sección 4

OpenSpec queda en **16/16** con el alcance de aceptación de desarrollo aprobado por el usuario. Se completaron 4.3 y 4.4 con la evidencia Web y las regresiones existentes. Android físico y la sonda nativa quedan pendientes en el checklist obligatorio de distribución pública. Los gates de desarrollo y producción siguen cerrados en ambas plataformas.

El usuario aprobó la revisión externa definitiva del patch acumulado de 44 archivos desde `10e5e75`. Esta aprobación autoriza el checkpoint final, el archive y la integración de la feature en main. Se mantienen las obligaciones de distribución pública detalladas en este informe.

## Descarga y aceptación

- La ficha real y MediaReview usan `MangaDexLink` para verificar y confirmar la referencia cruzada. `GranularScreen` reutiliza el encabezado y las ventanas V4. El trabajo remoto vive en `mangaDexDownload`, el cliente MangaDex y las transacciones de `mangaDexInventory`.
- Aggregate se confirma en una transacción. Cada página Feed confirmada conserva su cursor y enriquece únicamente publicaciones observadas de grupos conocidos. El límite es de 20 filas por página, 4 páginas y 5 solicitudes por autorización, 45 segundos y 400 filas de Feed por snapshot. Hay una descarga activa por obra, separación de 1 segundo entre inicios y un reintento por petición ante `429` con `Retry-After` válido y espera de hasta 10 segundos dentro del presupuesto. La cancelación y los errores preservan los bloques confirmados. El cursor y la evidencia del proveedor quedan en la caché local.
- Chrome automatizado en perfil descartable pasó vínculo explícito, Aggregate, pausa y continuación Feed con cero tráfico externo. Para revisión manual, activar `EXPO_PUBLIC_MEDIA_REVIEW=1` en desarrollo y elegir **Abrir descarga MangaDex TEST** en MediaReview. En Web se puede abrir `/dev/granular-review?kind=mangadex-download` y añadir `&pow=1` para simular HTML y comprobar que se conservan los grupos tras el fallo. El fixture usa SQLite en memoria.
- Chrome ejecutó la exportación Web de producción sin MediaReview. Importó v12 en un perfil descartable y abrió la ruta directa de Episodios offline con cero tráfico externo. Los gates MangaDex de producción para Web y Android se verificaron además por contrato, con cero invocaciones de transporte. La restauración y lectura mixta v13, idempotencia y rollback pasaron en SQLite descartable, junto con ambas regresiones S2-R01.

## Transporte por plataforma

| Plataforma | Observación | Estado |
|---|---|---|
| Web | Chrome 159 en Windows, origen real `http://localhost:8236`, agente nativo del navegador. Un GET al detalle devolvió HTTP 403, con tipo expuesto distinto de JSON y HTML. Se detuvo la prueba antes de Aggregate y Feed. CORS operativo para el recorrido completo sigue sin acreditar. | Cerrado |
| Android | En la comprobación inicial, ADB estaba sin dispositivos conectados. El cliente configura `DespuesLaVeo-Android-DEV/1`. La revisión manual y la sonda en runtime Android no se ejecutaron. Su validación queda pendiente antes de distribución pública. | Cerrado |

El HTML de POWBlock se verificó con fixtures de transporte y se presenta como error. El sondeo real respetó el bloqueo del proveedor.

## SQLite

Medianas de tres lecturas locales en ms. Marcado de 40 unidades medido una vez, incluida la lectura previa. Los fixtures reproducen tamaños observados del corpus (224, 245 y 560) y un caso de 5000, con dos publicaciones por grupo y la mitad marcada.

| Grupos | Identidad | Conteo | Ventana | Ancla | Rango | Marcado 40 |
|---:|---:|---:|---:|---:|---:|---:|
| 224 | 2,71 | 1,17 | 4,18 | 5,64 | 6,26 | 20,52 |
| 245 | 3,44 | 1,04 | 3,81 | 7,39 | 5,31 | 14,65 |
| 560 | 7,33 | 2,41 | 5,85 | 12,01 | 12,16 | 21,41 |
| 5000 | 58,70 | 19,50 | 68,84 | 67,22 | 99,81 | 117,16 |

El criterio fue limitar la hidratación a 40 filas por ventana y evitar consultas por publicación. La reconciliación de identidad usó 5 operaciones SQL en los cuatro tamaños. El plan aprovechó los índices existentes de referencias y orden. En 560 grupos, el conteo pasó de 202,09 a 2,41 ms y el rango de 1313,12 a 12,16 ms al materializar por ámbito el snapshot y calcular empates con particiones SQL en `mangaDexLocalProjection` y `granularLocalNavigation`. La medición anterior de 5000 grupos se interrumpió antes de obtener resultados. SQLite sigue en v10 sin DDL. V4 conserva la caché de estructura al navegar por un mismo ámbito y vuelve a consultarla si cambia la revisión de la ventana.

Se puede reproducir con `node docs/testing/manga-editorial-chapter-guides/s4-performance.cjs`. Pasaron las 5 pruebas de `s4-download.cjs`, las 9 focalizadas S1/S3, las 3 focalizadas S2, `s3-repositories.cjs` de anime y `s3.cjs` de seguimiento granular. El harness Chrome está en `../anime-editorial-episode-guides/s3-web.cjs` y admite `EDITORIAL_MANGA_DOWNLOAD=1`, `EDITORIAL_MANGA_PROBE=1` y `S4_WEB_EXPORT`.

## Android release obligatorio antes de distribuir

Se mantiene el [checklist archivado de anime](../anime-editorial-episode-guides/s4-validation.md#requisito-obligatorio-antes-de-distribución-pública) con la siguiente extensión.

- [ ] Instalar y ejecutar el APK candidato firmado en un dispositivo o emulador con almacenamiento descartable. Registrar versión, SHA-256, entorno y resultados.
- [ ] Ejecutar la sonda acotada MangaDex en Android de desarrollo aislado con User-Agent propio. Registrar el resultado real, entorno, límites y manejo de bloqueos según las instrucciones de este informe. Mantener el gate cerrado si la evidencia resulta insuficiente.
- [ ] Importar v12 y v13 mixto y comprobar lectura local de Episodios y Capítulos, sus marcas y fechas, y desplazamiento V4 interior y exterior en Lista y Mosaico.
- [ ] Confirmar gates Kitsu y MangaDex cerrados, acceso a rutas directas offline, ausencia de MediaReview y cero solicitudes automáticas de inventario o arte.
- [ ] Acreditar las autorizaciones aplicables de uso, retención, distribución y arte. Siguen pendientes.

## S4-R01 y aceptación final

- El cliente registra `Retry-After` de HTTP 429 al recibir los encabezados. HTML y POWBlock terminan como error de transporte sin reintento automático. Descarga y verificación de vínculos comparten la espera del mismo cliente. La regresión prueba autorizaciones sucesivas en ambos sentidos y vuelve a permitir una consulta al vencer la espera. La prueba de 429 JSON conserva el reintento acotado y su cargo al presupuesto.
- En la ficha, confirmar por primera vez guarda el vínculo y el ámbito MangaDex en la misma transacción. Chrome importó una obra TEST sin vínculo, confirmó la asociación en `/title/TEST-S4-LINK`, comprobó el resumen en la misma ruta y abrió MangaDex desde **Ver capítulos**. El render fue el de la ficha habitual, con un transporte de fixture y cero red externa.
- Chrome ejecutó la exportación de producción e importó un v13 con MangaDex, Kitsu, TMDB y Tu lista en un perfil descartable. Comprobó el capítulo 2,5 y el episodio 2 marcados en sus rutas directas, gates cerrados, ausencia de MediaReview y cero solicitudes externas o de arte. Evidencia local en `.expo/manga-s4-r01-production-check`.
- En la comprobación inicial, la sonda Android pasó la regresión con transporte simulado y `adb devices -l` devolvió una lista vacía.
- El usuario confirmó la aceptación manual satisfactoria en Web y la aprobación externa de S4-R01. La comprobación manual Android y la sonda nativa no se ejecutaron. Por decisión expresa del usuario, ambas quedan fuera del alcance de aceptación de desarrollo. Se cierran 4.3 y 4.4 con el alcance ajustado, las pruebas deterministas aprobadas, el sondeo Web documentado y los gates cerrados.
- Pasaron 18 pruebas focalizadas de transporte, inventario, operaciones locales y backup, las dos comprobaciones de Chrome, TypeScript, OpenSpec estricto y whitespace.

### Comprobación manual Web de la ficha

Generar el archivo y arrancar Metro desde la raíz del repositorio en PowerShell.

```powershell
node docs/testing/manga-editorial-chapter-guides/s4-web-backup.cjs .expo/manga-link-check.json link
$env:EXPO_NO_DOTENV='1'
$env:EXPO_OFFLINE='1'
$env:EXPO_PUBLIC_MEDIA_REVIEW='0'
$env:EXPO_PUBLIC_MANGADEX_LINK_TEST='1'
npm run web -- --localhost --port 8261
```

1. En un perfil privado o descartable, abrir `http://localhost:8261/ajustes`, pulsar **Importar biblioteca** y elegir `.expo/manga-link-check.json`.
2. Abrir `http://localhost:8261/title/TEST-S4-LINK`. Confirmar que el resumen empieza en **Tu lista**. Elegir **Vincular guía MangaDex**, pegar `12000000-0000-4000-8000-000000000001`, pulsar **Verificar vínculo** y luego **Confirmar vínculo MangaDex**.
3. Sin recargar, comprobar **Guía MangaDex** y **Cobertura sin acreditar** en el resumen. Pulsar **Ver capítulos** y comprobar que abre la fuente MangaDex. En la pestaña Red, verificar que el recorrido solo usa recursos locales.

### Comprobación manual Android del transporte (pendiente antes de distribución pública)

Usar un emulador descartable con un build de desarrollo. `adb devices -l` debe listar el emulador. En una terminal nueva desde la raíz del repositorio, ejecutar:

```powershell
$env:EXPO_NO_DOTENV='1'
$env:EXPO_OFFLINE='1'
$env:EXPO_PUBLIC_MEDIA_REVIEW='1'
$env:EXPO_PUBLIC_MANGADEX_LINK_TEST='0'
$env:EXPO_PUBLIC_MANGADEX_ANDROID_PROBE='1'
npm run android
```

1. En el menú de MediaReview del emulador, pulsar una vez **Comprobar transporte Android · hasta 3 consultas**. El diagnóstico usa el transporte de React Native con el User-Agent configurado `DespuesLaVeo-Android-DEV/1`. Hace como máximo un detalle, un Aggregate y una página de Feed de 20 filas, con 1 segundo entre peticiones y 15 segundos de timeout por petición.
2. Guardar el informe seleccionable, la versión de Android y el modelo del emulador. El informe distingue HTTP, tipo de contenido y resultado. HTML, cualquier error de transporte o HTTP inesperado detienen el recorrido. Si hay un bloqueo, conservar el informe y dar por terminada la comprobación.
3. Para la comprobación visual aislada en el mismo menú, usar **Abrir descarga MangaDex TEST**. Este flujo usa fixtures. El diagnóstico no escribe inventario, mantiene cerrados los gates y no sustituye la aceptación Android release.
