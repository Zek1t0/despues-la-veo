# Validación del bloque C.1–C.3

Boundary C `1c7fff2f10da5b6a2646dd3e7a5c804f6b2e90e2` en `feat/anime-editorial-episode-guides`. Coincide con el checkpoint B publicado. Tras normalizar únicamente los finales de línea de dos resultados históricos con contenido idéntico a HEAD, el árbol y el índice estaban limpios. Se cerró B.5 antes de comenzar y OpenSpec quedó en 34/43.

## Diagnóstico y cambios locales

La línea base confirma que el coste se concentra en lecturas. El plan de navegación de Kitsu buscaba el prefijo calificado de la tabla de referencias por cada unidad candidata. El agregado editorial materializaba episodios JSON y después recorría esa tabla por cada unidad durable. La escritura individual ya estaba cerca de 1 ms en la base descartable.

- Las lecturas de página, conteo y ancla de Kitsu reutilizan los mismos predicados. La pertenencia se resuelve con una subconsulta de IDs calificada por propietario, anime y proveedor. El plan usa la clave de referencias y busca las unidades por propietario y UUID. Conserva los resultados y el orden editorial, incluida la prioridad de números ausentes al final. Los rangos estrechos conservan la consulta previa para evitar construir una lista de todo el ámbito en ese recorrido.
- El agregado separa recuento durable y decisiones de fechas editoriales. Parte de las observaciones JSON y busca cada identidad episódica mediante la clave completa que incluye el ID externo. Ambas ramas se leen en la misma transacción. Se mantienen observaciones parciales, fechas conservadas, falta de información y vigencia por observación.
- La proyección de fechas se reutiliza mientras coincidan el snapshot y el intervalo de vigencia. Cambios de snapshot, vencimiento o retroceso de reloj vuelven a derivarla. Los cambios personales releen sus recuentos sobre la base confirmada. Las ventanas siguen acotadas a 40 filas y el detalle editorial conserva su proyección por ventana.
- Se conservan las recargas confirmadas después de mutaciones. Se descartaron el optimismo de UI, los cambios de esquema y la memoización de tarjetas sin medición equivalente de React. Durante una sesión editorial, la pantalla actualiza solo los recuentos de descarga y reconcilia la proyección al terminar.

### Node SQLite en Windows

AMD Ryzen 5 5600, Node 24.23.0, SQLite 3.54.1, tres repeticiones por tamaño sobre bibliotecas descartables con metadata. El resumen frío usa una proyección nueva en cada repetición. La lectura posterior a la marca reutiliza su conexión y snapshot. Las ventanas incluyen conteo y resolución de posición cuando corresponde. Las cifras son medianas en ms, con mínimo y máximo entre paréntesis. Una reducción negativa indica que la mediana aumentó. Los tiempos submilisegundo son sensibles a variación del host.

| Unidades | Operación | B | C | Reducción |
| ---: | --- | ---: | ---: | ---: |
| 12 | Restaurar por UUID | 0,69 (0,61–1,45) | 0,57 (0,56–1,30) | 18,24 % |
| 12 | Saltar a última página | 0,39 (0,38–0,45) | 0,38 (0,33–0,38) | 2,61 % |
| 12 | Buscar por título | 0,38 (0,33–0,40) | 0,38 (0,36–0,38) | 0,83 % |
| 12 | Resumen en frío | 0,72 (0,40–2,71) | 0,51 (0,51–2,89) | 29,04 % |
| 12 | Resumen tras marcar | 0,37 (0,33–0,39) | 0,44 (0,44–0,48) | -21,50 % |
| 12 | Marcar y confirmar | 0,87 (0,85–1,42) | 1,06 (1,00–1,40) | -22,02 % |
| 12 | Desmarcar y confirmar | 0,90 (0,85–0,90) | 0,87 (0,76–0,91) | 3,26 % |
| 12 | Resolver rango | 0,43 (0,42–0,83) | 0,48 (0,42–0,82) | -11,07 % |
| 500 | Restaurar por UUID | 46,03 (45,39–46,19) | 3,19 (3,01–3,48) | 93,08 % |
| 500 | Saltar a última página | 30,46 (29,53–33,65) | 1,77 (1,76–1,82) | 94,20 % |
| 500 | Buscar por título | 4,67 (4,62–4,74) | 1,52 (1,52–1,55) | 67,46 % |
| 500 | Resumen en frío | 11,87 (11,21–12,50) | 3,52 (3,31–4,04) | 70,36 % |
| 500 | Resumen tras marcar | 10,80 (10,34–10,81) | 2,42 (2,01–2,46) | 77,55 % |
| 500 | Marcar y confirmar | 1,16 (0,99–1,23) | 1,00 (0,88–1,05) | 13,79 % |
| 500 | Desmarcar y confirmar | 1,15 (1,07–1,16) | 0,87 (0,83–1,17) | 24,41 % |
| 500 | Resolver rango | 0,72 (0,72–0,88) | 0,70 (0,70–0,71) | 1,81 % |
| 5000 | Restaurar por UUID | 4309,02 (4210,36–4341,60) | 28,39 (27,64–29,83) | 99,34 % |
| 5000 | Saltar a última página | 2802,36 (2797,13–2958,84) | 16,50 (16,47–16,67) | 99,41 % |
| 5000 | Buscar por título | 356,71 (348,83–372,70) | 13,10 (12,91–13,44) | 96,33 % |
| 5000 | Resumen en frío | 933,76 (909,28–935,81) | 30,48 (28,42–31,47) | 96,74 % |
| 5000 | Resumen tras marcar | 923,73 (901,30–931,65) | 17,95 (17,87–18,07) | 98,06 % |
| 5000 | Marcar y confirmar | 1,21 (1,11–1,41) | 0,95 (0,94–1,00) | 21,26 % |
| 5000 | Desmarcar y confirmar | 1,08 (0,98–1,24) | 0,91 (0,89–1,10) | 15,92 % |
| 5000 | Resolver rango | 3,64 (3,50–3,95) | 3,51 (3,24–3,84) | 3,54 % |

Los digests coinciden en los tres tamaños para IDs ordenados, página, conteo, búsqueda, rango y los recuentos editoriales y personales registrados. Los JSON incluyen las muestras, conteos de filas, planes SQLite y tiempos separados de snapshot, agregado, conteo, ventana y ancla. Las pruebas S2/S3 complementan la equivalencia con fracciones, repetidos, ausencia de numeración, revisiones, conservación de fechas, filtros, vigencia, reinicio offline y operaciones por fuente. Los resultados de Node no representan renderizado React ni latencia de un dispositivo.

`transactions-node.json` añade la traza optativa `C_TRACE_TRANSACTIONS=1`. Para marcar en 5.000 unidades, se observaron medianas de 0,013 ms hasta entrar en la transacción, 0,40 ms en su cuerpo y 0,82 ms en el commit. La primera cifra recoge el tramo previo al inicio, incluida la cola bajo este recorrido serial. La duración bajo contención real, el coste aislado de renderizar y la latencia de selección provisional de la interfaz requieren medición aparte.

## Descarga continua

Una autorización ejecuta hasta 25 GET o 45 segundos, con reserva de cinco GET antes de empezar cada bloque. El callback previo al transporte contabiliza intentos, incluidos auxiliares, bordes y reintentos. El reloj cubre cola, espaciado y espera por Retry-After. El cliente conserva el espaciado de un segundo, timeout por solicitud, máximo de 20 filas por página, continuidad y gates existentes. Un GET en cola abortado retorna a su observador y su turno se omite sin emitir tráfico.

Cada bloque completo se confirma atómicamente antes de anunciar registros y encadenar la continuación. El siguiente bloque contrasta las revisiones de ambos registros con las devueltas por el commit propio y vuelve a comprobar propietario y referencia. Una contradicción invalida la continuación. Cancelar conserva los bloques confirmados, incluso si la cancelación coincide con el commit. El último bloque consistente se conserva también ante un fallo. En la región de operaciones V4 se muestran los registros confirmados y, cuando se conoce, el conteo de la relación. La autorización de continuación es explícita tras detenerse la sesión.

La prueba de 500 registros confirma 80, 140, 200, 260 y 320 con un clic y 25 GET, y completa la relación al continuar. Hay pruebas de total desconocido, límite temporal, 429, cancelación en cola, durante una respuesta y al confirmar, fallos después de dos bloques, contradicción, reanudación y cambios externos de revisión y referencia. S1 confirma el gate cerrado y el aislamiento del transporte de TEST.

## Reproducción y evidencia

- Desde la raíz, ejecutar `node docs/testing/anime-editorial-episode-guides/c-benchmark.cjs 3`. Para B, ejecutar el mismo harness en una copia del boundary C publicado, con las mismas dependencias y corpus. `baseline-node.json` y `optimized-node.json` guardan los resultados. `baseline-s3.log` conserva la primera regresión del checkpoint.
- Ejecutar desde la raíz `node docs/testing/anime-editorial-episode-guides/c-session.cjs` y los harnesses `s1-editorial.cjs`, `s2-repositories.cjs`, `s3-repositories.cjs` y `s4-shared-matrix.cjs` del mismo directorio.
- Ejecutar la prueba Chrome `s3-web.cjs` con `EDITORIAL_EVIDENCE_DIR=.expo/anime-editorial-c-evidence`. El calendario del transporte de los fixtures está simulado. La fase de C no usó un proveedor real para medir rendimiento.
- TypeScript con `node_modules/.bin/tsc.cmd --noEmit`. Exportación Web con `node_modules/.bin/expo.cmd export --platform web --output-dir .expo/anime-editorial-c-web-final`. Validación con `openspec validate add-anime-editorial-episode-guides --strict` y `openspec validate --specs --strict`.

Pasaron TypeScript, exportación Web, sesiones de C, suites S1–S3, matriz TMDB de S4 y Chrome TEST integrado. El escenario parcial de Chrome persistió 320 de 380 registros automáticamente y terminó con Continuar. La regresión integrada repitió selección entre páginas, operación de 3.200 con 1.200 anunciados y el fallo inducido de segundo lote con 500 confirmadas y 520 pendientes. Chrome registró cero solicitudes externas. La pasada focalizada `EDITORIAL_B_CONTINUOUS_TEST=1` volvió a verificar el scroll delimitado, la geometría de selección y la ficha por fuente. El primer recorrido integrado falló al iniciar la descarga. Tras invocar los temporizadores de sesión sin enlazarlos al objeto de reloj, la repetición pasó.

### Comparación física pendiente

Usar el mismo Android y el mismo cliente de desarrollo en ambas revisiones, con `EXPO_PUBLIC_MEDIA_REVIEW=1` y `EXPO_NO_DOTENV=1` al ejecutar `npx expo start --dev-client --lan --port 8236`. Usar MediaReview y bases descartables. Registrar modelo, versión Android, escala de fuente, tamaño del corpus, si la primera apertura es fría y si hay red real o fixture. En cada corrida, alternar Lista/Mosaico, seleccionar, marcar y desmarcar una unidad con fecha, buscar, saltar a la última página, cerrar y reabrir para recuperar el ancla. Capturar la interacción y el primer frame estable con Perfetto o grabación a tasa conocida. Repetir al menos tres veces con los mismos datos y reportar mediana y rango. Para la comparación editorial de 500 registros, usar la misma semilla y separar la espera del transporte de los commits realizados. Registrar por separado los tiempos SQL y React que permita observar el cliente de desarrollo. La aceptación física de B se conserva como antecedente funcional. Quedan pendientes muestras comparables de render, primer frame y latencia de extremo a extremo en Android.

## Archivos y estado

- Repositorios y transporte en `kitsuInventory.ts`, `granularLocalNavigation.ts`, `editorialOperation.ts` y `client.ts`.
- Integración de operación V4 en `GranularScreen.tsx` y corpus TEST de continuación en `kitsuGranularFixture.ts` y `s3-web.cjs`.
- Harnesses nuevos `c-benchmark.cjs` y `c-session.cjs`, cierre documental de B y actualización de `tasks.md`.

C.2 y C.3 completas. OpenSpec queda en 36/43. C.1 permanece abierta por las trazas comparativas de plataforma pendientes. C.4–C.6, 4.3, 4.4 y 4.6 conservan su estado previo. La verificación del harness de importación de producción y la ejecución del APK release siguen pendientes.

## Revisión posterior de C.1–C.5

La revisión externa aprobó las optimizaciones de SQLite. Verificó los digests en los tres tamaños, la integridad del ZIP y los hashes de los tres archivos nuevos del patch anterior.

### C-R01 y C-R02

- La región V4 distingue el resultado confirmado de la sesión y la vigencia del inventario que sigue disponible. Muestra finalización, detención por límite, cancelación, actualización cancelada, fallo recuperable o reinicio requerido. El botón Continuar se basa en la continuación durable de la lectura final. Los recuentos del resultado describen registros observados en el recorrido.
- Chrome TEST verificó que cancelar una actualización antes del primer commit conserva la guía de 12 unidades. Una pasada focalizada con invalidación externa verificó que la actualización se detiene, se vuelven a leer las 12 unidades y se puede reintentar.
- `c-session.cjs` verificó un Retry-After de 10 segundos con menos de 10 segundos restantes, una nueva autorización durante esa espera sin emitir GET, vencimiento con respuesta pendiente y en cola, vencimiento después de un commit, y cancelación previa al primer commit de una actualización de una guía completa. Conserva la matriz de 25 GET, 45 segundos, cinco GET por bloque y commits por bloque.

### Evidencia Web y proveedor

- La regresión integrada de Chrome TEST pasó con cero solicitudes externas. Volvió a comprobar la operación de 3.200 unidades con 1.200 anunciadas, el fallo del segundo lote y la restauración de la navegación. Las pruebas SQLite S1–S4 afectadas pasaron sobre bases descartables.
- En Chrome Web de desarrollo, una acción explícita para Kitsu `anime/1` obtuvo tres GET con HTTP 200 en unos 2,53 segundos. La captura posterior a la reconciliación muestra 26 registros observados, 26 unidades durables, relación y cantidad declarada de 26 y resultado Descarga finalizada. Un bloque confirmado. El JSON original muestreó los recuentos antes de que estuviera lista esa proyección y registró ceros. Se conserva junto con la captura y `real-cowboy/verified-outcome.json`. El harness ahora espera la proyección antes de tomar la muestra. Una pasada anterior con `anime/11` registró 18 GET y respuestas en `web-live-network.json`, con timeout de la aserción de estado. Se conservó ese registro como evidencia HTTP parcial.
- Uso, retención, distribución y arte continúan sujetos a los permisos aplicables. Las pruebas de desarrollo no habilitan el acceso remoto en producción.

### Comparación de interfaz

El checkout aislado de B está en `C:/Users/elias/.codex/worktrees/anime-editorial-b-baseline/despues-la-veo`, en HEAD separado y sin publicar cambios. Metro no sirvió el bundle al resolver el enlace entre unidades en ese checkout. Se preparó una segunda copia descartable de B mediante `git archive` en `.expo/c-baseline-browser`, con las mismas dependencias locales. Se copiaron únicamente el harness y las dos piezas de instrumentación TEST a las copias de B. El código de producción de B proviene del boundary original.

`EDITORIAL_PERF_TEST=B` o `C` activa la comparación en Chrome a 390 × 900 px. Usa inventarios Kitsu locales de 12, 500 y 5.000 filas, `Profiler` de React y dos frames consecutivos con la condición esperada. El tiempo de extremo a extremo incluye la acción, la reconciliación y el primer resultado estable observado por el harness. Los eventos de render se guardan separados de las trazas SQL de Node. El salto no aplica al fixture de 12 filas porque cabe en una página. `contention-B.json` y `contention-C.json` registran restauración en cola tras un agregado y dos lecturas de ventana. Se mantienen los JSON de Node originales.

Con 5.000 unidades, la mediana de espera hasta comenzar la transacción bajo esa cola controlada en Node fue de 5.896 ms en B y 74 ms en C, con rangos de 5.799–6.947 ms y 72–76 ms respectivamente. Son tres muestras por revisión. La cola inyectada representa una combinación reproducible de lecturas del mismo ámbito y deja fuera el planificador gráfico y el transporte.

### Producción Web

El selector de archivos y el diálogo de confirmación se operaron mediante CDP y se verificó el resultado de la importación en el DOM. El error original apareció después de aceptar el backup. El worker de SQLite registró `NoModificationAllowedError` al abrir el handle sincronizado de OPFS, seguido de `Invalid VFS state`. La exportación se probaba con navegaciones completas de muy corta separación y Chrome conservaba el documento anterior en su caché de retorno. Deshabilitar esa caché para el harness y cerrar el documento anterior mediante `about:blank` permitió repetir la prueba del archivo v12 con el mismo perfil descartable. Se mantiene la aserción de un título insertado y la lectura posterior. Ajustes ahora muestra los errores en el resultado Web existente, donde las alertas nativas no eran visibles. Los intentos fallidos y las respuestas del worker se conservan en `production-reopen/production-diagnostics.json`.

Pasó la prueba de la exportación `.expo/anime-editorial-c-production-final/` con el perfil de `production-verified/`. El diálogo v12 fue confirmado, Ajustes mostró un título insertado y la ruta real exigió revelar el contenido sensible. Tras revelar, leyó nueve unidades restauradas, con Consulta en línea deshabilitada y sin controles de descarga o reintento. La ruta real de MediaReview informó que la revisión de desarrollo estaba deshabilitada. CDP registró cero solicitudes externas. La prueba física del APK y su desplazamiento siguen abiertas.

### Android físico y APK

ADB no mostró dispositivos conectados durante la validación. Se generó el APK release de V4 y C con MediaReview deshabilitado y la firma de depuración que ya usa Gradle para el release local. La evidencia `apk-release-verification.json` registra el ZIP, manifiesto, DEX, bundle y hash. La ejecución física es una comprobación aparte.

Ejecutar las dos revisiones de desarrollo en el mismo dispositivo y con el mismo cliente instalado. Reiniciar Metro antes de cambiar de checkout.

```powershell
adb devices -l
adb reverse tcp:8081 tcp:8081
$env:EXPO_PUBLIC_MEDIA_REVIEW='1'
$env:EXPO_PUBLIC_GRANULAR_PROFILE='1'
$env:EXPO_NO_DOTENV='1'
npx expo start --dev-client --localhost --port 8081
```

En otra terminal, capturar el perfil React con el identificador de la revisión en el nombre del archivo:

```powershell
adb logcat -v epoch -s ReactNativeJS | Select-String GRANULAR_RENDER | Tee-Object .expo/anime-editorial-c-evidence/android-C-render.log
```

En MediaReview elegir Seguimiento granular de 12, 500 y 5.000 unidades, seleccionar el fixture Kitsu · 5.000 con el perfil activo y abrir la guía. El perfil usa el tamaño elegido. En cada tamaño repetir tres veces el mismo recorrido, selección de la primera unidad, marcar y desmarcar, buscar 5, cambiar de página si existe otra, reabrir para recuperar el ancla y alternar Lista/Mosaico. La captura de pantalla grabada y la traza de frames permiten medir después sin cronometrar manualmente. Para B usar la copia aislada instrumentada y nombres de salida con sufijo `-B`.

```powershell
adb shell screenrecord --time-limit 120 /sdcard/Download/granular-test.mp4
adb pull /sdcard/Download/granular-test.mp4 .expo/anime-editorial-c-evidence/android-C.mp4
```

En C, completar el recorrido con el fixture parcial. Descargar, observar los bloques confirmados, cancelar una actualización, continuar si el inventario guardó continuación y verificar la guía local. En Lista y Mosaico, deslizar sobre las tarjetas y después sobre los márgenes para comprobar el alcance de cada región. Mantener esta prueba separada de cualquier consulta Kitsu por HTTP.

Para aceptar el release, usar exclusivamente un dispositivo o perfil descartable.

```powershell
adb install android/app/build/outputs/apk/release/app-release.apk
adb push .expo/anime-editorial-c-evidence/production-verified/browser-import-v12.json /sdcard/Download/TEST-v12.json
```

Importar el archivo desde Ajustes y confirmar el informe. Abrir Episodios de la obra TEST mediante la ficha y el selector Guía Kitsu. Verificar lectura local, gate cerrado, ausencia de MediaReview y de descargas automáticas, y desplazamientos de Lista y Mosaico.

### Resultados comparativos de Chrome

La pasada `comparison-stable/` completó tres muestras de cada tamaño en B y en C con los mismos fixtures e instrumento. Se ejecutó Chrome 158.0.8127.109 en Windows AMD64, en el mismo host Ryzen 5 5600 de las mediciones Node. Las cifras son orientativas y contienen latencia de la interfaz, puente de automatización y espera hasta dos frames con el estado esperado. `performance-web-summary.json` separa esas cifras de los commits y del tiempo de render informado por React, con muestras y dispersión por tamaño. La suite funcional comprueba UUID, offset y foco por separado. Las trazas Web agrupan las invalidaciones y recargas dentro de la interacción observada y no las aíslan como fases independientes.

| Operación con 5.000 unidades | Mediana B en ms (mín.–máx.) | Mediana C en ms (mín.–máx.) |
| --- | ---: | ---: |
| Seleccionar | 60 (43–72) | 57 (44–62) |
| Marcar y actualizar vistos | 9871 (9614–12385) | 3842 (3760–3972) |
| Desmarcar y actualizar vistos | 9691 (9563–12459) | 3625 (3553–3684) |
| Buscar | 7978 (7786–10935) | 6311 (6270–6462) |
| Saltar a la página 2 | 8161 (7998–10254) | 3450 (3282–3522) |
| Reabrir en la página anclada | 10395 (10241–13230) | 3291 (3288–3302) |
| Cambiar a Lista | 10306 (10166–14516) | 3123 (3090–3290) |
| Cambiar a Mosaico | 54 (41–61) | 48 (47–52) |

Las reducciones de SQLite se reflejan en varias interacciones Web. Marcar, buscar y recuperar la página siguen tardando segundos en el fixture mayor. Las cifras de navegador se conservan separadas de Node y de Android. La pasada de A y B, ajustada para elegir explícitamente Tu lista en la prueba de A, verificó resumen compacto, independencia de fuentes, alcance del scroll y geometría de selección.

El change permanece en **36/43**. C.1 queda abierta por la comparación física y las fases de interfaz aún no aisladas. C.4 queda abierta por la aceptación de desarrollo en Android y C.5 por la ejecución física del release. C.6, 4.3, 4.4 y 4.6 siguen pendientes.

## Correctivos C-R03–C-R05

El boundary del patch sigue siendo `1c7fff2f10da5b6a2646dd3e7a5c804f6b2e90e2`. Se conservaron las muestras de `comparison-stable/`, las evidencias de C-R01 y C-R02 y la comparación Node aprobada. La copia de B en `.expo/c-baseline-browser` conserva el código funcional de B y el instrumento TEST. `.expo/c-r03-before` conserva C anterior con los marcadores añadidos únicamente para el diagnóstico.

### Cuello de botella y método

- Cada operación Chrome registra un ID, hora previa al comando, eventos reales recibidos por el documento, intervalos de recarga, invalidaciones, cola, transacción, llamadas SQL, bytes aproximados como unidades de código JSON, filas, Profiler de React y condición visible durante dos frames. El intervalo antes del primer evento incluye la espera del automatizador. Por ejemplo, el clic Confirmar en una muestra de marcado optimizada llegó a unos 363 ms del inicio del cronómetro.
- Con `EDITORIAL_WORKER_TRACE=1`, CDP instrumenta únicamente la respuesta local del worker SQLite de TEST. Las marcas de envío, recepción, respuesta y entrega separan ejecución dentro del worker del tránsito de entrada y salida, que incluye clonado y planificación. No se guarda contenido de las filas. Las trazas nuevas no cambian el worker distribuido. Las marcas de la aplicación identifican también decodificación de snapshot, construcción de su índice en memoria, serialización editorial, ancla y el par de frames posterior al commit.
- Los intervalos de cola y las fases solicitadas en paralelo se solapan. `cr04-comparison.json` conserva cada muestra y resume las uniones de intervalos, sin sumar cola a las fases que ya la contienen. El rendimiento SQLite de Node se verifica por separado con `cr04-sql-plan.json`. La ejecución física y la separación fina de SQL y puente nativo requieren el dispositivo.
- La llamada dominante era el recuento de Tu lista que también se necesitaba al abrir la guía. La subconsulta por `entity_id` omitía `owner_id` y EXPLAIN mostraba `SCAN` del índice de referencias por cada unidad. Agregar el propietario correlacionado permite `SEARCH (owner_id=? AND entity_id=?)`. Las claves existentes y la relación foránea garantizan el mismo conjunto de unidades. En Node sobre 5.000 unidades, tres muestras dieron medianas de 755 ms y 3,7 ms para esa consulta exacta. En Chrome la mediana del recuento durante marcado bajó de 2.915 a 7,6 ms. La cola detrás de esa consulta explicaba por qué también parecían lentos inventario e historial.
- En C anterior, buscar causaba dos recargas completas. El reloj y el resultado de ventana compartían una clave que cambiaba al hidratar la evidencia. Además, el benchmark disparaba Lista justo después de que el número de página restaurado era visible. En una muestra de 4,13 s para Lista, una lectura de ventana de la restauración empezó a completarse alrededor de los 3,94 s de ese intervalo. El Profiler acumuló solo decenas de milisegundos para el cambio de vista. Con la separación de recargas, ambos cambios se midieron sin consultas SQLite durante la transición.

### Cambios comprobados

- Búsqueda, filtros y salto reutilizan la estructura y el resumen del mismo propietario, fuente, grupo y día mientras la evidencia siga vigente. La revisión de la ventana se compara con la de la estructura. Una diferencia vuelve a leer ambas y una generación obsoleta deja de publicar. Las invalidaciones del propietario descartan la estructura. La preferencia de ancla se guarda por el mismo camino durable.
- En el fixture largo, búsqueda y salto pasaron de 32 y 16 llamadas de repositorio SQLite a cinco cada una. La metadata se consulta para los UUID de la ventana. La consulta de historial califica los IDs por propietario y proveedor. El recuento de Tu lista sirve también para Desmarcar todos del mismo grupo. Se conserva una ventana de hasta 40 filas.
- El marcado y el desmarcado siguen esperando el commit y reconcilian desde SQLite. Se evaluó aplicar el delta de una marca sin recarga completa. Como la recarga corregida ya bajó de un segundo en la mediana y mantiene la coherencia de recuentos, fechas y filtros ante cambios externos, se conservó como verificación de la operación confirmada.
- Reintentar conserva el intento fallido antes del primer bloque. Chrome TEST reprodujo una guía con 320 registros y continuación previa, hizo fallar Actualizar en el GET auxiliar, y verificó que Reintentar empieza otra actualización y vuelve a detenerse con 320. Continuar después alcanzó 380. Cuando la sesión fallida confirmó bloques y queda una continuación, Reintentar reanuda esa sesión. Se mantienen los presupuestos, Retry-After y la exigencia de reiniciar ante contradicción.

### Comparación Web

Tres muestras por escenario de 12, 500 y 5.000 unidades en las pasadas comparables de B, C anterior y C optimizado. Mismo corpus, host, viewport y condición visible de Chrome. En `cr03-before/` se repitió además el corpus de 5.000 con la instrumentación nueva. `cr04-after/` guarda las muestras optimizadas. Son medidas de interfaz y automatización de este entorno.

| Operación con 5.000 | B mediana (mín.–máx.) ms | C anterior mediana (mín.–máx.) ms | C optimizado mediana (mín.–máx.) ms |
| --- | ---: | ---: | ---: |
| Seleccionar | 60 (43–72) | 57 (44–62) | 72 (71–80) |
| Marcar | 9871 (9614–12385) | 3842 (3760–3972) | 613 (604–629) |
| Desmarcar | 9691 (9563–12459) | 3625 (3553–3684) | 623 (622–672) |
| Buscar | 7978 (7786–10935) | 6311 (6270–6462) | 100 (94–103) |
| Saltar | 8161 (7998–10254) | 3450 (3282–3522) | 181 (178–186) |
| Restaurar | 10395 (10241–13230) | 3291 (3288–3302) | 129 (109–145) |
| Lista | 10306 (10166–14516) | 3123 (3090–3290) | 28 (20–31) |
| Mosaico | 54 (41–61) | 48 (47–52) | 33 (32–35) |

La pasada adicional del worker tiene tres muestras por revisión en `cr03-worker/` y `cr04-worker/`. Al marcar, la mediana dentro del worker pasó de 2.744 a 101 ms, con medianas de tránsito por dirección de 18/96 ms y 5/117 ms. En búsqueda, el trabajo del worker pasó de 5.693 a 36 ms. Esta evidencia separa la causa dominante de la ruta de mensajes. La suma de medianas de las fases no equivale a la mediana total. Hubo una muestra instrumentada de marcado de 1.227 ms. Las trazas, tiempos React, volúmenes, recuentos y dispersión quedan en `cr04-comparison.json`.

Para repetir en Chrome desde la revisión correspondiente, definir `EDITORIAL_EVIDENCE_DIR` con un directorio nuevo y `EDITORIAL_PERF_TEST` con la etiqueta de la revisión. Ejecutar `node docs/testing/anime-editorial-episode-guides/s3-web.cjs`. Para el diagnóstico del worker, añadir `EDITORIAL_PERF_SIZE=5000` y `EDITORIAL_WORKER_TRACE=1`. Usar un puerto diferente por servidor y `EDITORIAL_METRO_CLEAR=1` al cambiar de copia si Metro reutiliza el contexto de rutas. El repro del plan SQL es `node .expo/anime-editorial-c-evidence/cr04-sql-plan.cjs`.

### Recorrido físico unificado

Usar un Android descartable y el mismo cliente de desarrollo para B y C optimizado. Para B abrir `.expo/c-baseline-browser`, que conserva la instrumentación de Android y el código funcional B. Para C usar la raíz actual. La secuencia de Metro y `adb reverse` del apartado anterior sigue en el puerto 8081. Para ambos perfiles capturar `adb logcat -v epoch -s ReactNativeJS` filtrando `GRANULAR_PHASE`, con un archivo por revisión. Los eventos de interfaz, cola, puente hasta el resultado de SQLite, commits y frames comparten ID en TEST. Grabar el recorrido para comprobar el resultado visible sin cronometrar cada fase.

En el mismo recorrido de C, después de las tres muestras por tamaño, abrir el fixture parcial y probar descargar, cancelar una actualización, Reintentar, continuar y volver a leer localmente. Comprobar Lista, Mosaico y alcance de los gestos dentro y fuera del inventario. Comparar después con el APK release en un entorno distinto y descartable, importando el v12 de `cr04-production/browser-import-v12.json` según los comandos anteriores y verificando la guía local y el gate cerrado.

**El APK release de este proyecto comparte el identificador `com.zekito.despueslaveo` con desarrollo y Gradle configura `signingConfigs.debug` para ambas variantes locales. Si el certificado coincide, Android puede reemplazar la aplicación instalada y reutilizar su almacenamiento. Usar un dispositivo de prueba sin la aplicación personal instalada.** `apksigner` verificó el certificado Android Debug del APK nuevo. Su SHA-256 es `2a9d73e3a28ed28adb749ac971ba195487d6a3e443e2ef2a01a82c077e65aa82`. ADB no mostró dispositivos durante el correctivo. No se midió Android físico ni se instaló el release.

Pasaron TypeScript, S1–S4 afectadas, `c-session.cjs`, la regresión integrada de Chrome TEST y el caso específico de Reintentar. Pasó la exportación final Web y su recorrido de producción con importación v12, guía local, gate cerrado y cero solicitudes externas. El APK se compiló y se verificaron ZIP, firma, manifiesto, DEX y bundle. Las mediciones y pruebas usaron bibliotecas descartables.

C.1, C.4 y C.5 siguen abiertas por la evidencia física. OpenSpec permanece en **36/43**.

## Aceptación definitiva de C-R01–C-R05

El 14 de diciembre de 2026 se registró la revisión externa favorable de C-R01–C-R05. El usuario aceptó el rendimiento y dio por terminadas las optimizaciones de este alcance. Cambió el criterio de C.1 a una muestra física por escenario y revisión, con recorridos manuales que pueden diferir. Para C.4 aprobó omitir la repetición física adicional de la matriz integrada.

### C.1 · Observaciones de Android físico

Se extrajeron 2.953 eventos `GRANULAR_PHASE` de `android-B-render.log` y 1.796 de `android-C-render.log`, en el directorio de evidencia de C. Los tres bloques se identifican por la secuencia de aperturas y por las longitudes de los snapshots (2.083.498, 206.641 y 5.111 unidades de código). La traza C corrobora los tamaños de 5.000, 500 y 12 con el evento `kitsu.snapshot.index`.

La tabla transcribe duraciones de tramos `screen.reload` en ms. Los ID permiten localizar cada evento en su archivo. Los valores separados por barra son tramos individuales del mismo recorrido y pueden solaparse. Los datos muestran actividad de interfaz y almacenamiento bajo las condiciones de ejecución manual y no permiten una comparación controlada B/C.

| Corpus | Evento | B | C |
| ---: | --- | --- | --- |
| 5.000 | Primera confirmación | `confirm-2` 18.450,1 | `confirm-2` 661,8 |
| 5.000 | Búsqueda | `search-4` 7.386,0 / 7.390,6 | `search-4` 181,0 |
| 5.000 | Salto | `jump-5` 9.111,8 | `jump-6` 999,3 |
| 500 | Primera confirmación | `confirm-11` 883,9 | `confirm-11` 453,7 |
| 500 | Búsqueda | `search-13` 377,4 / 378,1 | `search-13` 119,2 |
| 500 | Salto | `jump-14` 1.393,9 | `jump-14` 1.023,1 |
| 12 | Primera confirmación | `confirm-19` 699,3 | `confirm-19` 396,4 |
| 12 | Búsqueda | `search-21` 214,0 / 313,5 | `search-21` 86,1 |

Las confirmaciones se identifican por su orden en cada bloque. El evento por sí solo no discrimina marcar de desmarcar. El corpus de 12 cabe en una página y carece de salto. Se conservan los eventos de React, ancla y cola en los logs originales. C.1 queda cerrada según el criterio físico aprobado.

### C.4 · Aceptación de la matriz integrada

C.4 queda cerrada con las pruebas de repositorio, la matriz Chrome TEST, la consulta HTTP autorizada en desarrollo y la aceptación física de B y los recorridos Android efectivamente trazados en C. La descarga continua, las interrupciones de sesión y el reintento quedan acreditados por la matriz automatizada indicada arriba. El usuario omitió repetir en Android físico la matriz adicional de descarga, cancelación, reanudación y errores. Se reutiliza la evidencia por plataforma para 4.3 y se conservan como limitaciones las comprobaciones físicas sin ejecutar.

### C.5, C.6 y checkpoint

El botón TEST de 500 unidades existente se incorpora al patch. `MediaReview` recibe el callback desde `ReviewRoot`, protegido tanto en la ruta como en la raíz por `mediaReviewEnabled()`, que requiere `__DEV__` y `EXPO_PUBLIC_MEDIA_REVIEW=1`. Se retiró un carácter suelto junto al botón en el JSX. La producción Web acreditada conserva el gate cerrado. Se preservan la compilación, firma e integridad del APK ya generado.

El SDK Emulator no enumeró AVD. Se encontró el ejecutable de BlueStacks, sin instancia o configuración descartable verificable en las rutas consultadas. ADB enumeró únicamente un teléfono físico. La ejecución del APK, importación v12, lectura local, gate y exclusión de MediaReview en Android siguen pendientes. No se instaló el APK ni se modificaron datos. C.5 y 4.4 compartirán un recorrido en almacenamiento descartable. C.6 queda preparada con la aprobación y el patch acumulado desde `1c7fff2f10da5b6a2646dd3e7a5c804f6b2e90e2`; su cierre requiere C.5 y verificar el checkpoint publicado.

OpenSpec queda en **38/43**. Permanecen abiertas C.5, C.6, 4.3, 4.4 y 4.6.

## Cierre de desarrollo · 14 de diciembre de 2026

La revisión externa definitiva aprobó C-R01–C-R05 y el usuario aceptó el rendimiento. El checkpoint C `e0738c196337717cb62cf2c46938b12297a21dcc` coincide con HEAD, upstream y la rama consultada directamente en origin.

C.5 queda cerrada para desarrollo con la prueba Web de producción, los gates y la evidencia de compilación, firma e integridad del APK. La ejecución del APK queda diferida por decisión del usuario y es [obligatoria antes de distribución pública](s4-validation.md#requisito-obligatorio-antes-de-distribución-pública). C.6 queda cerrada con C.5 bajo el criterio actualizado, el checkpoint publicado, el diff revisado y las mediciones conservadas. Las trazas físicas siguen siendo muestras orientativas de desarrollo.
