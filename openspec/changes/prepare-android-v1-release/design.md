## Context

El APK archivado de anime acredita compilación e inspección con certificado debug. Comparte el identificador de desarrollo y precede a SQLite V11 y Backup V14. Los informes de desarrollo acreditan flujos concretos de Web, SQLite y Android, con aceptación física del candidato final pendiente.

## Goals / Non-Goals

- Producir un candidato identificable, verificarlo y preparar su distribución directa.
- Mantener el modelo de datos, la arquitectura y el flujo de credenciales del usuario. Limitar los cambios a configuración, controles de producción y documentación.

## Decisions

### R1 — Preparación del candidato

- **Compilación e identidad.** Usar la configuración Expo/Gradle del proyecto. Fijar `app.json`, `versionName` 1.0.0 y un `versionCode` inicial compatible con cualquier distribución anterior del paquete. Usar `com.zekito.despueslaveo` como identidad pública prevista y verificarla antes de la primera firma. Documentar la generación nativa desde el commit, lockfile, versiones Node/JDK/SDK/Gradle, comandos, ABI y entradas de entorno. Verificar manifiesto, permisos, firma y artefacto. La reproducibilidad se refiere al procedimiento y sus entradas. El SHA-256 identifica el binario aceptado.
- **Firma y aislamiento.** Usar una clave de distribución custodiada fuera del repositorio, con copia de recuperación y acceso restringido. Registrar la huella pública. El dispositivo de aceptación usa almacenamiento descartable y queda libre de la instalación personal. Una actualización de prueba conserva identidad y firma en ese entorno.
- **Producción.** Revisar `app/_layout.tsx`, `app/dev`, `src/dev/mediaReview`, la configuración de empaquetado y los consumidores de gates. Separar fixtures y herramientas del APK y comprobar el acceso directo. Revisar `src/providers/tmdb/credential` y el transporte. Usar un canario para inspeccionar artefacto, logs y Backup V14 sin exponer credenciales reales.
- **Proveedores.** Inventariar TMDB y JustWatch, MangaUpdates, Kitsu y MangaDex por uso. Registrar fuente oficial, fecha, cláusulas o autorización, búsqueda/detalle, refresh, snapshots, caché, retención, exportación/importación y distribución, atribución, límites y arte por separado. Revisar visualización, solicitudes, caché y exportación de URLs históricas. Kitsu y MangaDex conservan cerradas sus puertas remotas de producción. MangaUpdates está habilitado en Android en el boundary. Si su alcance remoto público no queda acreditado, limitarlo mediante la admisión existente. Si falta evidencia para otra capacidad, acotar el uso afectado y comprobar rutas directas, refresco y restauración antes de congelar el candidato.
- **Documentación.** Actualizar `README.md` y `app/settings/about.tsx`, y preparar privacidad, créditos, licencias/avisos, soporte e instrucciones. Distinguir datos locales de solicitudes de terceros y explicar credencial, copias, borrado, merge y limitaciones del downgrade.

### R2 — Aceptación Android

- Usar como evidencia previa los informes S4 de anime y manga, S1–S3 de Historial, S3 de Calendario, las comprobaciones de credenciales y la aceptación técnica Android de MangaUpdates en su alcance original. Registrar para cada obligación qué evidencia se reutiliza y qué se comprobó en el candidato.
- Recorrer en un teléfono físico aislado la instalación limpia, actualización desde V10 compatible, importación V12 y V13 mixto, exportación y restauración V14, reinicio y lectura offline. Usar copias sintéticas y verificar IDs, marcas, fechas, posición manual y campos personales. Comprobar rutas directas, Episodios y Capítulos, desplazamiento interior/exterior en Lista y Mosaico, Calendario, Historial, Estadísticas, retorno con ancla, gates y red. Registrar entorno, versión, commit, hash, resultados e incidencias. Las regresiones históricas de rollback, idempotencia y fallos se reutilizan cuando el código correspondiente conserva su contrato.
- Ejecutar la [sonda prescrita de MangaDex](../../../docs/testing/manga-editorial-chapter-guides/s4-validation.md) por separado en Android de desarrollo descartable. Registrar User-Agent propio `DespuesLaVeo-Android-DEV/1`, entorno y resultado de hasta tres consultas, con parada ante bloqueo. La sonda no escribe inventario ni habilita el transporte productivo.

### R3 — Distribución

- Vincular expediente de permisos, evidencia de aceptación, commit y hash. Si una corrección cambia el binario, generar el nuevo hash y comprobar las superficies afectadas antes de pedir aprobación.
- Preparar localmente APK, SHA-256, instrucciones y notas. Solicitar una aprobación explícita que identifique commit y APK. Solo entonces crear el tag `v1.0.0` en ese commit y publicar en GitHub Releases el mismo APK y su checksum.

## Risks / Trade-offs

- **Firma o paquete incompatible.** Confirmar identidad y huella antes de instalar. La migración del usuario desde una instalación de desarrollo con certificado distinto se apoya en un backup exportado y una restauración verificada.
- **Exposición de datos o derechos pendientes.** La elegibilidad técnica se registra separadamente de la autorización aplicable. Los cambios de admisión preservan la lectura local autorizada y los datos personales.
- **Recuperación.** La versión conserva SQLite V11 y Backup V14. Ante un problema, conservar una exportación actual y la copia previa a la migración. Para recuperar con una app anterior, usar una copia compatible en un entorno separado, evitando un downgrade en sitio o un reinicio destructivo. Para una corrección pública posterior, mantener paquete y certificado y aumentar `versionCode`.
