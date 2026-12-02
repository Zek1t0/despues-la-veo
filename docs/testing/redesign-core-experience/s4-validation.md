# S4 · Seguimiento granular

Boundary S3 publicado `40566bb084c7a6a2342f608134446d9bd12b1128`, rama `feat/redesign-core-experience`. Al iniciar se verificaron HEAD, origin, 3.4 completada, 11/19 tareas e índice y árbol limpios. La revisión externa y aceptación manual se registran en 4.4.

## Cambios y contraste con V2

- El seguimiento distingue origen y alcance, resumen, modo de presentación, filtros, selección y operaciones de inventario. La cuadrícula inicia para series y la lista para formatos que requieren mayor espacio. Ambas vistas conservan identidades, unidades reales, paginación y menús de unidad. El selector de temporada reutiliza el panel y las filas de S1.
- La selección muestra contador, salida, limpieza y operaciones masivas en una barra sobre el inset inferior. La marca persistida y la selección provisional tienen representaciones distintas. La confirmación individual vigente, las fechas, los lotes, las exclusiones y las reglas de concurrencia permanecen a cargo del flujo existente.
- La cobertura mantiene denominadores acreditados, parciales sin porcentaje, marcas externas, procedencia, fecha de consulta y reevaluación de vigencia. Las operaciones de inventario y guía conservan sus validaciones y reintentos.
- La ficha local reserva margen para el acceso TMDB. Las fichas local y remotas aplican insets laterales en el contenido y conservan sus acciones. Información reúne campos disponibles por tema y fuente, apila campos largos o con fuente ampliada, y omite el texto repetido de Resumen conservando la atribución y el idioma. Calificar o la nota vigente enfoca el editor existente y permite cerrar con retorno al origen.
- La composición sigue las decisiones de V2 y del brief registradas en OpenSpec. El HTML fuente de V2 no estaba disponible en esta sesión para un cotejo directo. La confirmación vigente y la cobertura comprobable prevalecen ante datos parciales, anunciados, especiales o restaurados.

## Revisión externa y aceptación manual

El usuario comunicó una revisión externa técnica y visual favorable del parche de 18 archivos y las 48 capturas. La revisión externa definitiva fue favorable. El usuario comunicó la aceptación manual de S4 y aprobó las siguientes seis comprobaciones. La tarea 4.4 queda completada y OpenSpec queda en 15/19.

- Calificar abre directamente el editor.
- Cancelar conserva la puntuación anterior.
- Guardar actualiza correctamente la puntuación.
- Las unidades sin detalles no muestran menús vacíos.
- El seguimiento granular funciona correctamente.
- Aceptación general de S4 en Android y Web.

La aceptación general en Android y Web se registra con el alcance comunicado. Las comprobaciones físicas específicas de la guía carecen de resultados individualizados.

### Correcciones sobre el checkpoint publicado

- R01 comparte las condiciones de disponibilidad entre el disparador y las acciones. Una unidad remota sin sinopsis ni imagen carece de menú en lista y cuadrícula. La gestión manual y la apertura explícita de detalles siguen disponibles cuando corresponden.
- R02 abre el mismo editor de puntuación en una pulsación. Para un título sin valorar, 7.0 se usa como propuesta del borrador. Los ajustes y la opción de quitar la puntuación afectan al borrador hasta Guardar. Cancelar recupera la sección y el foco de origen. Guardar usa la cola y las validaciones existentes.
- La revisión anterior corresponde al checkpoint publicado `b0fcb7a3deefa73544873e14ad9574d407f9b156`. El usuario comunicó la aprobación externa definitiva de R01 y R02, del parche de siete archivos y de la evidencia visual actualizada. El refinamiento futuro de selección múltiple sigue registrado en el diseño de OpenSpec.
- La regresión granular usa un episodio remoto sintético sin sinopsis ni imagen junto a otro con detalles. Las capturas `s4-r01-sin-opciones-lista.png` y `s4-r01-sin-opciones-cuadricula.png` muestran ambos casos.
- El recorrido de puntuación comprueba la apertura directa, la separación del valor confirmado y el borrador, la cancelación con y sin valor anterior y el guardado explícito. El contrato de la cola verifica que solo Guardar invoca la escritura. Capturas `s4-editor-calificar-390.png` y `s4-r02-editar-puntuacion-390.png`.
- TypeScript, build Web offline y las regresiones focalizadas de puntuación, sensibilidad, progreso manual, granular y Backup v11 pasaron. La evidencia de estas correcciones corresponde a Chrome con Expo Router real y fixtures TEST. El alcance de la aceptación manual comunicada figura arriba.

## Pruebas ejecutadas

- TypeScript, exportación Web offline, OpenSpec estricto y whitespace.
- Expo Router real en Chrome desechable para navegación de Biblioteca y ficha, edición de notas y cursor, Calificar, guardado de puntuación, retorno de foco e Información local. Las fichas remotas TEST de TMDB, MangaUpdates y Kitsu montaron las vistas reales con fixtures sin credenciales. Chrome también comprobó las rutas restringidas.
- Galería S1, S2 y contratos de componentes. Regresiones con SQLite aislado para seguimiento, progreso manual, backup v8/v11, sensibilidad e identidad. Los casos históricos de metadata 4 y dominio expandido 5 siguen documentados en el informe S3.
- Chrome granular verificó lista y cuadrícula, foco y selección por teclado, marcado y desmarcado, limpieza, filtros, temporadas, fechas de anunciadas, rangos con coincidencias y cobertura acreditada, parcial y vencida. En los corpus de 12, 100, 1.000 y 5.000 unidades se midieron respectivamente 12/12, 14/40, 14/40 y 14/40 celdas montadas en lista/cuadrícula tras la espera del arnés.
- El contrato de Información comprobó fuentes iguales y mixtas, fecha de precisión anual, grupos ausentes, campos de idioma y columnas que se apilan al ampliar la fuente. Es un arnés de render, separado del recorrido real.
- El contrato Android simulado comprobó insets y Atrás en los componentes compartidos, y reevaluación de día, primer plano y vencimiento en seguimiento. Para TalkBack, teclado nativo, gestos e insets físicos corresponde la revisión manual.

## Evidencia e inventario

- Capturas en `.expo/redesign-s4-evidence/`. `s3-lista.png`, `s3-cuadricula.png`, `s3-seleccion.png` y `s3-rango-320.png` son capturas nuevas del arnés granular preexistente. Las capturas `s4-seleccion-*-texto-200.png` usan simulación de tamaño e interlineado en Chrome.
- `s4-editor-calificar-390.png` y `s4-informacion-local-390.png` corresponden a Expo Router real. `s4-cache-temporada-*.png` muestran guía restaurada sin red mediante el arnés de backup.
- Producción afectada: `GranularScreen`, `EditorialDetails`, ficha local y fichas TMDB, Kitsu y MangaUpdates. El diff también incluye los lanzadores TEST, las regresiones focalizadas y cuatro artefactos de OpenSpec. El inventario exacto por archivo se puede consultar con `git apply --stat .expo/redesign-s4.patch`. Las capturas se entregan aparte.

## Inicio de TEST

Desde PowerShell en la raíz del repositorio.

```powershell
$env:EXPO_PUBLIC_MEDIA_REVIEW='1'
$env:EXPO_NO_DOTENV='1'
$env:EXPO_OFFLINE='1'
node node_modules/expo/bin/cli start --web --lan --port 8280
```

En Web, abrir [fixture granular de 12 unidades](http://localhost:8280/dev/granular-review?size=12). Usar `kind=manga` para capítulos decimales, `contract=partial` para cobertura parcial y `size=5000` para el corpus grande. En Android, ejecutar el mismo comando con `start --dev-client --lan --port 8280` en lugar de `start --web --lan --port 8280`. Abrir el cliente de desarrollo desde el QR y pulsar **Abrir seguimiento granular TEST**, luego **Abrir lista TEST**. La galería abre bases TEST propias.

Para repetir las capturas automatizadas sin un Metro previo en ese puerto.

```powershell
$env:REDESIGN_S4_CHECK='1'
$env:S3_EVIDENCE_DIR='.expo/redesign-s4-evidence'
$env:S3_METRO_PORT='8280'
node docs/testing/granular-episodic-tracking/s3-web.cjs
```

## Guía de reproducción manual

- En Android comprobar gestos y tres botones, TalkBack, fuente del sistema al 200 %, y teclado abierto en Fecha elegida y en un editor manual. Con selección activa, comprobar que la barra queda por encima de la navegación y se puede llegar a cada acción.
- En Web revisar foco con Tab, Enter y Escape, selector de temporada y retorno tras cerrar Calificar. Repetir a 320 y 390 px y en escritorio.
- Marcar y desmarcar individualmente y por lote, cambiar filtro y alcance, limpiar y salir sin escribir. Comparar especiales, retiradas, anunciadas, decimales y cobertura parcial o vencida. Revisar que el cursor manual permanezca independiente.
- Abrir fichas con y sin proveedor, comparar márgenes y verificar Información con fuentes iguales o mixtas. Comprobar la vuelta al origen al cerrar el editor de puntuación.
