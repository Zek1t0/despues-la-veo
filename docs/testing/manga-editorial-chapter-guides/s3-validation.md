# Validación de la sección 3

| Tarea | Evidencia |
|---|---|
| 3.1 | Chrome abrió la ficha TEST con MangaDex como fuente preferida, el resumen de publicaciones y la cobertura sin acreditar. Se verificaron la posición de lectura, la reapertura de la misma fuente y la vuelta a Tu lista con un conteo independiente. El caso SQLite de restauración v13 comprobó lectura offline sin snapshot. |
| 3.2 | La misma pantalla V4 mostró la fracción en Lista y Mosaico, el volumen opcional y placeholders. Chrome comprobó anchos de 320, 390, 768 y 1280 px, ampliación al 200 %, foco de confirmación, desplazamiento independiente y reapertura de la página 2. Se registraron cero solicitudes externas y de miniaturas. SQLite verificó búsqueda por título, número decimal y volumen. |
| 3.3 | SQLite verificó marcado individual, edición de fecha, desmarcado, rango entre páginas y preservación de fechas anteriores. Las publicaciones indisponibles siguieron siendo elegibles. Retiro local, conflicto y falta de evidencia se excluyeron de las mutaciones. Un especial o número repetido con identidad verificada se pudo marcar individualmente y quedó fuera del rango. Pasaron el aislamiento de Tu lista, el rechazo por revisión obsoleta y el fallo inducido del segundo lote, con 500 decisiones previas conservadas. |

La proyección local distingue la identidad verificada, el conflicto y la identidad por verificar. Tras restaurar v13, las marcas y referencias durables se muestran offline. La edición y los rangos requieren un snapshot local vigente que confirme la agrupación. El backup sigue excluyendo esa evidencia.

- `node --test docs/testing/manga-editorial-chapter-guides/s3-local.cjs` pasó 3/3.
- La regresión de Chrome `s3-web.cjs` con `EDITORIAL_MANGA_S3=1` pasó en un perfil descartable.
- Pasaron `anime-editorial-episode-guides/s3-repositories.cjs`, `granular-episodic-tracking/s3.cjs` y las dos regresiones focalizadas S2-R01. Se validaron anime Kitsu, TMDB y Tu lista.
- Pasaron TypeScript, OpenSpec estricto y whitespace.

Los cambios principales están en `GranularScreen.tsx`, `GranularPreview.tsx`, `GranularEditorialSummary.tsx`, `PersonalProgressSection.tsx`, `granularLocalNavigation.ts`, `granularRepo.ts`, `mangaDexLocalProjection.ts` y el snapshot de `mangaDexInventory.ts`. Los fixtures y pruebas reutilizan MediaReview, el repositorio SQLite descartable y el harness Chromium.

Los gates remotos siguen cerrados. La descarga de MangaDex, el rendimiento S4 y la validación remota por plataforma quedan pendientes.
