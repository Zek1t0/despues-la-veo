## 1. R1 — Preparación del candidato

- [x] 1.1 Fijar identidad, versión, `versionCode`, entradas y comandos de compilación Expo/Gradle y custodia de la firma de distribución. Revisar la configuración y documentar cómo comprobar manifiesto, ABI y huella del certificado.
- [x] 1.2 Inventariar TMDB/JustWatch, MangaUpdates, Kitsu y MangaDex. Registrar por uso la evidencia de permisos, caché, retención, backups, distribución, atribución y derechos de arte, incluidas URLs históricas. Dejar explícita la decisión de alcance y la evidencia todavía pendiente.
- [x] 1.3 Ajustar las superficies productivas al alcance acreditado. Revisar de forma focalizada admisión de MangaUpdates, gates cerrados de Kitsu y MangaDex, rutas directas, refresco, credencial TMDB y exclusión de herramientas y fixtures. Comprobar TypeScript y registrar qué debe verificarse en el APK.
- [x] 1.4 Actualizar README, privacidad, créditos, licencias, soporte y recuperación. Revisar que sus textos correspondan al alcance real, SQLite V11, Backup V14 e importación V1–V14.

Resultados y límites de aceptación en [Validación R1](../../../docs/testing/android-public-release/r1-validation.md).

## 2. R2 — Aceptación Android

- [ ] 2.1 Generar el APK candidato firmado sin secretos ni flags TEST. Registrar commit, entorno, versión, `versionCode`, SHA-256, manifiesto y certificado. Inspeccionar artefacto, preparar los fixtures sintéticos existentes y comprobar que el teléfono de prueba no contiene la instalación ni la biblioteca personal.
  Verificar en el manifiesto y recursos del APK la política pública de Android Auto Backup, las reglas de nube y transferencia y la exclusión de SecureStore según la guía Android.
- [ ] 2.2 Ejecutar un recorrido físico integrado de instalación, actualización V10 → V11, importación V12 y V13 mixto, exportación y restauración V14 y reinicio offline. Verificar conservación de identidad, datos personales, posiciones, marcas y fechas. En el mismo recorrido, comprobar rutas directas, Episodios y Capítulos, desplazamiento V4 en Lista y Mosaico, Calendario, Historial y Estadísticas. Registrar también ausencia de MediaReview, gates efectivos, ausencia de solicitudes automáticas de inventario o arte fuera del alcance y ausencia de credenciales en paquete, logs y copia. Trazar la cobertura a los informes aprobados y registrar cualquier obligación física pendiente.
- [ ] 2.3 Ejecutar la sonda nativa MangaDex prescrita en Android de desarrollo descartable, con User-Agent propio y los límites del archive. Registrar entorno, HTTP, tipo de contenido y resultado. Detenerse ante bloqueo y conservar la evidencia con el gate cerrado.

## 3. R3 — Distribución

- [ ] 3.1 Resolver documentalmente los permisos aplicables al conjunto exacto de capacidades del APK aceptado. Si la resolución obliga a modificar el alcance, actualizar R1, generar un candidato nuevo y repetir solo las comprobaciones afectadas de R2.
- [ ] 3.2 Preparar APK firmado, archivo SHA-256, instrucciones de instalación y actualización, notas y contenido previsto del GitHub Release. Verificar que el paquete corresponda al commit, firma y hash de la aceptación.
- [ ] 3.3 Presentar el commit, APK, hash, expediente de permisos y resultados para aprobación final explícita. Con esa aprobación, crear el tag `v1.0.0` y publicar el GitHub Release. Verificar que el tag apunta al commit aprobado y que el APK publicado coincide con el SHA-256 aceptado.
