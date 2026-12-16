# Validación de la sección 1

| Tarea | Evidencia determinista |
|---|---|
| 1.1 | Fixtures reducidos de Solo Leveling, Demon Slayer y 19 Days. Conservar grupos y miembros, conteo declarado independiente, números repetidos, fracciones, especial sin número y volumen ausente. Solo Leveling conserva la agrupación cuando todos sus miembros aparecen como no disponibles en el feed. |
| 1.2 | Aggregate usa `includeUnavailable=1` y el feed enriquece una página de hasta 20 registros, exclusivamente para miembros conocidos. UUID inválido, membresía contradictoria y obra ajena fallan. Las fechas de publicación se atribuyen a la traducción y los campos ausentes quedan desconocidos. |
| 1.3 | Verificación por referencia cruzada, seguida de confirmación explícita contra el propietario y la referencia actuales. Solo Leveling verifica `6z1uqw7` ↔ `15180124327`. Se comprueban precisión con IDs grandes, tokens inválidos o ambiguos y títulos coincidentes con referencia ausente o contradictoria. La confirmación devuelve la referencia calificada para su futuro llamador. |
| 1.4 | Solo el transporte de fixtures permite ejecutar el adaptador en TEST. Se verifican origen fijo, rutas, redirecciones rechazadas, HTML con HTTP 200 y 403, timeout y cancelación. El contador de llamadas al transporte real permanece en cero. |

Archivos de implementación en `src/providers/mangadex/`: `editorialChapters.ts`, `linking.ts`, `client.ts`, `availability.ts` y `errors.ts`. Las comprobaciones están en `s1-editorial.cjs`. Se actualizaron el diseño y las tareas del change.

- `node --test docs/testing/manga-editorial-chapter-guides/s1-editorial.cjs` pasó 6/6.
- `node docs/testing/expanded-media-domain/section-8-verification.cjs` pasó los contratos existentes de discovery, plataformas y referencias de MangaUpdates.
- `npx tsc --noEmit`, OpenSpec estricto y las comprobaciones de whitespace pasaron.

Pendientes las secciones 2–4, incluida la conexión de la confirmación al detalle, persistencia, Backup v13, V4, la orquestación de descarga por bloques y validación remota real en Web y Android. Los gates remotos están cerrados. La ejecución Android release y los permisos aplicables siguen pendientes antes de distribución pública.
