# S4 · Regresión integral y aceptación por plataforma

## Checkpoint

Boundary S4 `4f07ef870479041ff2d7195d2ee7f129109600f6` en `feat/anime-editorial-episode-guides`. HEAD y el ref publicado en origin coincidían. Árbol e índice limpios antes de las pruebas. OpenSpec inició en 22/28. SQLite v10 y Backup v12 siguen siendo los contratos evaluados. La evidencia nueva se conserva en `.expo/anime-editorial-s4-evidence/`.

## Matriz

| Tarea | Evidencia |
| --- | --- |
| 4.1 | TypeScript y suites S1–S3 de Kitsu, identidad universal, TMDB, seguimiento, inventario granular, metadata, preferencias y Backup. SQLite descartable verifica importación v1–v11, round-trip v12 de ambas ramas, descriptor fraccionario o ausente, conversión inequívoca, conservación ambigua, colisiones, reimportación, invalidación selectiva y preservación de datos personales y snapshots ajenos. |
| 4.2 | Auditoría HTTP pública directa con 15 GET exitosos en siete obras. Máximo de tres GET por obra, peticiones secuenciales, timeout y sin solicitudes individuales ni descarga de arte. |
| 4.3 | Web real aprobado con Naruto. La aceptación de TEST en Android físico comunicada en S3 es evidencia histórica. ADB detectó cero dispositivos en S4. |
| 4.4 | Exportación Web disponible. Los tests directos de producto verifican bloqueo con el runtime de producción para Web y Android. Las comprobaciones de arte y el gate se evalúan por separado del derecho a usar los datos. |
| 4.5 | Suites compartidas Kitsu y Tu lista y fixture ampliado de 5.000 unidades TMDB. Chrome con MediaReview reprodujo las 3.200 marcas, incluidas 1.200 anunciadas, a 390 px. El DOM tuvo dos botones y cero desborde horizontal. El fallo inducido dejó 500 confirmadas y 520 pendientes. |

### Diagnósticos históricos

El lector del boundary `84d7e8ac3726dc93162b92fe31a583357b3c45a5` rechazó un envoltorio v12 con campo `version` y «Versión de backup no soportada: 12.». En el flujo histórico de Ajustes, el retorno por error de validación precede a la llamada de merge. La prueba del lector se ejecutó sin abrir una base. Evidencia `previous-reader.log`.

El harness `personal-episodic-progress/s4-historical.cjs` devolvió 1 en HEAD y en la copia del boundary anterior. Coincidieron el PASS de `section-2-storage.cjs` y el FAIL del harness histórico `personal-title-rating/section-2-integration-verification.cjs`. Se conservan los diagnósticos previos del fixture SQLite v6 y de la guardia de DB personal del harness de activación documentados en S1 y S2. S4 reprodujo ambos diagnósticos en los logs `historical-sqlite-v6.log` y `historical-activation.log`. Los harnesses afectados se ejecutaron con bases descartables.

## Corpus público Kitsu

Consulta del 7 de diciembre de 2026 en `https://kitsu.io/api/edge`. La corrida inicial con otro cliente HTTP recibió siete respuestas 403. La repetición con curl obtuvo los resultados siguientes. El JSON de evidencia registra rutas y estados, conteos, fechas y presencia de campos. Una fecha o un registro en la relación describe metadata editorial y deja abierta la disponibilidad de reproducción.

| Obra y caso | GET | Declarado / relación / observado | Muestra |
| --- | ---: | --- | --- |
| Naruto, 11, terminado | 2 | 220 / 220 / 20 | 1–20, 2002-10-03 a 2003-02-20 |
| Naruto: Shippuuden, 1555, obra independiente | 2 | 500 / 500 / 20 | 1–20, 2007-02-15 a 2007-07-19 |
| One Piece, 12, en emisión e inventario extenso | 3 | desconocido / 1.410 / 30 | 1–20 y 1.401–1.410. Los diez últimos carecen de fecha, título, sinopsis, relativo y thumbnail informado |
| One Piece: Gyojin Tou-hen, 49281, edición independiente WIT | 2 | 21 / 21 / 20 | 1–20, 2024-11-03 a 2025-03-23. Numeración relativa ausente en 20 |
| Tensei Shitara Ken Deshita 2nd Season, 46917, metadata incompleta | 2 | 12 / 12 / 12 | 1–12, todos sin fechas, títulos, sinopsis, relativo y thumbnail informado |
| Tokidoki Bosotto Russiago de Dereru Tonari no Alya-san Season 2, 49217, anunciado | 2 | desconocido / 20 / 20 | 1–20, todos sin fechas, títulos, sinopsis, duración, relativo ni thumbnail informado |
| Dungeon Meshi 2nd Season, 48948, aún sin estreno según Kitsu | 2 | desconocido / 25 / 20 | 1–20, todos sin fechas, títulos, sinopsis, duración, relativo ni thumbnail informado |

La auditoría lee metadatos JSON, respeta el límite de 20 filas por página y corta cada GET a los 15 segundos. El adaptador cuenta con pruebas deterministas de cancelación, espaciado y 429. El registro de la auditoría no acredita el recorrido completo de los títulos extensos ni la vigencia de los metadatos.

## Reproducción y artefactos

- `regression-status.txt` identifica los harnesses ejecutados con sus códigos de salida. Ejecutar cada ruta con `node docs/testing/<ruta>.cjs`.
- `node docs/testing/anime-editorial-episode-guides/s4-shared-matrix.cjs` reproduce TMDB con 5.000 unidades y relectura offline por UUID, rango inverso, futuros, revisión externa, desmarcado y conservación de fecha manual.
- `s3-web.cjs` se reutiliza para MediaReview. Configurar `EDITORIAL_EVIDENCE_DIR=.expo/anime-editorial-s4-evidence`. `S4_LIVE_TEST=1` selecciona la ruta Web normal con acceso acotado a Kitsu. `S4_WEB_EXPORT=.expo/anime-editorial-s4-web` sirve la exportación estática y prueba su ejecución con un Backup v12 descartable.
- `python .expo/anime-editorial-s4-evidence/kitsu-http.py` reproduce la auditoría HTTP pública. `kitsu-http.json` conserva el resultado observado.
- `node node_modules/expo/bin/cli export --platform web --output-dir .expo/anime-editorial-s4-web` reproduce la exportación Web registrada en `web-build.log`.
- `android\\gradlew.bat :app:assembleRelease --console=plain` desde `android`, mediante `./gradlew.bat`, reproduce la compilación Android release. Los logs distinguen la dependencia que faltaba en caché del reintento con red.

## Android físico pendiente

Usar un cliente de desarrollo y una biblioteca descartable. La aceptación general de S3 queda registrada como tal y no aporta resultados detallados de S4.

1. Con TalkBack activo y fuente ampliada, abrir Episodios en una obra TEST. Alternar Lista y Cuadrícula, buscar, saltar con teclado y comprobar el foco, los indicadores y las áreas seguras en gestos y tres botones.
2. Para la ruta real, usar un título público Kitsu en una biblioteca descartable. Registrar entorno, dispositivo y conteo. Descargar, continuar y actualizar explícitamente. Cancelar una acción y confirmar que se conserva la última guía consistente. Cortar la red, inducir un fallo y verificar la opción de reintento. Restaurar conexión y ejecutar el reintento.
3. Con una página guardada, cerrar y reabrir el cliente sin red. Confirmar lectura local y posición. Si se registran tiempos de descarga, actualización, búsqueda y salto, anotar inventario y modalidad. Los tiempos describen el dispositivo y la ejecución.

## Derechos de uso

Uso, retención, distribución y arte siguen pendientes de autorización aplicable. La auditoría se limitó a metadatos públicos y los resultados técnicos no acreditan esos permisos.

## Web real y evidencia de producción

En Chrome headless sobre Windows, a 390 × 1.000 px y con una biblioteca descartable, Episodios consultó Naruto directamente por HTTPS. La descarga incorporó 80 registros de 220 y la continuación llegó a 140. La actualización y el reintento volvieron a observar 80 y conservaron los 140 locales. Se canceló una actualización bajo latencia simulada. Se reprodujo un fallo bloqueando Kitsu, se comprobó la conservación de los registros y se reintentó al restaurar el acceso. La búsqueda, el salto y la reapertura con acceso a Kitsu bloqueado conservaron la lectura y la página local sin nuevas consultas editoriales. Los cuatro flujos exitosos usaron cinco GET cada uno. El primer intento quedó bloqueado por un filtro demasiado estricto del harness sobre la URL del total. El segundo corrió con el filtro corregido y guardó HTTP, rutas y tiempos en `web-live-network.json` y `web-live.json`.

Mediciones orientativas de ese recorrido en el host Windows AMD64, con 140 registros locales en navegación: descarga **6.517 ms**, actualización **5.328 ms**, búsqueda **528 ms**, salto **779 ms**. Incluyen la observación por polling de Chrome y, en consultas remotas, transporte y escrituras. En SQLite de Node, el fixture de 5.000 midió 4.812 ms para la primera carga y 11.325 ms para cuatro operaciones de navegación en esa ejecución. Ese fixture permite contar filas y lecturas, y sus tiempos no representan la UI ni Android. No se aplicaron umbrales de latencia.

Chrome también ejecutó la exportación Web de producción. Tras importar un Backup v12 descartable, la ruta sensible requirió revelación explícita y la guía mostró nueve unidades locales con cobertura desconocida. El control remoto permaneció cerrado y el registro capturó cero solicitudes externas. La matriz Web TEST registró cero tráfico editorial externo y verificó que el arte local apareciera solo al revelar. La comprobación de viewport, foco, Enter y zoom CSS pertenece a Chrome.

## Inventario del parche S4

- `docs/testing/anime-editorial-episode-guides/s3-web.cjs` amplía el harness, con variantes para Web real y exportación estática.
- `docs/testing/anime-editorial-episode-guides/s4-shared-matrix.cjs` amplía la matriz de repositorio con TMDB de 5.000 unidades.
- Este informe y `openspec/changes/add-anime-editorial-episode-guides/tasks.md` registran resultados y avance.

## Build Android y estado de S4

La compilación Android `assembleRelease` con MediaReview deshabilitado finalizó correctamente. El primer intento offline carecía de `lint-gradle:31.11.0`. El reintento con red completó también lint y empaquetado. El APK local `android/app/build/outputs/apk/release/app-release.apk` contiene manifiesto, DEX y bundle Android. Se verificó la integridad ZIP y se registró su SHA-256 y ABI en `android-apk.json`. El proyecto local usa la firma de depuración para esa variante. ADB no detectó dispositivos y el APK queda sin prueba de ejecución.

OpenSpec queda en **25/28**. Se completaron **4.1, 4.2 y 4.5**. **4.3** queda abierta por aceptación física adicional. **4.4** queda abierta por verificación de los gates y lectura local en ejecución Android release. **4.6** queda pendiente de revisión externa y aceptación final.

## Cierre integrado de desarrollo · 14 de diciembre de 2026

La revisión externa acumulada fue favorable y verificó los hashes de los 36 archivos nuevos. El diff local entre el boundary global `d3f1c2e82ec87ab9d8ba99dd8e7b6d3a8d87977e` y el checkpoint C `e0738c196337717cb62cf2c46938b12297a21dcc` coincide en 61 archivos, 6718 inserciones, 316 eliminaciones y 36 altas. HEAD, upstream y la rama consultada directamente en origin coincidían antes del cierre documental. El usuario aceptó el alcance de desarrollo.

| Etapa | Evidencia consolidada |
| --- | --- |
| [A](a-validation.md) | Chrome TEST y aceptación visual de V4 en Android físico. Checkpoint `9648fa0fc37ddf9ef2ea5ee633033b2db3f32071`. |
| [B](b-validation.md) | Chrome TEST y aceptación física de las ocho comprobaciones originales y las cuatro adicionales. Checkpoint `1c7fff2f10da5b6a2646dd3e7a5c804f6b2e90e2`. |
| [C](c-validation.md) | Regresiones de sesión, Chrome TEST, consultas autorizadas, trazas orientativas en Android de desarrollo y ejecución Web de producción. Compilación, firma e integridad verificadas para el APK V4/C. |
| S4 | Web real con Naruto, regresiones, corpus HTTP y evidencia física de TEST reutilizada de S3 y A–C. |

**4.3** se cierra con la evidencia multiplataforma aceptada. La repetición física de la matriz de descarga y los casos sin resultado físico individual, como TalkBack en la matriz final, quedan sin acreditar. **4.4** se cierra para desarrollo con la ejecución Web de producción y el artefacto Android inspeccionado. **4.6** consolida la revisión externa, los checkpoints y la aceptación del usuario. OpenSpec queda en **43/43** bajo los criterios actualizados.

### Requisito obligatorio antes de distribución pública

- [ ] Ejecutar el APK candidato en un emulador o dispositivo con almacenamiento descartable, sin reemplazar la aplicación personal ni reutilizar su biblioteca.
- [ ] Importar el fixture Backup v12 y verificar la lectura local de la guía restaurada y el desplazamiento exterior e interior en Lista y Mosaico.
- [ ] Comprobar en Android release el gate remoto Kitsu cerrado, la ausencia de MediaReview y la ausencia de solicitudes automáticas de episodios o arte no autorizado. Registrar versión, hash, entorno y resultados.

La ejecución de Android release sigue pendiente. El informe C conserva la evidencia del artefacto y la advertencia sobre el identificador compartido y la firma local. Los gates de producción permanecen cerrados y los permisos de uso, retención, distribución y arte pendientes de autorización.
