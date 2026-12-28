# Validación R1 de DespuésLaVeo Android

Boundary `main` en `fd4fe12f207058ae48c81df564dd356222e93db9`. Solo se acredita la preparación 1.1–1.4.

| Comprobación | Resultado |
| --- | --- |
| Resolución de la configuración pública Expo con dotenv e inlining deshabilitados | PASS. `com.zekito.despueslaveo`, `1.0.0`, `versionCode=1`. Las instrucciones de firma y verificación quedaron en la guía del propietario. |
| `node docs/testing/android-public-release/r1.cjs` | PASS. Selector y exclusión de Metro, gates ante transporte simulado, búsqueda, refresh y política de imágenes. Exportación y parseo V14 con SQLite sintético, conservando referencia, nota y arte original de la base y omitiendo el arte de la copia. |
| Credenciales TMDB, secciones 1 y 5 | PASS. Servicio, transporte, validación, no filtración del canario en el harness y créditos por inspección de fuente. Se actualizó la sección 5 para reconocer los enlaces públicos añadidos en R1. |
| Historial y backup, `consumption-history/s1.cjs` | PASS. Migración y rollback, fechas, proyección y Backup V14. |
| Credenciales TMDB, sección 3 | Falla preexistente reproducida en el boundary limpio. El chequeo estático prohíbe cualquier `console.warn` en el layout de producción, que ya registra el fallo del mantenimiento local. |
| Portadas MangaUpdates, sección 4 | Falla preexistente reproducida en el boundary limpio. La aserción de clasificación en `sqliteAndResave` espera `one-shot` y recibe `null`. El control focalizado nuevo pasó. |
| TypeScript y OpenSpec | PASS. `tsc --noEmit`, change en estricto y 33 especificaciones vigentes en estricto. |
| Patch | PASS. Whitespace y aplicación y reversión sobre el boundary con índice y objetos temporales. El índice real se conserva. |

## Decisiones y alcance acreditado

- El perfil de distribución Android seleccionado mediante `DLV_ANDROID_PUBLIC_RELEASE=1` conserva la biblioteca offline y las integraciones de desarrollo. Las consultas TMDB y MangaUpdates quedan cerradas en el perfil público. Kitsu y MangaDex mantienen sus gates de producción cerrados. El perfil también omite arte remoto, incluidos campos de imágenes de snapshots exportados.
- El inventario de permisos conserva los puntos pendientes de TMDB/JustWatch, MangaUpdates, Kitsu y MangaDex. R3 debe resolver las condiciones que afecten a los datos restaurados y a las copias efectivamente distribuibles. Los avisos definitivos de dependencias nativas deben corresponder al APK aceptado.
- Se reutilizan S4 de anime y manga, S1–S3 de Historial, S3 de Calendario y la evidencia técnica original de MangaUpdates Android. Las pruebas de este bloque usan inspección de configuración, Node y SQLite, con comprobaciones de UI por fuente. No acreditan renderizado en dispositivo.
- R2 conserva la compilación e inspección del APK firmado, el canario en el artefacto y logs, la aceptación física, el recorrido offline integrado y la sonda MangaDex. R3 conserva el cierre documental y la aprobación del tag y GitHub Release. En R1 no se creó una clave, no se firmó un APK y no se usó un dispositivo personal.

## R1-R01

- El perfil público fija `android:allowBackup="false"` y configura exclusiones para Android 11 y anteriores, copia en nube y transferencia entre dispositivos desde Android 12. Las reglas excluyen los dominios de datos de la app e incluyen la exclusión explícita de `SecureStore`. La privacidad y la recuperación indican usar la exportación voluntaria V14 y explican la variación de fabricante.
- Buscar sin catálogos presenta el alta manual existente. Desde una recomendación conserva su contexto y el retorno. La recomendación oculta el acceso remoto cuando no hay catálogos. Con catálogos disponibles se conserva el flujo previo.
- El README recupera la presentación visual, la motivación del autor, las funciones y la arquitectura, y conserva la guía de distribución pública.
- PASS `r1-r01.cjs` y `r1.cjs`. Se comprobaron las reglas XML escritas en un directorio temporal, el estado de Buscar por inspección de fuente y el comportamiento de los gates y del backup en el harness de R1.
- PASS `expo config --type introspect` con y sin perfil público. La variante pública resuelve `allowBackup=false` y las dos referencias XML propias. Desarrollo conserva `allowBackup=true` y las referencias XML originales de SecureStore. La inspección del manifiesto y de los recursos del APK firmado sigue pendiente en R2.
- PASS TypeScript, OpenSpec estricto y whitespace del patch acumulado. Se verificaron aplicación y reversión sobre el boundary original mediante índice temporal.

## Aprobación y checkpoint

El usuario confirmó la aprobación externa definitiva de R1 y R1-R01 y autorizó su checkpoint en la rama `feat/prepare-android-v1-release`. La consulta sobre las condiciones de TMDB ya fue enviada al proveedor y la respuesta sigue pendiente. El gate público de TMDB permanece cerrado.
