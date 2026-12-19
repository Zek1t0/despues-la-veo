## 1. Adaptador, vinculación y contratos de proveedor

- [x] 1.1 Definir contratos de obra, agrupación, publicación y evidencia. Verificar con fixtures de los tres formatos la semántica de `id`, `others` y `count`, fracciones, números repetidos, especiales y volumen ausente. Incluir Solo Leveling con agrupaciones cuyas publicaciones tienen `isUnavailable` y comprobar que se conservan sin inferir retiro local.
- [x] 1.2 Incorporar el parser de Aggregate con `includeUnavailable=1` y el enriquecimiento acotado por feed. Probar UUID inválido, membresía contradictoria, pertenencia, ausencia de metadata y fecha de publicación de traducción.
- [x] 1.3 Incorporar la confirmación de vínculo y verificar la conversión exacta y reversible de `links.mu` base 36 al ID decimal guardado. Probar el fixture real `6z1uqw7` ↔ `15180124327`, valores por encima del límite entero seguro, tokens inválidos o ambiguos, enlace ausente o contradictorio y búsqueda por título sin asociación automática. Verificar que MangaUpdates sigue resolviendo discovery.
- [x] 1.4 Incorporar transporte inyectable y gates cerrados por defecto. Probar hosts, rutas, JSON válido, POWBlock HTML con y sin HTTP 200, redirección no admitida, timeout, cancelación y cero tráfico externo en TEST.

## 2. Identidad, persistencia y Backup v13

- [x] 2.1 Demostrar el encaje de capítulos en SQLite v10 nuevo y existente con las tablas y restricciones actuales. Comparar esquema antes y después, comprobar referencias foráneas, aislamiento por obra y lectura offline tras reinicio. Detener el avance ante necesidad de DDL o cambio de significado histórico.
- [x] 2.2 Persistir UUID de agrupación y membresías calificadas con commit por revisión. Probar cambio de representante, reintento, UUID repetidos entre ámbitos, números repetidos, split, merge, desaparición, falta de solapamiento y preservación de decisiones ante concurrencia.
- [x] 2.3 Implementar lectura y exportación v13. Verificar envoltorio y bloque obligatorio, pertenencia, conflictos, omisión de dependencias contradictorias y rollback global ante fallo. Comprobar que el backup excluye evidencia local y continuaciones.
- [x] 2.4 Ejecutar la matriz histórica v1–v12 y round-trip v13 mixto sobre bases descartables vacía y poblada. Verificar anime Kitsu y TMDB, capítulos y Tu lista, fechas, desmarcados, enlaces de obra, reimportación idempotente y reversión con copia previa.

## 3. Integración V4 y operaciones granulares

- [x] 3.1 Adaptar las vistas compartidas a Capítulos y Leído. Verificar resumen por fuente, apertura del último ámbito válido, fallback, posición manual, lectura offline y distinción entre agrupaciones conocidas, publicaciones y cobertura sin acreditar.
- [x] 3.2 Integrar Lista y Mosaico, búsqueda, fracciones y volumen opcional. Verificar ventana, orden determinista, ancla, foco y desplazamiento V4 en tamaños estrecho y amplio y con texto ampliado. Comprobar placeholders y cero solicitudes de imágenes.
- [x] 3.3 Integrar marcas y fechas de lectura y el marcado por rango. Probar límites entre páginas, orden ambiguo, retirados locales, revisiones obsoletas, fechas existentes y fallo después de un lote confirmado. Con el fixture de Solo Leveling, comprobar marcado individual y por rango de una agrupación inequívoca con todas sus publicaciones indisponibles. Comprobar regresiones de TMDB, anime Kitsu y Tu lista.

## 4. Descarga, rendimiento y aceptación multiplataforma

- [x] 4.1 Integrar Aggregate con commit atómico y feed con límites explícitos por páginas, filas, tiempo y solicitudes. Probar presupuesto, pausa, reanudación, enlace u offset inválido, ciclos, cancelación, `429` y fallo intermedio con preservación de bloques confirmados.
- [x] 4.2 Verificar con fixtures representativos del corpus el plan SQL, el conteo, la ventana, el ancla y el marcado. Comprobar hidratación por ventana, reutilización de caché por revisión y ausencia de consultas por publicación. Registrar el criterio de rendimiento aplicado y cambios respaldados por mediciones.
- [x] 4.3 Ejecutar el sondeo remoto acotado en navegador Web real, registrar origen, respuesta y límites, comprobar el manejo de HTML mediante fixtures y ejecutar la matriz local sin tráfico externo. Mantener los gates cerrados en Web y Android sin evidencia suficiente. La ejecución nativa Android queda fuera de la aceptación de desarrollo y se traslada a 4.5.
- [x] 4.4 Cerrar aceptación de desarrollo con `npx tsc --noEmit`, revisión manual Web y regresiones de gates de producción, rutas directas, TEST aislado y lectura mixta offline. Registrar los resultados y los pendientes. La revisión manual Android se exige antes de distribución pública.
- [x] 4.5 Registrar como requisito previo a toda distribución pública el checklist Android release archivado de anime y su extensión a v13 y MangaDex. Verificar que incluye la sonda nativa Android acotada con User-Agent propio y registro de resultados, el APK candidato en almacenamiento descartable, importación v12 y v13, lectura local, desplazamiento V4, gates cerrados, ausencia de MediaReview y cero red automática o arte. Mantener pendientes las autorizaciones aplicables de uso, retención, distribución y arte hasta acreditar su resolución.
