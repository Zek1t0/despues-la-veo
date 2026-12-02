# S2 · Navegación y Biblioteca

Rama `feat/redesign-core-experience`. El checkpoint S1 `56dd6a6ec6fbc6123f65391d1156795fe99219fc` coincidió con la referencia remota antes del APPLY. PROPOSE comienza en `087f8ab`. Las tareas 2.1–2.4 están completas. La revisión externa técnica y visual de S2, incluidas R01–R14, fue favorable. El usuario completó la aceptación manual y aprobó explícitamente S2.

## Decisiones de implementación

- La barra muestra Biblioteca, Buscar y Actividad. Biblioteca es la primera ruta. Etiquetas y Ajustes siguen resolviendo sus URLs existentes. El historial de tabs permite volver y su botón Volver usa Biblioteca si no existe origen. Colecciones e Inbox se abren directamente desde Biblioteca, manteniendo `/organize` para enlaces históricos. Las rutas y parámetros de ficha, selector local, alta manual y recomendación se conservan. Las fichas abiertas desde Retomar reciben el pin de Biblioteca.
- Retomar considera el mismo snapshot visible que el catálogo y solo títulos en curso. Su orden es decreciente por el mayor reloj confirmado de cursor o decisiones granulares. Solo si no hay reloj de progreso usa `updatedAt` del título. El empate se resuelve por ID local. Una decisión negativa también aporta reloj y sigue sin contar como marca positiva. Un cursor restablecido puede aportar recencia sin producir texto de posición. Las marcas se presentan por separado del cursor.
- El snapshot lee `SUM(marked)` y `MAX(updated_at)` en una agregación granular por lotes de hasta 400 IDs y conserva la lectura agrupada del cursor. Ambas lecturas están en la transacción del snapshot con los títulos y pins. Retomar se recalcula con invalidación tras commit y al recuperar foco. No usa los relojes de descarga, sinopsis ni fechas civiles de consumo. Retomar usa arte disponible en caché nativa o el fallback existente. La versión Web usa fallback en ese carrusel para evitar solicitudes de arte nuevas.
- Hasta cuatro muestras en el carrusel, con indicio visual por la tarjeta parcial y sin scrollbar visible. Ver todos amplía la misma selección en el listado virtualizado. Volver a Biblioteca recupera los criterios de inventario. Las consultas de texto y los filtros del inventario no cambian los criterios de Retomar.
- Se aplicó la composición V2 sobre los controles de S1. La presentación alterna Detalle y Mosaico y el nombre accesible indica la próxima vista. Orden y filtros abren paneles independientes con filas compartidas. Los chips controlan la clasificación y Limpiar conserva el orden y la vista. Se mantuvieron los siete órdenes, cinco estados, nueve opciones de clasificación, edición de estado, pin, borrado, puntuaciones y estado de sensibilidad.
- El encabezado de contenido participa del scroll de la lista. La barra de tabs posee el inset inferior y Biblioteca aplica los laterales. El listado conserva la virtualización y adapta las columnas a ancho y escala. Los estados de carga y error permiten acceder a la búsqueda y a los accesos de Biblioteca.

## Pulido posterior a revisión externa

- Colecciones y Etiquetas usan tarjetas compactas con superficie propia, icono del acento efectivo y borde visible durante foco o pulsación. Inbox conserva menor jerarquía. Selector local y alta manual comparten una fila cuando el ancho y la escala lo permiten. El layout conserva wrapping, búsqueda y paneles separados.
- Retomar mantiene `cacheOnly`. La prueba de Android simuló consulta local de caché, hit admitido con `only-if-cached`, miss, arte ausente y error del renderer. Web de producción sigue mostrando el fallback porque cargar una URL de arte no garantiza un acceso exclusivo a caché. El corpus usa cuatro ilustraciones estáticas empaquetadas, anime con cursor, manga con una marca independiente, película, serie y un título sin arte. La inyección requiere un contexto TEST y un recurso empaquetado que el componente acepta únicamente en desarrollo. Las portadas remotas continúan bajo sus políticas existentes.
- Focus, reintento e invalidación usan el mismo observador agrupado. Un resultado obsoleto por invalidación se descarta incluso si falla. Cada snapshot reemplaza ambos resultados de progreso. Si una fuente falla se conservan únicamente los valores confirmados por la otra lectura, el orden usa los relojes disponibles y aparece un aviso recuperable. Un resultado vacío exitoso queda vacío. La prueba SQLite cubrió ambos fallos independientes, fallo conjunto, recuperación, desmarcar la última unidad, eliminación con cascada y reinserción de un título sin resucitar relojes antiguos.
- Ver todos abre `/retomar`, una ruta de Expo Router oculta en la barra. Los tres destinos visibles se conservan. La ruta usa la misma proyección de Biblioteca con el listado completo y conserva el inventario montado. El observador pertenece a la pantalla enfocada. Volver usa el historial del router y ofrece Biblioteca como destino de respaldo desde una entrada directa. Si desaparecen los elegibles, la ruta muestra su estado vacío. El spec aprobado exige acceso a todos y el mismo orden y permite una ruta propia.
- Un fallo del snapshot completo oculta el carrusel previo y el aviso parcial. La siguiente lectura exitosa recupera el carrusel. Las pruebas distinguen el fallo vigente de los resultados exitosos o fallidos invalidados mientras estaban pendientes.
- Colecciones y Etiquetas dejan que el ancho intrínseco del contenido determine el salto de fila. Las aserciones de Chrome comprueban que los rectángulos reales del texto queden dentro de las tarjetas y del viewport a 320 y 390 px, con texto normal y al 200 %. Al contrastar el mosaico contra el ancho útil de la lista, la medición detectó que el ancho anterior invadía el espacio de la barra vertical. Las tarjetas de columna única toman el ancho del contenedor y las filas con varias columnas permiten contraer las tarjetas dentro del ancho útil. `titleGridColumns` y sus criterios se conservan.

## Aceptación manual comunicada por el usuario

Durante la aceptación con una biblioteca real en Android y Web, el usuario comprobó Retomar con cuatro y cinco títulos en curso. Sin títulos en curso, la ausencia del bloque correspondía al comportamiento esperado. El usuario confirmó la aceptación manual de S2 tras la revisión favorable de R01–R14. Su comunicación no desglosó resultados por dispositivo, gesto, TalkBack o escala nativa de fuente.

## Ajustes R06–R14
- Biblioteca reserva una fila para contador y Limpiar. Filtros conserva su ancho al señalar un Estado activo y ante un fallo completo se retira el contador. Los chips son el único control visible de Clasificación.
- Estado se aplica inmediatamente en un modal centrado limitado por el área segura. Su encabezado contiene Cerrar y el cuerpo puede desplazarse de forma independiente. Usa el mismo cierre exterior, Atrás nativo y Escape Web que el panel compartido y devuelve el foco a Filtros.
- Alta manual incorpora una flecha de regreso. Recomendaciones usa el mismo destino y datos históricos, con una superficie de acción de menor jerarquía que Colecciones y Etiquetas. Biblioteca oculta la barra de desplazamiento visual en Web y alinea Ajustes con el margen del contenido.
- Expo Router usa `/biblioteca`, `/buscar`, `/actividad` y `/retomar`. Los alias en el stack raíz reemplazan `/libreria` y `/actualizaciones` y pasan sus parámetros al destino. En Chrome se recorrieron los enlaces históricos, el historial, la selección de pestaña y los retornos a Biblioteca desde Alta manual y Recomendaciones conservando los criterios. Retomar se comprobó con 0, 1, 4 y 5 títulos. La prueba de layout de pestañas se ejecuta con hooks simulados.
- Chrome TEST comprobó geometría estable al activar y limpiar filtros, selección accesible de Estado, modal centrado a 320 y 390 px con texto ampliado al 200 %, Escape y desplazamiento vertical sin barra ni desbordamiento horizontal en escritorio. La compilación Web, TypeScript, OpenSpec estricto, los contratos S1/S2, progreso personal, granular y sensibilidad se ejecutaron de nuevo.
- OpenSpec documenta las decisiones de S3 sobre el cursor, borradores, Alta manual e insets. El rediseño interno de Etiquetas, Colecciones, Recomendaciones, Actividad y Ajustes queda en la planificación posterior.

## Revisión con TEST

Desde PowerShell en la raíz del repo:

```powershell
$env:EXPO_PUBLIC_MEDIA_REVIEW = '1'
$env:EXPO_NO_DOTENV = '1'
node node_modules/expo/bin/cli start --web --lan --port 8212
```

- **Chrome:** abrir `http://localhost:8212/dev/media-review?library=s2`. El corpus usa Biblioteca de producción con dependencias inyectadas y una base del entorno TEST. Los accesos muestran el destino que solicitaría la pantalla. Volver de destino TEST regresa al corpus. Los botones de la parte superior permiten alternar paleta, tema y corpus. Para reproducir la evidencia automatizada, detener ese Metro y ejecutar `node docs/testing/redesign-core-experience/s2-web.cjs` o seleccionar otro puerto mediante `S2_METRO_PORT`.
- **Android:** conectar el teléfono a la red del equipo, abrir el QR de Metro desde un cliente de desarrollo compatible y pulsar **Abrir Biblioteca S2 TEST**. Para un development build instalado, iniciar Metro con `start --dev-client --lan --port 8212`, conservando las variables anteriores. Este modo conserva el aislamiento de la biblioteca personal. Este entorno permite revisar gestos, navegación de tres botones, Atrás desde accesos y enlaces, teclado, TalkBack y escala de fuente del dispositivo.

## Evidencia

Capturas reales de Chrome en `.expo/redesign-s2-evidence/`. La barra superior de revisión identifica controles y corpus TEST. Las capturas `expo-router-retomar-390.png` y `biblioteca-expo-router-escritorio.png` usan Expo Router real con datos sintéticos.

| Captura | Recorrido |
|---|---|
| `original-oscuro-390-retomar.png`, `retomar-todos-390.png` | Retomar, máximo inicial, Ver todos y orden compartido. |
| `retomar-sin-arte-390.png`, `progreso-no-disponible-390.png` | Fallback sin arte y lecturas fallidas con reintento. |
| `snapshot-fallido-390.png` | Fallo completo recuperable, con Retomar oculto. |
| `accesos-normal-{320,390}.png`, `lavanda-texto-web-200-{320,390}.png` | Accesos y mosaico comprobados con límites geométricos. |
| `expo-router-retomar-390.png` | Ruta real de Retomar con la barra de destinos visible. |
| `original-claro-320-organizacion.png` | Encabezado con Ajustes y accesos de organización. |
| `orden-320.png`, `filtros-320.png` | Paneles independientes. |
| `filtros-texto-web-200-{320,390}.png` | Modal centrado con fuente y altura de línea ampliadas. |
| `biblioteca-escritorio-1280.png`, `filtros-escritorio-1280.png`, `biblioteca-expo-router-escritorio.png` | Biblioteca, Ajustes y diálogos en escritorio. |
| `mosaico-filtrado-320.png`, `sin-coincidencias-320.png` | Filtros y búsqueda sin resultados. |
| `detalle-320.png`, `mosaico-320.png` | Vistas del inventario. |
| `vacia-320.png`, `sin-retomar-320.png` | Biblioteca vacía y corpus sin obras en curso. |
| `lavanda-claro-320.png`, `lavanda-texto-web-200-320.png` | Paleta representativa y ampliación simulada de fuente y line-height en Chrome. |

## Pruebas automatizadas y contratos simulados

- `s2-contract.cjs` verificó entrada, tres destinos y retornos, lotes 400/400/1, snapshot real en SQLite TEST, pin conservado, desempate, respaldo y reloj cero, sensibilidad, marca, desmarcado, corrección y reset confirmados, invalidación posterior al commit, rechazo de versión obsoleta, actualización editorial y marcas independientes con cursor ausente, restablecido o incompatible. La red estaba bloqueada en el harness.
- `s2-web.cjs` verificó scroll horizontal sin scrollbar, cuatro muestras, acceso a todos, destinos de ficha y organización mediante rutas inyectadas, orden, filtros combinados con chips exteriores y Estado en el modal, búsqueda vacía, limpiar con orden y vista conservados, temas y representaciones.
- Pasaron la matriz de tema y componentes S1, Chrome S1, apariencia 2/3/7/11/12, el harness Android del hotfix y su prueba Chrome de cuatro fichas, progreso manual S1/S2, granular S1/S3/S4, sensibilidad de metadata sección 7, backup v8 y v11, e identidad universal sección 3.
- Las suites históricas de apariencia 1, 5, 6 y 8 conservan sus aserciones y siguen registradas. En la 6 la primera aserción ahora busca un `inputBackground` inline que legítimamente vive en `OrganizationInput` desde S2. La aserción previa sobre `dangerSurface` ya fallaba en el checkpoint. La sección 4 de UI de metadata también termina en el checkpoint con el mismo guard del harness al cargar el módulo granular. Ese guard impide tocar datos personales. La validación de S2 utiliza el contrato aislado y la galería.
- TypeScript, exportación Web de producción, OpenSpec estricto y whitespace verificados.

Chrome TEST usa componentes reales de Biblioteca con destinos inyectados para verificar arte, fallback, fallos, recuperación, criterios del inventario y desaparición de elegibles. El contrato simulado inspecciona la configuración del layout y la lista de rutas. El modo `S2_ROUTER_TEST=1` arrancó Expo Router real en un perfil desechable de Chrome con datos sintéticos y red externa bloqueada. Verificó alta manual, acceso a `/retomar`, ficha con `pinContext=library`, Atrás de Chrome, cambio de pestaña y retorno, conservación de consulta, filtro, orden y mosaico, y apertura y regreso de Colecciones, Etiquetas, Recomendaciones y selector local. El contrato Android simulado verificó insets y eventos nativos en el harness. La aceptación manual comunicada por el usuario se registra por separado.

## Inventario acumulado desde S1

| Área | Archivos |
|---|---|
| Rutas | `app/(tabs)/{_layout,actividad,biblioteca,retomar}.tsx`, alias históricos en `app/{actualizaciones,libreria}.tsx`, `app/{_layout,index,library-picker,manual-entry}.tsx`, `app/organize/{index,recommendations/index}.tsx`, `app/title/[id].tsx` |
| Tema | `global.css`, `src/theme/darkOriginalBaseline.ts` |
| Componentes | `src/components/ActionPanel.tsx`, `src/components/organization/OrganizationUI.tsx`, `src/components/browsing/{DetailPoster,MediaPoster,ResumeTitleCard}.tsx` |
| Retomar | `src/core/resumeLibrary.ts`, `src/storage/granularPresentationRepo.ts`, `src/storage/libraryScreenSnapshot.ts`, `src/storage/libraryInvalidation.ts` |
| Galerías TEST | `src/dev/mediaReview/{MediaReview,ReviewRoot,S2LibraryReview}.tsx`, `src/dev/mediaReview/session.ts` y cuatro PNG en `src/dev/mediaReview/artwork/` |
| Validación | `docs/testing/redesign-core-experience/s2-{contract.cjs,web.cjs,validation.md}` y harnesses históricos que resuelven la ruta de Biblioteca o inspeccionan la barra de pestañas. |
| OpenSpec | `proposal.md`, `design.md`, `tasks.md` y los deltas de navegación, vistas, ficha y progreso manual. |

El inventario por archivo, incluidos los cuatro recursos binarios nuevos, se puede consultar con `git apply --stat .expo/redesign-s2-desde-56dd6a6.patch`.
