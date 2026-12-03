# S5 · Regresión integral y aceptación final

Rama `feat/redesign-core-experience`. El límite de S5 es `8f6759ede5fd197eb38494820b27154d6669fe5f`, cierre documental de S4 verificado contra origin. El límite original es `1b1423ea3abb532cb5ab3bc534c0fcc4b7ea810f`, ancestro común con main. Al iniciar, 4.4 estaba marcada, OpenSpec registraba 15/19 y el árbol y el índice estaban limpios.

## Matriz de validación

| Requisito | Método y alcance comprobado |
|---|---|
| S1 · Tema y componentes | Chrome TEST en Original claro y oscuro, Lavanda y variantes representativas. Contraste en 14 combinaciones y contrato Android simulado para insets, Atrás, foco, confirmaciones y fallback de arranque. |
| S2 · Biblioteca y navegación | Chrome con Expo Router real verificó rutas canónicas, alias con parámetros, historial, tabs, pinContext y retornos a Biblioteca desde Organización, Recomendaciones, selector y Alta manual. Chrome TEST verificó filtros, orden, vistas, preferencias, geometría, fallos parciales y completos y reintento. |
| S2 · Retomar y presentación pasiva | SQLite TEST y Chrome cubrieron elegibilidad, orden por actividad confirmada, desempate, invalidación, caché o fallback y sensibilidad. Progreso manual y marcas se comprobaron por separado en Biblioteca y Colecciones. |
| S3 · Fichas y alta | Expo Router real verificó las tres secciones, alta, navegación, guardado y cancelación de notas, editor de puntuación, retorno de foco y capítulo decimal. Chrome TEST montó fichas activas de TMDB, Kitsu y MangaUpdates con fixtures, y las rutas reales restringidas o sin credencial. |
| S3 · Borradores y persistencia | Chrome y arneses con SQLite aislado verificaron cero, validaciones, estado restablecido, incompatibilidad, persistencia tras confirmación, reintentos, rollback y concurrencia. |
| S4 · Inventario y seguimiento | Chrome TEST verificó lista, cuadrícula, menús, anuncios, fechas, selección por teclado, marcado, desmarcado y limpieza. SQLite cubrió rangos, límites de lote, conflictos, rollback y vencimiento. En 5.000 unidades el arnés midió 14 celdas montadas en lista y 40 en cuadrícula. |
| Identidad, metadata y sensibilidad | Fixtures de SQLite y contratos comprobaron identidad global, referencias, conservación de preferencias, fuentes mixtas, idioma, atribución y protección de contenido. Los recorridos de proveedores fueron sintéticos o restringidos. |
| Backup e integridad | Verificación de SQLite v10 y exportación v11. Regresiones de importación histórica v1–v10 y restore v11 en bases TEST. Chrome comprobó conflicto, revisión obsoleta, caché restaurada y consultas locales con red desactivada. |
| Web accesible | Chrome comparó 320 y 390 px, escritorio, ampliación simulada al 200 %, Tab, Enter y Escape, retorno de foco y ausencia de campos ocultos del árbol accesible. La captura de notas con altura reducida aproxima el espacio disponible con un teclado, sin emular el teclado del sistema. El usuario aprobó la legibilidad ampliada, el teclado y Narrador de Windows. |
| Aceptación manual · Android y proveedor | El usuario aprobó la navegación con gestos y tres botones, TalkBack y fuente ampliada, teclado e insets inferiores, arranque frío offline con bundle instalado y consulta y acreditación real de TMDB. |

TypeScript, exportación Web offline y los recorridos representados por las capturas se ejecutaron sobre el checkpoint con datos aislados. Un arranque en frío de Chrome con red bloqueada requiere Metro disponible y el arnés informó el bloqueo esperado. Ese resultado corresponde a Web de desarrollo.

## Resultados de suites históricas y correcciones

Se ejecutaron 92 scripts Node y 74 pasaron en su última ejecución. Los archivos de datos y documentación encontrados por el primer inventario se excluyeron del recuento. Los resultados detallados y logs de comparación están en `.expo/redesign-s5-evidence/contracts-final.json` y los archivos `.log` de ese directorio.

Los siguientes 14 scripts también fallaron en la copia aislada del límite original. En apariencia 6 cambió la primera aserción de estilo que falla, de `dangerSurface` a `inputBackground`. El caso controlado de backup y otros arneses de migración esperan versiones de esquema históricas. Los arneses UI que abortan por SQLite personal, EventEmitter, sintaxis nativa o hooks incompletos conservan sus protecciones.

- `personal-title-rating/section-1-verification.cjs`
- `personal-title-rating/section-5-verification.cjs`
- `enriched-media-metadata/section-2-migration.cjs`
- `enriched-media-metadata/section-3-renderer.cjs`
- `enriched-media-metadata/section-4-ui.cjs`
- `global-appearance-themes/section-1-verification.cjs`
- `global-appearance-themes/section-5-verification.cjs`
- `global-appearance-themes/section-6-verification.cjs`
- `global-appearance-themes/section-8-verification.cjs`
- `expanded-media-domain/section-3-ui-verification.cjs`
- `expanded-media-domain/section-5-ui-verification.cjs`
- `provider-abstraction/section-4-materialization-save-verification.cjs`
- `provider-abstraction/section-5-detail-verification.cjs`
- `library-backup-integrity/controlled-sqlite-failure.cjs`

Los cuatro agregadores históricos `personal-episodic-progress/s1-regressions.cjs` a `s4-regressions.cjs` devolvieron error en el barrido inicial. Se conserva ese resultado. Los agregadores ejecutados antes de las correcciones reflejan los fallos iniciales de sus arneses hijos y, donde corresponde, supuestos históricos de fallo esperado. Los arneses hijos relevantes se ejecutaron de forma directa y sus resultados finales se registran por separado.

Se ajustaron únicamente arneses que fallaban por cambios aprobados. El observador conserva las aserciones de invalidación y descarte y cubre el desmontaje antes de la lectura diferida. Las comprobaciones de arte siguen exigiendo identidad, URL o clave de fixture y fallback. Los arneses de Alta manual, Colecciones, Recomendaciones y Kitsu verifican los componentes compartidos o las fichas que montan las rutas. El contrato temático valida Guardar y el cálculo sobre borrador. La prueba de ficha incorpora el árbol de accesibilidad de Chrome.

No se demostró una regresión funcional que requiriera cambios de producción. La acreditación con credenciales reales y los probes en vivo quedaron fuera del perfil aislado. Chrome inspeccionó el árbol accesible, el orden de teclado y el foco. La comprobación manual posterior con Narrador de Windows fue aprobada por el usuario.

## Estado de las 19 tareas

- 1.1–1.3, 2.1–2.4, 3.1–3.4 y 4.1–4.4 completas con sus aprobaciones registradas.
- 5.1 completa. Regresión automatizada ejecutada, SQLite v10 y Backup v11 confirmados, y resultados históricos clasificados.
- 5.2 completa con evidencia geométrica y visual en Chrome, y aprobación manual de texto ampliado, teclado y Narrador de Windows.
- 5.3 completa con la aceptación física y la acreditación real de TMDB comunicadas por el usuario.
- 5.4 completa con la revisión externa definitiva y la aceptación manual favorable de los 14 escenarios.

## Evidencia e inventario

Las capturas nuevas se agrupan en `.expo/redesign-s5-evidence/` por S1, S2, fichas, remotas, inventario granular y backup. `fichas/s5-notas-foco-390-altura-reducida.png` documenta el campo enfocado. `granular/s4-seleccion-320-texto-200.png` muestra la barra contextual a fuente ampliada.

En S5 se ajustaron arneses de regresión y se añadió este informe. El inventario por archivo de ambas entregas se obtiene con `git apply --stat .expo/redesign-s5.patch` y `git apply --stat .expo/redesign-core-experience-final.patch`. El parche integral incluye los recursos gráficos del change.

## Arranque TEST y aceptación manual

Desde PowerShell en la raíz del repo.

```powershell
$env:EXPO_PUBLIC_MEDIA_REVIEW='1'
$env:EXPO_NO_DOTENV='1'
$env:EXPO_OFFLINE='1'
node node_modules/expo/bin/cli start --web --lan --port 8310
```

- Web. Abrir `http://localhost:8310/dev/media-review` para elegir galería S1, Biblioteca S2 y fichas de proveedor. Abrir `/dev/granular-review?size=5000&kind=manga` para inventario grande y `/dev/granular-review?backup=1` para restauración. Recorrer 320 y 390 px y escritorio, tema claro/oscuro, fuente 200 %, orden de Tab, foco, Escape y lector de pantalla.
- Android. Usar las mismas variables y ejecutar `node node_modules/expo/bin/cli start --dev-client --lan --port 8310`. Abrir el QR con el cliente instalado y elegir los escenarios TEST. Repetir con gestos, tres botones y TalkBack. Abrir el teclado en notas, progreso y fecha de consumo. Comprobar que los botones inferiores permanecen alcanzables y que Atrás actúa sobre la vista activa.
- En dispositivo instalado, usar un build con bundle incluido para el arranque frío offline. Verificar lectura local, editor, cancelación y resúmenes conservados. Registrar acreditación de TMDB en un entorno de prueba autorizado si se dispone de credencial.
- Para repetir el recorrido real de fichas y el árbol accesible en Chrome, detener Metro en el puerto de prueba y ejecutar lo siguiente.

```powershell
$env:S3_METRO_PORT='8308'
$env:S3_ROUTER_TEST='1'
$env:REDESIGN_S4_CHECK='1'
$env:REDESIGN_S5_AX='1'
$env:REDESIGN_EVIDENCE_DIR='.expo/redesign-s5-evidence/fichas'
node docs/testing/redesign-core-experience/s3-web.cjs
```
## Refinamiento final de UX R01–R08

Se conservaron los resultados, correcciones y capturas del barrido original. Para los comportamientos que cambiaron se usa la evidencia nueva de los directorios `refinamiento-*`. Las capturas anteriores del editor en Resumen, el estado en Mi registro, la selección activada por modo y las acciones individuales en el cuerpo de la tarjeta quedan como registro histórico.

| Cambio | Implementación y comprobación |
|---|---|
| R01 · Corpus TEST | Acceso directo de 5.000 unidades en revisión y enlaces Web para episodios y manga. La inicialización comprueba el recuento SQL. Cada apertura usa una conexión SQLite temporal independiente para el formato y tamaño solicitados. El límite de 200 por rango sigue cubierto por las regresiones de inventario. |
| R02–R03 · Estado y pestañas | Estado cambia desde el desplegable del encabezado, con valor confirmado y retorno del foco. Las pestañas compartidas conservan la sección activa y distinguen navegación de acciones. Chrome probó el editor de puntuación y el borrador de notas tras alternar secciones. |
| R04 · Cursor y resumen | La ruta dedicada monta el mismo editor sobre la lectura observada de la posición. Mi registro conserva el acceso alternativo y la posición histórica si el formato no tiene seguimiento granular. La ficha muestra un agregado de unidades y un acceso compacto. Los resúmenes manuales y editoriales solo presentan denominador para su alcance comprobado. |
| R05 · Seguimiento compacto | Origen y alcance anteceden al resumen. La barra agrupa filtro, alternancia Lista/Cuadrícula y menú de inventario. La selección de grupo sigue disponible si el listado del grupo falla. |
| R06 · Selección provisional | El cuerpo alterna selección y la barra aparece al seleccionar. El menú individual mantiene su propia confirmación, con fecha y anuncio cuando aplican. El guardado por lote sigue revalidando revisión, alcance e identidad. |
| R07 · Grupos manuales | SQLite TEST comprobó grupos vacíos y poblados, exclusión de grupos de proveedor, revisión obsoleta y rollback tras mover unidades. La comprobación compara identidad, referencias, fechas, decisiones y cursor. El contrato de respaldo y restauración continúa en v11. |
| R08 · Tarjetas | Los menús se ubican dentro de las tarjetas. En lista se aprovechan título y duración almacenados. Una revelación explícita monta miniatura y sinopsis, y el menú omite la revelación cuando no hay detalles. Para Chrome se usó arte local sintético y transporte editorial inyectado. |

Los cuatro agregadores de progreso se repitieron con los informes redirigidos a `.expo/redesign-s5-evidence/`. Sus estados no sustituyen los resultados de los scripts hijos. S1, S2 y S3 contienen comprobaciones históricas que exigen que un escenario de reloj o una aserción de puntuación obsoleta fallen. Se conserva el resultado de esas comprobaciones y no se cambió su expectativa.

### Aceptación manual del refinamiento

1. Abrir el menú TEST y elegir **Abrir seguimiento granular TEST · 5.000 unidades**. En Web, abrir también `/dev/granular-review?size=5000` y `/dev/granular-review?size=5000&kind=manga`. Confirmar el tamaño, alternar vistas y desplazarse.
2. Abrir una ficha de prueba. Cambiar Estado desde el encabezado y comprobar que conserva la pestaña y vuelve el foco. En Web, recorrer las pestañas con flechas, Home y End y comprobar el borrador de Notas al regresar.
3. Entrar a Episodios o Capítulos. Editar la posición manual, cancelar, guardar y restablecer. Confirmar que las marcas siguen intactas. Comprobar una posición incompatible conservada en Mi registro de un formato sin ruta granular.
4. Seleccionar dos unidades desde su cuerpo. Abrir los tres puntos de otra unidad y cancelar su confirmación individual. Confirmar que sigue vigente la selección y que el recuento cambia tras confirmar un lote. Repetir con una unidad anunciada, fecha opcional y Limpiar.
5. Crear un grupo TEST con una unidad marcada y eliminarlo con confirmación. En Sin grupo, comprobar la unidad, su marca y fecha. En guía, comparar una tarjeta con y sin arte antes y después de la revelación.
6. Repetir las comprobaciones visuales a 320 y 390 px, escritorio y fuente 200 %. En Web usar teclado y lector. En Android instalado usar TalkBack, Atrás, teclado, gestos y navegación de tres botones. Comprobar que menús y barra contextual quedan por encima de los insets.

### Resultados de la revalidación

- **Chrome con Expo Router real:** Biblioteca y Retomar conservaron búsqueda, historial, pestaña y pinContext después del cambio de estado. En ficha pasaron el desplegable y el retorno de foco, navegación por flecha derecha, End y Home, borrador de notas, puntuación, cursor cero, capítulo decimal, cancelación, restablecimiento con marcas y posición incompatible conservada.
- **Chrome con fixtures:** galería S1, fichas remotas Kitsu, TMDB y MangaUpdates, seguimiento en lista y cuadrícula, confirmaciones, fechas, cancelación, selección independiente, revelación explícita y menús sin detalles ficticios. El recorrido de Backup v11 verificó exportación, caché parcial, conflictos, restauración y lectura offline con la página ya cargada. Metro no arranca en frío con la red desactivada.
- **Virtualización en Chrome TEST:** el menú directo y ambas URLs inicializaron 5.000 unidades. A 1100 × 950 se montaron 12 celdas por vista para el corpus de 12. Para 100, 1.000 y 5.000 se observaron 23 filas en lista, 40 celdas en el primer render de cuadrícula y 80 después de la primera carga incremental. Las mediciones están en `refinamiento-granular/s3-mounts.json`. En las primeras pruebas, los archivos persistentes agotaron el pool de SQLite Web. La conexión temporal independiente permitió repetir toda la matriz.
- **SQLite TEST:** suites granulares S1–S4, incluido el rollback y un recorrido de exportación v11 y restauración posterior a la eliminación de un grupo. Siguieron presentes la unidad, la marca y la fecha. Pasaron los contratos de identidad, sensibilidad, metadata, puntuación, apariencia y navegación aplicables, con el resultado histórico original preservado.
- **Android simulado:** contrato S1 de insets, foco, Atrás, carga inicial y contraste, y regresión del hotfix del reloj granular. La aceptación física y la acreditación real se registran en el cierre manual.
- **Agregadores históricos:** S4 pasó. S1, S2 y S3 finalizaron con código 1 por sus comprobaciones heredadas que esperan reproducir fallos de reloj y de la aserción anterior de puntuación. Los arneses de ficha y visibilidad actualizados pasaron de forma directa; la última corrida de S4 también los incluye. Los cuatro logs se guardaron como `refinamiento-final-sN-regressions.log`.
- **Layout:** Chrome comprobó 320 y 390 px, texto al 200 % simulado y escritorio. Las capturas actualizadas están en `refinamiento-fichas/`, `refinamiento-remotas/`, `refinamiento-granular/`, `refinamiento-corpus/` y `refinamiento-backup/`. Respecto del prototipo, la composición mantiene las etiquetas accesibles, la confirmación por lote y las fuentes o excepciones de cobertura que aporta el inventario real. El arte de unidad se muestra solo tras revelarlo.

OpenSpec quedó en **19/19** al registrar la aceptación definitiva.

TypeScript sin emisión, exportación Web offline, OpenSpec estricto y whitespace pasaron. Los parches se regeneraron desde ambos límites y se comprobaron con `git apply --reverse --check`. El inventario de S5 está en `.expo/redesign-s5.patch.inventory.txt` y el integral en `.expo/redesign-core-experience-final.patch.inventory.txt`. El índice real permanece limpio.

## Corrección de accesibilidad de pestañas, revisión externa de S5

La revisión externa comunicada aprobó el resto de R01–R08. La observación pendiente era la superposición en la barra de ficha de `local-informacion-texto-200-320.png`. El componente compartido mide el ancho de las etiquetas al peso activo y conserva la fila aprobada cuando caben. Cuando el espacio es insuficiente, apila las pestañas con su indicador y expone la orientación efectiva al lector. Las flechas verticales recorren la pila. En fila se mantienen Izquierda y Derecha. Home y End conservan su función en ambas orientaciones. El cambio de orientación conserva selección, foco y borradores.

### Android con bundle incorporado

Desde la raíz, usar el SDK de Android y JDK que ya usa el proyecto. Conectar el teléfono por USB con depuración habilitada. El Gradle del repositorio firma `release` con su clave de debug para este uso local e incorpora JavaScript mediante `export:embed`. Usar un dispositivo o perfil de prueba si se necesita mantener aislada la biblioteca personal. Si la aplicación instalada tiene otra firma, `adb install -r` rechaza la actualización. Conservar esa instalación y usar otro dispositivo o perfil de prueba.

```powershell
$env:EXPO_NO_DOTENV='1'
$env:EXPO_PUBLIC_MEDIA_REVIEW='0'
Push-Location android
try {
    .\gradlew.bat :app:assembleRelease --no-daemon --console=plain
    if ($LASTEXITCODE -ne 0) { throw 'Falló assembleRelease' }
} finally { Pop-Location }
$apk = 'android\app\build\outputs\apk\release\app-release.apk'
jar tf $apk | Select-String '^assets/index.android.bundle$'
adb devices -l
adb install -r $apk
```

Abrir una vez y preparar un título de prueba local si hace falta. Detener Metro, activar modo avión y comprobar que Wi-Fi también quedó desactivado. Forzar cierre y lanzar de nuevo sin conexión.

```powershell
adb shell am force-stop com.zekito.despueslaveo
adb shell am start -n com.zekito.despueslaveo/.MainActivity
```

Comprobar que Biblioteca y la ficha local arrancan, que se puede navegar por las secciones y que los datos locales siguen disponibles. En el dispositivo, repetir con TalkBack y fuente ampliada real. El modo TEST requiere `__DEV__`, por eso este APK de arranque offline abre la aplicación normal. El resultado de la comprobación física comunicada figura en el cierre manual.

### Validación de la corrección

Pasaron TypeScript, exportación Web, OpenSpec estricto y whitespace. Chrome comprobó la ficha local con Expo Router real y la ficha Kitsu con fixtures. En ambas se verificaron 320 y 390 px a 100 % y 200 % y escritorio a 100 %. Las aserciones verificaron que cada etiqueta queda dentro de su pestaña y que los rectángulos de texto no se superponen. En disposición vertical se comprobaron flechas Arriba y Abajo, selección y foco. El recorrido local también verificó flechas horizontales, Home y End y conservación de borradores. Pasaron asimismo las regresiones de fichas remotas de TMDB y MangaUpdates con fixtures.

Capturas en `refinamiento-fichas/` y `refinamiento-remotas/` bajo `.expo/redesign-s5-evidence/`, con prefijo `pestanas-`. Se actualizó `refinamiento-fichas/local-informacion-texto-200-320.png`. El 200 % corresponde a una simulación de ampliación tipográfica en Chrome.

## Aceptación definitiva de S5

La revisión externa definitiva fue favorable. El usuario comunicó aprobación manual en los 14 escenarios siguientes. Las pruebas automatizadas y las simulaciones se mantienen registradas por separado.

1. **Aprobado.** Estado desplegable y pestañas.
2. **Aprobado.** Resumen compacto y posición manual trasladada.
3. **Aprobado.** Selección múltiple sin activar ningún modo.
4. **Aprobado.** Tres puntos dentro de las tarjetas.
5. **Aprobado.** Eliminar un grupo conservando sus unidades.
6. **Aprobado.** Desplazamiento en el TEST de 5.000 unidades.
7. **Aprobado.** Pestañas legibles con texto ampliado.
8. **Aprobado.** Navegación con teclado.
9. **Aprobado.** Narrador de Windows.
10. **Aprobado.** Navegación mediante gestos y tres botones.
11. **Aprobado.** TalkBack y fuente ampliada.
12. **Aprobado.** Teclado e insets inferiores.
13. **Aprobado.** Arranque frío offline con bundle instalado.
14. **Aprobado.** Consulta y acreditación real de TMDB.

El correctivo de pestañas se verificó en el componente compartido, en las aserciones geométricas de Chrome y en las diez capturas de fichas local y remota. Queda registrada en el diseño, para un change posterior, la propuesta de marcar el intervalo entre unidades elegibles seleccionadas y evaluar el desmarcado equivalente.
