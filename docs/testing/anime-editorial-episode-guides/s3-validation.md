# S3 · Integración y validación de Guía Kitsu

## Boundary

- Rama: `feat/anime-editorial-episode-guides`.
- Checkpoint S2: `8c5e25cccfc811bef36a1e722669158651c7992f`. HEAD, upstream y el ref publicado en origin coincidían. Árbol e índice limpios al comenzar. OpenSpec inició en 13/28.
- Alcance de S3: 3.1–3.9.

## Inventario

- `src/components/granular/GranularPreview.tsx` enlaza la ficha al ámbito Kitsu y muestra el conteo local de conocidos y vistos.
- `src/components/granular/GranularScreen.tsx` integra fuente, acciones, evidencia, controles de búsqueda y páginas, tarjetas, revelación y confirmaciones. La ruta existente consume el parámetro `source=kitsu:<id>`.
- `src/storage/kitsuInventory.ts` proyecta conteo de marcas y metadata de una ventana en una lectura para sus IDs. Se reutilizan vigencia por observación y fechas retenidas de R01.
- `src/storage/granularLocalNavigation.ts` agrega filtros locales de unidades históricas y fechas futuras y mantiene búsqueda, orden, conteo y preferencias por ámbito.
- `src/dev/mediaReview/GranularReview.tsx` y `kitsuGranularFixture.ts` agregan escenarios deterministas con Expo SQLite aislado y artwork local.
- `docs/testing/anime-editorial-episode-guides/s3-web.cjs` verifica el recorrido mediante Metro, Expo Router y Chrome con perfil temporal.
- `tasks.md`, este informe, las capturas en `.expo/anime-editorial-s3-evidence/` y el parche acumulativo en `.expo/anime-editorial-s3.patch` documentan el checkpoint.

## Matriz

| Tarea | Verificación |
| --- | --- |
| 3.1 | Fuente Kitsu separada, sin temporadas sintéticas. Referencias históricas accesibles en su lista. S2 conserva restauración offline y compatibilidad de SQLite v10 y Backup v12. |
| 3.2 | Entrada sin tráfico editorial, descarga explícita, estado desconocido, consulta parcial de 80 registros y continuación hasta 120. S1 verifica presupuesto, cancelación y deduplicación. |
| 3.3 | Doce declarados, ocho fechas pasadas, cuatro previstas, y próxima fecha observada. Los fixtures de vigencia comprueban conservadas y vencidas. La UI proyecta los recuentos R01 y omite porcentajes en Kitsu. |
| 3.4 | Números repetidos, fraccionarios y ausentes, y marcado explícito del episodio sin número. Las revisiones se verifican antes del commit. |
| 3.5 | Metadata sintética incompleta, duración y revelación explícita en tarjeta. El harness registra solicitudes externas mediante CDP con DNS externo bloqueado. |
| 3.6 | Búsqueda por relativo y término numérico, saltos acotados y página 125 de un corpus de 5.000. Entrada inválida y confirmación de página por teclado. |
| 3.7 | Regreso a la guía y restauración de la página 125 en Chrome. S2 verifica persistencia tras reabrir SQLite. La fixture visual es en memoria y se recrea al recargar la app completa. |
| 3.8 | Intervalo de 1.020 episodios, primer lote de 500 y fallo inducido en el segundo. El resultado conserva 500 confirmadas y 520 pendientes. La unidad sin número se puede marcar explícitamente y queda fuera del intervalo. |

La matriz usa datos TEST. La aceptación general en Android físico consta en el cierre. El usuario no detalló resultados individuales de TalkBack, cambio de red, reinicio ni áreas seguras. La comprobación al 200 % del harness usa zoom CSS de Chrome como simulación de escala. El sandbox inicial impidió arrancar Crashpad y la ejecución de Chrome se repitió en localhost con perfil temporal y DNS externo bloqueado. El harness de SQLite v6 permanece documentado en S2 como fallo preexistente.

## Reproducción automatizada

```powershell
npx tsc --noEmit
$env:EXPO_NO_DOTENV='1'
$env:EXPO_OFFLINE='1'
npx expo export --platform web --output-dir .expo/anime-editorial-s3-web
node docs/testing/anime-editorial-episode-guides/s3-web.cjs
node docs/testing/anime-editorial-episode-guides/s1-editorial.cjs
node docs/testing/anime-editorial-episode-guides/s2-repositories.cjs
node docs/testing/anime-editorial-episode-guides/s2-viability-v12-preservation.cjs
openspec validate add-anime-editorial-episode-guides --strict
openspec validate --specs --strict
git diff --check
git apply --reverse --check .expo/anime-editorial-s3.patch
```

## Aceptación manual breve

Web, desde PowerShell:

```powershell
$env:EXPO_PUBLIC_MEDIA_REVIEW='1'
$env:EXPO_NO_DOTENV='1'
npx expo start --web --localhost --port 8236
```

- [Kitsu · 12](http://localhost:8236/dev/granular-review?kitsu=12). Abrir la guía y descargar. Esperar ocho fechas pasadas y cuatro previstas. Revelar los detalles de Ep. 1. Buscar `105`, marcar el episodio sin número y comprobar que aparece como visto. Alternar Lista y Cuadrícula y volver a Tu lista. Verificar teclado y foco a 320 y 390 px, escritorio y escala al 200 %.
- [Parcial](http://localhost:8236/dev/granular-review?kitsu=partial), [Conservada](http://localhost:8236/dev/granular-review?kitsu=retained), [Vencida](http://localhost:8236/dev/granular-review?kitsu=expired) y [Conflicto](http://localhost:8236/dev/granular-review?kitsu=conflict). Confirmar 80/120 antes de continuar. La fecha conservada o vencida lleva esa condición. En conflicto, descargar y abrir Unidades históricas para ver la unidad preservada.
- [5.000](http://localhost:8236/dev/granular-review?kitsu=long). Pulsar **Página 1 de 125**, escribir 125 y confirmar con Enter en Web o con la acción del teclado nativo o el botón de confirmación en Android. Volver a la ficha TEST y reabrir. Probar un salto bajo **Sin marcar** y la búsqueda `Episodio 49`, y regresar a la vista completa. Una página inválida conserva la posición y Cancelar descarta la edición.
- [1.020 con fallo](http://localhost:8236/dev/granular-review?kitsu=interval). Buscar `1020`, seleccionar Ep. 1020 y pulsar Marcar hasta aquí. Pulsar **Confirmar** una sola vez en la barra inferior. Después del fallo inducido deben quedar **500 confirmadas y 520 pendientes**. Cerrar, abrir **Gestionar inventario → Desmarcar todos**, verificar que indica 500 y cancelar. Repetir y confirmar para comprobar que esas 500 marcas se quitan.

Android, en un cliente de desarrollo instalado:

```powershell
$env:EXPO_PUBLIC_MEDIA_REVIEW='1'
$env:EXPO_NO_DOTENV='1'
npx expo start --dev-client --lan --port 8236
```

Abrir la sesión desde el QR, elegir **Abrir seguimiento granular TEST** en MediaReview y usar los botones **Kitsu · 12**, **Kitsu · Parcial**, **Kitsu · 5.000** o **Kitsu · 1.020 con fallo**. Seguir los recorridos anteriores en el fixture. Comprobar TalkBack, teclado nativo y que la barra de selección queda sobre la navegación del sistema con gestos y con tres botones. Probar el regreso a la ficha TEST con el botón de retorno.

## Estado

OpenSpec confirma 22/28. Las tareas 3.1–3.9 están completas. La revisión externa definitiva y la aceptación funcional y visual del usuario se registran al final de este informe. TypeScript, export Web, Chrome TEST, regresiones S1/S2 y OpenSpec estricto pasaron. Las capturas son evidencia local y se entregan aparte del parche de archivos del repositorio.

## Correctivos R02–R04

La revisión externa del primer parche S3 fue favorable para la integración principal. En esa etapa, 3.9 seguía pendiente de revisión y aceptación por plataforma.

| Correctivo | Cambio | Evidencia |
| --- | --- | --- |
| R02 | La vista histórica deja de ofrecer intervalos. Preparación y confirmación directa también los rechazan. Al marcar explícitamente se consulta la fecha vinculada por referencia exacta y se vuelve a comprobar dentro de la transacción. Si varias referencias aplicables informan fechas, se conserva la más tardía para la confirmación. | SQLite descartable con un especial, un episodio por temporada con referencias mixtas Kitsu/TMDB y un capítulo decimal, repartidos entre dos grupos y el ámbito sin grupo. Se verifica el rechazo de los tres extremos, la recuperación de las fechas y que las unidades en conflicto sigan fuera de la guía Kitsu. |
| R03 | Un salto confirmado con resultados guarda el primer UUID de su página y el número de página, incluso con búsqueda o filtro. Volver resuelve el UUID bajo los predicados actuales. Si falta o queda excluido, se ajusta la página al rango válido. La preferencia existente permanece separada de filtros, búsqueda, marcas y cursor. | La prueba de repositorio mide restauración por rango, regreso a la vista completa, reducción del total y desaparición del UUID. Chrome TEST usa el mismo control de página en Lista y Cuadrícula. |
| R04 | El repositorio coteja la cabecera SQLite al reutilizar una proyección del mismo ámbito. Conserva un índice por ID de episodio en memoria y consulta enlaces solo para la ventana. El resumen se recalcula si cambia la revisión del título, cambia el día civil, retrocede el reloj o cambia la vigencia de alguna observación. Las importaciones que invalidan el snapshot cambian su revisión o lo eliminan. | Snapshot representativo de 5.000 episodios con número, título, sinopsis, duración, fechas y thumbnails opcionales. Se ejercitan el vencimiento global, el vencimiento individual, reloj anterior a la consulta y la invalidación por revisión. |

### Medición de lecturas

`s3-repositories.cjs` instrumenta las llamadas de lectura de SQLite que hacen `readKitsuInventory`, `readLocalUnitPage` y `readKitsuWindow`. El payload medido tiene **2.093.498 bytes**. La primera lectura hace **11 lecturas**, una del payload y una de agregación. Cuatro operaciones posteriores de salto y restauración, entre ellas búsquedas filtradas, hacen **42 lecturas** en conjunto, **cero relecturas del payload**, **cero ejecuciones de la agregación** y devuelven como máximo **40 filas** por consulta. Los tiempos de ensayo que imprime el harness describen esa máquina y esa ejecución. No se usan como umbrales. El conteo, el rango de ancla y la ordenación aún se resuelven en SQLite sobre el ámbito aplicable.

### Reproducción focalizada

```powershell
node docs/testing/anime-editorial-episode-guides/s3-repositories.cjs
node docs/testing/anime-editorial-episode-guides/s3-web.cjs
$env:S3_ROUTER_TEST='1'
node docs/testing/anime-editorial-episode-guides/s3-web.cjs
Remove-Item Env:S3_ROUTER_TEST
```

El primer modo Chrome usa MediaReview con una base en memoria y arte sintético local. `?kitsu=12&art=closed` ejercita la política de hosts con el permiso cerrado en vez de sustituir el thumbnail por el archivo local. El segundo modo inicia la aplicación normal con un perfil temporal aparte, activa la preferencia de visibilidad e importa un backup v12 de prueba en la base de ese perfil. Así se comprueba el control de sensibilidad de la ruta real de Episodios. El Backup v12 excluye el snapshot editorial y el arte. La aceptación de Android físico está registrada por separado en el cierre.

### Resultados de la revisión focalizada

- **Chrome con MediaReview:** pasó la alternancia Tu lista, Guía Kitsu y TMDB. Una marca Kitsu con fecha 29/02/2024 siguió visible al regresar tras actualizar la guía y visitar las otras fuentes. El cursor siguió en Temporada 3, Episodio 10. Se comprobó la selección invalidada por revisión, la confirmación de fechas futuras vigentes y conservadas, fracciones repetidas, marcado sin número, confirmación explícita histórica y ausencia de intervalos históricos.
- **Navegación:** Chrome verificó búsqueda vacía con cobertura parcial, salto inválido, confirmación por teclado, página 125, salto mediante filtro Sin marcar y búsqueda, y recuperación del episodio 4929 al volver a la vista completa en Cuadrícula y Lista. SQLite descartable volvió a abrir la misma base y resolvió el rango en la vista filtrada y en la completa.
- **Arte y sensibilidad:** CDP verificó cero solicitudes de thumbnail antes de la revelación, la solicitud del archivo local al revelar, y cero solicitudes nuevas al revelar con la política cerrada. El segundo perfil importó el backup v12 en Ajustes y comprobó la ocultación y revelación explícita en la ruta real de Episodios. Ambos perfiles registraron cero solicitudes HTTP externas. La prueba con la ruta real cubre sensibilidad y restauración sin caché. El permiso de arte cerrado se ejercitó por separado en MediaReview.
- **Lotes:** Chrome volvió a reproducir el fallo inducido del segundo lote y verificó **500 confirmadas y 520 pendientes**.
- **Herramientas:** pasaron TypeScript, exportación Web, S1, S2 (repositorios y viabilidad de conservación), la prueba focalizada de repositorios, OpenSpec estricto del change y de las 31 especificaciones principales, y whitespace. El índice real sigue limpio. Se regeneró y comprobó en reversa el parche acumulado desde el boundary original.
- **Archivos adicionales de esta revisión:** `src/components/granular/useGranularDay.ts` y `docs/testing/anime-editorial-episode-guides/s3-repositories.cjs`. Las capturas nuevas `kitsu-arte-cerrado.png` y `kitsu-ruta-sensible.png` acompañan las cinco capturas S3 actualizadas.

## Correctivos R05–R08

Los artefactos OpenSpec conservan las 28 tareas y actualizan el requisito histórico de selección múltiple para que la autorización sea global y los commits sigan siendo atómicos por partición. Las especificaciones principales permanecen como referencia del delta. En esa etapa, la revisión 3.9 seguía pendiente.

| Correctivo | Alcance y verificación |
| --- | --- |
| R05 | Barra adaptable con buscador compacto e indicador agrupado. El editor selecciona el valor existente, confirma con Enter, acción del teclado nativo o botón, y conserva la página frente a entradas inválidas. Los resultados de cero o una página omiten la barra de paginación. Chrome comprueba saltos, edición, filtros y restauración en Lista y Cuadrícula. |
| R06 | La barra contextual inferior contiene la autorización. El ejecutor consume una vez el conjunto congelado, revalida revisiones, ámbito y fechas, y publica avance acumulado. El fallo inducido en Chrome deja 500 confirmadas y 520 pendientes con una sola autorización. SQLite descartable prueba 5.000 unidades en diez transacciones, confirmación de futuros y detención ante una revisión externa después de la primera partición. |
| R07 | Desmarcar todos opera sobre el inventario marcado y activo de la fuente, temporada o grupo, fuera de filtros y página. Chrome comprueba cancelar sin escrituras y confirmar el desmarcado. SQLite verifica alcance manual, todos sus grupos, una temporada TMDB, Guía Kitsu, exclusión histórica, retiro de fechas y conservación del cursor y de las marcas ajenas. |
| R08 | Las tarjetas separan numeración, título, duración y decisión y fecha editorial. El mosaico ajusta columnas a ancho y escala, y su menú da acceso al título completo. Los fixtures conservan fracciones, repetidos, unidades sin número y metadata incompleta. La prueba CDP conserva las comprobaciones de arte antes de revelar y con permiso cerrado. |

Capturas en `.expo/anime-editorial-s3-evidence/`:

- `kitsu-barra-escritorio.png`, `kitsu-barra-movil.png` y `kitsu-editar-pagina.png`.
- `kitsu-confirmacion-inferior.png`, `kitsu-intervalo-fallo.png` y `kitsu-desmarcar-todos.png`.
- `kitsu-mosaico-metadata.png`, `kitsu-sin-numero-320.png` y `kitsu-texto-200-320.png`.

Chrome verifica Enter y zoom CSS al 200 %. El usuario confirmó la ejecución satisfactoria de TEST en Android físico sin detallar resultados individuales de teclado nativo, texto ampliado, área segura o TalkBack. Las pruebas ejecutan SQLite descartable y perfiles de Chrome temporales.

## Pulido posterior a R05–R08

- **Confirmación.** La barra inferior resume acción, ámbito y cantidad de cambios. Si hay episodios anunciados, indica cuántos incluye la confirmación. Los UUID y las fechas quedan vinculados a la operación y se revalidan por partición. El resultado parcial muestra el detalle cuando una escritura falla.
- **Intervalos.** Marcar rango abarca dos extremos elegibles, en cualquier orden, y las unidades elegibles intermedias. En Tu lista ambos extremos deben pertenecer al mismo grupo. Marcar hasta aquí se oculta cuando el extremo ya está marcado y una consulta local confirma que no quedan cambios. Desmarcar todos conserva el alcance por fuente, temporada o grupo y opera sobre sus marcas elegibles aunque la vista esté filtrada.
- **Mosaico.** Las tarjetas tienen la misma altura dentro de cada vista y escala. La ficha de detalle conserva el título completo y la revelación deliberada de sinopsis y arte.
- **Carga.** Un indicador en línea distingue descarga, actualización, búsqueda, filtros, salto y restauración. Las operaciones masivas esperan al cierre de las escrituras para volver a leer la vista. El repositorio mantiene la comprobación de revisión entre particiones.

### Aceptación manual adicional

- En Chrome abrir `/dev/granular-review?kitsu=long&stress=1` con las unidades sin marcar. Probar primero **Marcar rango** seleccionando Ep. 3200 y Ep. 3198. Confirmar que se aplican exactamente las tres marcas del intervalo inclusivo.
- Usar **Gestionar inventario → Desmarcar todos** para quitar esas tres marcas. La acción alcanza todo el ámbito aunque la búsqueda siga activa. Buscar 3200 y pulsar **Marcar hasta aquí**. Esperar 3.200 cambios, incluidos 1.200 episodios anunciados, y una sola autorización inferior. Si ya se ejecutó este paso, desmarcar antes de volver a probar el rango.
- En el fixture de 12 episodios, comprobar el indicador durante **Descargar guía** y **Actualizar guía**. En el corpus largo, verificar el indicador durante un salto. Comparar tarjetas con título largo, título ausente y sin número. **Ver título completo** abre el detalle sin solicitar arte.

Reproducción automatizada mediante los comandos anteriores de TypeScript, exportación Web, OpenSpec, los harnesses S1/S2/S3 y ambos modos de Chrome TEST. El caso de estrés genera `kitsu-confirmacion-1200-anunciados.png` en el directorio de capturas.

### Resultado verificado

Chrome TEST completó una sola confirmación de 3.200 marcas en el corpus de 5.000, incluidas 1.200 anunciadas. A 390 px la barra presentó dos botones y el documento no desbordó horizontalmente. Marcar rango aplicó exactamente tres marcas entre Ep. 3198 y Ep. 3200 con los extremos seleccionados en orden inverso. Desmarcar todos retiró las tres desde la búsqueda activa. El fallo inducido conservó 500 marcas confirmadas y 520 pendientes.

Chrome verificó alturas iguales en el mosaico, título completo sin solicitar arte, carga de descarga y actualización y el indicador al saltar. El perfil de la ruta real verificó sensibilidad y restauración v12. Ambos recorridos registraron cero solicitudes externas. Pasaron TypeScript, exportación Web, regresiones S1/S2/S3, OpenSpec estricto y whitespace.


## Aprobaciones y evidencia de plataforma

- **Revisión externa definitiva.** El usuario comunicó un resultado favorable del parche S3 acumulado desde `8c5e25cccfc811bef36a1e722669158651c7992f`. La revisión inspeccionó los 15 archivos, comparó los cambios respecto de R05–R08 y verificó los cuatro hashes de archivos nuevos.
- **Aceptación del usuario.** El usuario aprobó la experiencia funcional y visual resultante. El usuario confirmó luego la ejecución satisfactoria de TEST en Android físico.
- **Web.** La evidencia disponible corresponde a Chrome real, Expo Router y un perfil descartable. MediaReview usa fixtures y el recorrido de la ruta real usa un Backup v12 de prueba. Se verificaron la confirmación compacta de 3.200 marcas con 1.200 anunciadas, el rango inclusivo 3198–3200, la altura uniforme del mosaico y los indicadores de descarga, actualización y salto. Los resultados manuales aportados por el usuario carecen de un desglose específico para Web.
- **Android físico de desarrollo.** El usuario confirmó que ejecutó satisfactoriamente el entorno TEST en un dispositivo físico. El registro corresponde a aceptación manual informada por el usuario. La confirmación es general y no incluye mediciones ni resultados individuales. La evidencia automatizada de Chrome y el zoom CSS corresponden a Web.
- **Integridad y fallos.** Chrome conservó la fecha 29/02/2024 y el cursor Temporada 3, Episodio 10 al actualizar y alternar fuentes. SQLite descartable verificó que Desmarcar todos conserva las decisiones y fechas de ámbitos ajenos y el cursor. El fallo inducido conservó 500 marcas aplicadas y 520 pendientes.
- **Medición de rendimiento.** Los conteos de lecturas y filas corresponden al fixture SQLite de 5.000 unidades y a cuatro operaciones tras cargar el snapshot. Los tiempos son observaciones del equipo de prueba. Quedan sin medir la latencia en Android físico, el coste de renderizado en otros dispositivos y la descarga por red real.

**Estado de cierre.** OpenSpec queda en 22/28. La revisión externa favorable, la aceptación funcional y visual, la validación automatizada en Chrome y la confirmación manual de TEST en Android físico completan 3.9.
