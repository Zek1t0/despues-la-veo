# Bloque A · Adaptación V4

Boundary publicado: `4d0bdf6974064cfcbef2adedcea55e32fc07af08`, rama `feat/anime-editorial-episode-guides`. El remoto devolvió el mismo SHA que HEAD. OpenSpec partió de 25/43. Git informaba dos JSON de resultados históricos en el árbol de trabajo. Ambos coincidían por hash con sus blobs en HEAD y quedaron intactos. El índice carecía de cambios preparados.

## Archivos y correspondencia visual

| Archivo | Adaptación |
| --- | --- |
| `src/components/granular/GranularEditorialSummary.tsx` | Resumen compartido, completo y compacto. Barra de avance sobre unidades conocidas, divulgación progresiva y región de operación. |
| `src/components/granular/GranularCoveragePanel.tsx` | Panel anterior reemplazado por el resumen compartido. |
| `src/components/granular/GranularScreen.tsx` | Menú de fuentes, encabezado y gestión por ámbito, resumen y columna auxiliar, vistas Lista y Cuadrícula, selección de página local, paginador inferior y barra contextual compacta. El control de consumo, la información y la selección son acciones independientes. |
| `src/components/granular/GranularPreview.tsx`, `app/title/[id].tsx` | Resumen de ficha con recuento manual, accesos granulares y recuentos Kitsu separados. Activación del cursor según el foco de la ficha. |
| `src/components/progress/PersonalProgressSection.tsx` | Acceso compacto a sumar un episodio, con nombre accesible y la misma acción de cursor. |
| `app/title/[id]/units.tsx` | Volver a la obra mediante Expo Router, con fallback a la ficha para enlaces directos. Persiste la comprobación de sensibilidad de la ruta. |
| `docs/testing/anime-editorial-episode-guides/s3-web.cjs` | Reejecuta las regresiones de S3 con los controles actuales y captura A usando las bibliotecas TEST. |
| `openspec/changes/add-anime-editorial-episode-guides/` | Actualizaciones de proposal, design, tasks y el delta de inventario editorial para distinguir los contratos vigentes de los previstos en B y C. |

Se contrastaron el HTML, CSS y JavaScript de V4 con lista y mosaico móvil, mosaico tablet y mosaico escritorio. La adaptación usa el sistema de temas, tipografía, componentes y objetivos táctiles de DespuésLaVeo. El ancho útil y el escalado de texto determinan las columnas. En ancho estrecho se apilan el cursor y el resumen. En ancho intermedio y amplio el cursor y la próxima emisión tienen su región auxiliar junto al resumen. La lista virtualizada aprovecha todo el ancho bajo el encabezado. El paginador se mantiene accesible bajo la lista sin exigir recorrer las 40 filas. B.1 conserva la responsabilidad sobre la región de scroll independiente, ancla/offset, foco y gestos anidados.

La barra inferior puede distribuir acciones en varias líneas a 320–390 px. Las tarjetas reservan una segunda fila de controles cuando el ancho lo requiere, para conservar los objetivos táctiles y el menú individual además de estado, información y selección. Los resultados de error y las operaciones parcialmente confirmadas permanecen disponibles. Las etiquetas de estado, fechas y procedencia vienen de las proyecciones reales. La próxima fecha de Kitsu usa las observaciones vigentes del recorrido. El avance del resumen Kitsu y manual se expresa sobre unidades conocidas. TMDB conserva sus datos de cobertura acreditada. La barra de selección mantiene la mutación inclusiva Marcar rango hasta B.2. Las acciones de descarga aún operan con el presupuesto actual por acción explícita.

## Reproducción

Desde la raíz del proyecto, con los servicios y bibliotecas descartables de los harnesses.

```powershell
node_modules/.bin/tsc.cmd --noEmit
$env:EXPO_NO_DOTENV='1'
$env:EXPO_OFFLINE='1'
node_modules/.bin/expo.cmd export --platform web --output-dir .expo/anime-editorial-a-build
node docs/testing/anime-editorial-episode-guides/s1-editorial.cjs
node docs/testing/anime-editorial-episode-guides/s2-repositories.cjs
node docs/testing/anime-editorial-episode-guides/s3-repositories.cjs
$env:EDITORIAL_V4_EVIDENCE='1'
$env:EDITORIAL_EVIDENCE_DIR='.expo/anime-editorial-a-evidence'
node docs/testing/anime-editorial-episode-guides/s3-web.cjs
$env:S3_ROUTER_TEST='1'
node docs/testing/anime-editorial-episode-guides/s3-web.cjs
Remove-Item Env:S3_ROUTER_TEST
openspec validate add-anime-editorial-episode-guides --strict
openspec validate --specs --strict
git -c core.whitespace=cr-at-eol diff --check 4d0bdf6974064cfcbef2adedcea55e32fc07af08
git apply --reverse --check .expo/anime-editorial-a.patch
```

## Resultados

| Comprobación | Resultado |
| --- | --- |
| TypeScript y exportación Web | Correctos. La exportación superó un EPERM del sandbox al crear directorios de salida y quedó en `.expo/anime-editorial-a-build/`. |
| OpenSpec estricto | Change válido. Pasaron las 31 especificaciones principales. |
| S1, S2 y S3 de repositorio | Correctos. Cubrieron transporte y gate, persistencia, Backup v12, R01–R04, aislamiento, transacciones y 5.000 unidades con ventanas de hasta 40 filas. |
| Chrome, ruta real de Episodios | Pasó con restauración v12, preferencia sensible, revelación deliberada y cero tráfico externo. |
| Chrome, MediaReview | Pasó el recorrido completo con cero solicitudes externas. Se verificaron Kitsu, TMDB y Tu lista, guía de 12 y guía parcial, conservación de fechas, cero arte antes de revelar, arte cerrado, lista y mosaico, dos columnas móviles, tres en tablet/escritorio, temas claro y oscuro, viewport de 320 y 390 px y zoom al 200 %. El caso de 5.000 verificó el salto válido e inválido, restauración, marcado inclusivo y ejecución de 3.200 marcas con una confirmación compacta que incluyó 1.200 episodios anunciados. El harness espera la primera ventana filtrada antes de probar Siguiente. |
| Chrome, segundo lote | Pasó de forma aislada y en el recorrido completo. Mostró 500 marcas confirmadas y 520 pendientes, y verificó cancelación y confirmación de Desmarcar todos. El harness usa un origen loopback separado para este fixture debido a un handle OPFS retenido por la navegación anterior. |
| Chrome, Capítulos manuales | Pasó en `/dev/granular-review?kind=manga&size=12`. Ver capítulos y Abrir lista TEST llevaron al resumen de 12 capítulos conocidos con selección de página y cero tráfico externo. |

Las capturas están en `.expo/anime-editorial-a-evidence/`. Entre ellas están `a-movil-completo.png`, `a-lista-movil.png`, `a-mosaico-movil.png`, `a-mosaico-tablet.png`, `a-escritorio-oscuro.png`, `a-escritorio-claro.png`, `a-resumen-compacto.png`, `a-descarga-activa.png`, `a-detalles-expandidos.png`, `a-barra-contextual.png` y `kitsu-confirmacion-1200-anunciados.png`.

## Estado de tareas

- A.1 y A.2 completas.
- A.3 completa con evidencia Web de Chrome TEST y aceptación visual de V4 en Android físico confirmada por el usuario.
- A.4 completa con revisión externa favorable, evidencia por plataforma y el checkpoint publicado de implementación A, `9648fa0fc37ddf9ef2ea5ee633033b2db3f32071` en `feat/anime-editorial-episode-guides`. El diff de implementación se identifica por el rango entre el boundary A y este checkpoint.
- OpenSpec queda en 29/43. Los pendientes de B, C y S4 conservan su alcance.

## Correcciones A-R01–A-R03

- **A-R01.** Los indicadores de vistos o leídos, conocidos y próximos siguen la disposición de `summary-stats` de V4. Los números y etiquetas se leen con los detalles cerrados. Un guion representa datos aún no disponibles y el cero representa un recuento obtenido. Próximos usa exclusivamente las fechas futuras de observaciones vigentes de Kitsu. El resumen de ficha usa la misma jerarquía con tipografía compacta.
- **A-R02.** TMDB muestra el avance acreditado y su denominador de estrenados en el resumen principal cuando la proyección histórica los acredita. Conserva sus recuentos de ámbito, las marcas fuera del conteo y la fecha de consulta con procedencia. Los ámbitos TMDB sin denominador carecen de barra acreditada. La barra de Kitsu expresa avance sobre episodios conocidos.
- **A-R03.** El estado editorial integra icono o indicador de actividad, explicación cuando corresponde y acciones. Cancelar aparece junto a la operación activa. Los estados de consulta parcial, vencida, fallida y deshabilitada conservan sus acciones y datos locales. El transporte conserva cinco GET por acción.

Respecto de V4, los indicadores pueden distribuirse en varias filas con ancho reducido o texto ampliado. Las etiquetas, denominadores, estados y acciones dependen de las proyecciones reales y de los permisos de cada fuente. La variante compacta conserva el cursor y los accesos existentes.

La evidencia nueva se guarda en el mismo directorio de capturas, con prefijos `a-r01-`, `a-r02-` y `a-r03-`. El harness de Chrome comprueba los indicadores sin expandir el resumen. Para contrastar TMDB usa Especiales sin denominador y Temporada 1 con 12 conocidos, 11 estrenados acreditados y una marca Kitsu fuera del conteo. Para Capítulos se usó `/dev/granular-review?kind=manga&size=12`, con 0 leídos y 12 conocidos, tema claro y zoom al 200 %.

TypeScript, la exportación Web en `.expo/anime-editorial-a-r-build-final/`, OpenSpec estricto del change y de las 31 especificaciones principales y las regresiones de repositorio S1–S3 pasaron. Las capturas de Chrome a 320, 390, 768 y 1280 px incluyen el caso Kitsu de ocho fechas pasadas y cuatro futuras, la guía parcial y vencida, las fechas conservadas, la ficha y la operación activa y cancelada.

El recorrido completo de Chrome TEST pasó con cero solicitudes externas, incluida la regresión de 5.000 filas, la restauración y el fallo del segundo lote. Para reproducir la matriz ampliada usar `EDITORIAL_V4_EVIDENCE=1` con `s3-web.cjs`.

## A-R04 · Resumen compacto en la ficha

La revisión externa definitiva de A-R01–A-R04 fue favorable. Se revisaron los 13 archivos del patch acumulado, los cuatro afectados por A-R04 y los hashes de los dos archivos nuevos. El usuario aprobó la adaptación visual V4 y confirmó la mejora del resumen compacto.

La ficha presenta la Guía Kitsu cuando cuenta con inventario local o evidencia de consulta. Usa los mismos indicadores y la barra de avance sobre unidades conocidas. La próxima emisión y el recuento de próximos dependen de evidencia vigente. Tu lista conserva su recuento y entrada propios, y el cursor manual permanece independiente. Si la guía aún carece de datos, la ficha prioriza Tu lista y conserva el acceso a Kitsu. La ficha solo lee las proyecciones locales.

Para reproducir la prueba focalizada usar `EDITORIAL_V4_PREVIEW_TEST=1` con `s3-web.cjs` y `EDITORIAL_EVIDENCE_DIR=.expo/anime-editorial-a-evidence`.

Chrome TEST verificó 8 vistos, 12 conocidos y 4 próximos, con 0 de 12 vistos en Tu lista. También comprobó el acceso a Episodios y TMDB, la ficha parcial y vencida, y Capítulos sin guía editorial. Las capturas `a-r04-*` incluyen la ficha oscura a 390 px y clara a 320 px. Pasaron TypeScript, la regresión de repositorio S2 y OpenSpec estricto del change y de las 31 especificaciones.

S1 comprobó el gate de producción en el servicio editorial. El intento adicional con la exportación estática en Chrome quedó detenido en Ajustes al esperar la confirmación de importación del respaldo descartable (`Insertados: 1`), antes de abrir Episodios. Ese intento no certifica el estado visual deshabilitado en producción.

## Aceptación visual A.3

1. En MediaReview TEST, abrir Seguimiento granular y elegir Kitsu · 12. En Web usar `/dev/granular-review?kitsu=12`. En Android abrir MediaReview en la build TEST con la biblioteca descartable. Revisar resumen compacto, cursor manual y acceso a la guía desde la ficha.
2. Descargar la guía, observar el indicador y la cancelación junto a la operación. Tras la descarga, expandir Ver detalles. Deben quedar separados recuentos, fechas, cobertura y avance personal. Ver información de un episodio y verificar que la revelación sea explícita.
3. Abrir Lista y Cuadrícula. Comparar con V4 a 320 y 390 px, tablet y escritorio, tema claro y oscuro y texto ampliado. En ancho móvil normal, comprobar dos columnas si el texto lo permite. Revisar títulos largos, episodio sin número y unidades sin metadata.
4. Abrir Kitsu · 5.000 y editar la página. Verificar que Seleccionar página afecte la ventana filtrada de hasta 40 unidades. Confirmar que la barra contextual envuelva los controles y que Cancelar conserve las marcas. Cambiar a Tu lista y TMDB desde el selector para revisar sus recuentos y controles propios.
5. Abrir Kitsu · Parcial y comprobar el estado parcial antes de continuar. En Kitsu · 1.020 con fallo, comprobar que el resultado parcial siga visible tras fallar el segundo lote.

La evidencia Chrome se limita al navegador y transporte TEST. El zoom de Chrome aproxima texto ampliado y no sustituye fontScale nativo. La aceptación visual de V4 en Android físico fue confirmada por el usuario. Se registra como evidencia de aceptación, sin atribuirle capturas, mediciones o casos individuales que el usuario no informó. La aceptación anterior de S3 se conserva como evidencia de esa etapa. La aceptación definitiva de desplazamiento independiente, gesto, teclado e insets físicos corresponde a B. Tampoco se midió una mejora de rendimiento de C.

## Pendientes de bloques posteriores

- B.2 reemplazará Marcar rango por Seleccionar rango.
- B.3 incluye el ajuste responsive del ancho de la barra contextual.
- C.5 y 4.4 conservan la revalidación visual del gate de producción.
