# Validación del bloque B

Boundary publicado `220e90862bd6e316c635fac97230e4a865f4ff2d` en `feat/anime-editorial-episode-guides`. El remoto coincide con HEAD. OpenSpec inició en 29/43. El índice estaba vacío de cambios. Git señalaba dos JSON históricos cuyo contenido coincidía con HEAD.

## Implementación

- `src/components/granular/GranularScreen.tsx` usa dos regiones hermanas. El resumen y las herramientas se desplazan en un ScrollView acotado. El inventario conserva su FlatList y las ventanas locales de 40 unidades. La altura del contenedor responde al viewport, áreas seguras, teclado y espacio de confirmación. La paginación y la barra quedan fuera de ambas regiones.
- Un salto de página reinicia el offset del inventario. Las recargas ordinarias conservan el nodo de la lista y la navegación persistente existente. Al cambiar Lista/Mosaico se intenta recuperar el UUID visible o enfocado, con estimación de desplazamiento si todavía no se midió su fila. La restauración exacta del offset y del foco de una tarjeta al cambiar de modo requiere comprobación adicional.
- `src/storage/granularLocalNavigation.ts` resuelve Seleccionar rango en una transacción de lectura con los predicados de ámbito, revisión, orden canónico y UUID. Devuelve filas marcadas y sin marcar, excluye retiradas, históricas y episodios Kitsu sin número absoluto. El resultado se aplica a la selección provisional. Marcar, desmarcar y editar fechas reutilizan la confirmación global y las transacciones de hasta 500 unidades.
- Selección y confirmación comparten el ancho útil del inventario, con acciones que pueden envolver. La confirmación recibe foco inicial en Web. `src/dev/mediaReview/GranularReview.tsx` aplica el inset superior al encabezado TEST y admite un fixture manual de 500 unidades. La ruta real conserva su inset propio.

## Reproducción

- TypeScript con `node_modules/.bin/tsc.cmd --noEmit`.
- Web con `node_modules/.bin/expo.cmd export --platform web --output-dir .expo/anime-editorial-b-web`.
- Desde este directorio, ejecutar `s1-editorial.cjs`, `s2-repositories.cjs` y `s3-repositories.cjs` con Node. El harness de repositorio comprueba resolución inversa, revisión obsoleta, rango marcado y conservación de decisiones.
- Ejecutar `s3-web.cjs` con `EDITORIAL_B_SCROLL_TEST=1` para el corpus de 500 unidades, o con `EDITORIAL_V4_EVIDENCE=1` para el recorrido integrado. Usar `EDITORIAL_EVIDENCE_DIR=.expo/anime-editorial-b-evidence` desde la raíz del repositorio.
- Validar con `openspec validate add-anime-editorial-episode-guides --strict`, `openspec validate --specs --strict` y `git diff --check`.

## Resultados y estado

- Chrome TEST validó el corpus de 500, scroll independiente en Lista y Mosaico, salto entre páginas, selección provisional de cinco unidades y cancelación sin escrituras. Hay capturas de confirmación a 320, 390, 768 y 1280 px y al 200 % de zoom.
- El recorrido integrado de 12 y 5.000 unidades comprobó filtrado, restauración, selección inclusiva, las 3.200 marcas con 1.200 anunciadas y un solo permiso, y el resultado parcial de 500 confirmadas y 520 pendientes. El clic sintético en el cierre del resultado se quedó sin efecto. Se reejecutó el caso aislado con eventos de puntero de Chrome y pasó, incluida la cancelación y ejecución de Desmarcar todos.
- Pasaron S1, S2 y S3 de repositorio, incluidos Backup v12, revisiones, intervalos de extremos invertidos y marcados, rango mixto y concurrencia externa. La ruta real de Episodios pasó con restauración v12, sensibilidad y revelación explícita. Los recorridos Chrome que completaron sus aserciones registraron cero solicitudes externas.
- B.2 y B.4 completas. OpenSpec queda en 31/43. B.1 y B.3 siguen abiertas por los casos de posición y foco que requieren evidencia física de Android, junto con gestos, áreas seguras, navegación y teclado. B.5 continúa pendiente de revisión y aceptación.

## Aceptación física pendiente

En MediaReview TEST y en la ruta de un título descartable, comparar el encabezado y Volver con gestos y navegación de tres botones. Desplazar ambas regiones en Lista y Mosaico, editar la página con teclado nativo y verificar que la barra permita acceder a la última fila. Con TalkBack, recorrer buscador, paginación, selección y confirmación. Probar el retorno a una página persistida y verificar el ancla tras marcar y actualizar. La aceptación física de A corresponde a V4 anterior a este cambio.

## Correctivos B-R01–B-R04

- **B-R01.** Al alternar Lista/Mosaico se captura el UUID y la posición relativa de la fila. Cuando la nueva composición la monta, se corrige el scroll a partir de su geometría. El cálculo por índice solo acerca la fila si aún se encuentra fuera de la ventana virtual. La verificación termina al alcanzar el margen de ajuste o al agotar los reintentos. Cambiar de página, cambiar el ámbito o iniciar un desplazamiento deliberado invalida el ajuste pendiente. La prueba de Chrome distingue las columnas y compara el ancla relativa con un margen de 8 px para el fixture.
- **B-R02.** La confirmación reserva altura para sus acciones y las opciones de fecha tienen scroll propio. En Chrome se comprueba la intersección efectiva de Confirmar y Cancelar con el viewport a 320 px y zoom al 200 %, además de Tab y el retorno a la acción de origen. Los insets, el teclado abierto y TalkBack siguen pendientes en Android físico.
- **B-R03.** El recorrido parte de los episodios 42 y 46 en dos páginas naturales del fixture de 500. Comprueba ampliación provisional, cancelación, marcado, intervalo mixto, edición de fechas y desmarcado. El caso de 12 unidades verifica que extremos de distintos grupos no habilitan la acción y que una revisión externa o un cambio de fuente invalidan la selección. Las pruebas SQLite comprueban el contrato de solo lectura y revisión del resolvedor.
- **B-R04.** Las capturas `b-lista-390.png`, `b-mosaico-390.png`, `b-ancla-restaurada.png`, `b-rango-entre-paginas.png` y `b-confirmacion-320-200.png` corresponden al recorrido focalizado con aserciones de geometría. El clic DOM sintético tras el fallo de lote no reprodujo el cierre. El evento de puntero enviado por Chrome sí accionó el control, con verificación posterior de que el panel había desaparecido. La interfaz incorpora también Escape como ruta explícita de teclado. Esa diferencia de eventos no acredita el comportamiento de Enter en Android.

La pasada focalizada final pasó en Chrome TEST. A 320 px y 200 % ejecutó Confirmar y Cancelar con eventos de puntero, desplazó las opciones de fecha y comprobó Tab, Escape y retorno de foco. También verificó que el scroll del inventario permanece dentro de 8 px de la posición previa tras marcar sin cambiar de página. Pasaron TypeScript, la exportación Web en `.expo/anime-editorial-b-r-web-verified/`, el change y las 31 especificaciones principales en modo estricto, y la regresión S3 de repositorio.

La pasada aislada de operaciones masivas volvió a pasar con cero solicitudes externas. Verificó 3.200 marcas con una autorización para 1.200 episodios anunciados, el fallo deliberado del segundo lote con 500 confirmadas y 520 pendientes, y Desmarcar todos tras cerrar con puntero.

La pasada integrada final de Chrome también pasó con cero solicitudes externas. En el corpus de 5.000, el harness verifica primero la página persistida y luego desplaza la ventana virtual hasta montar la fila 4929. En la pasada anterior la página ya era correcta, pero esperar esa fila sin desplazar la ventana agotaba el plazo.

## Correctivos B-R05–B-R07

El checkpoint de B todavía no se publicó. El patch conserva el boundary original `220e90862bd6e316c635fac97230e4a865f4ff2d` e incluye B y sus correctivos. El usuario informó que aprobó las ocho comprobaciones funcionales de B en Android físico. Esa aceptación corresponde a la implementación anterior y se conserva como evidencia histórica.

- **B-R05.** La ficha proyecta el último ámbito seleccionado por obra y su enlace abre esa misma fuente, temporada o grupo. La preferencia se guarda en el mecanismo local existente y se valida contra las fuentes disponibles al volver a la ficha. Si desaparece la referencia o el grupo, se recupera un ámbito válido. El selector de la ruta granular sigue dando acceso a las demás fuentes.
- **B-R06.** La última posición usa una fila localizada con acceso directo al editor. El editor ofrece Restablecer con confirmación explícita. Episodios conserva el avance rápido. La ficha mantiene el cursor manual como información independiente de la fuente seleccionada.
- **B-R07.** Una lista exterior contiene el encabezado, resumen, herramientas, inventario y paginador en orden continuo. Solo la lista interior de hasta 40 unidades tiene altura acotada. Su contexto de virtualización independiente permite que ambas listas conserven sus propios offsets y evita que la interior comparta el desplazamiento exterior. La barra contextual se mantiene alineada fuera de ambas. La altura del resumen se mantiene al seleccionar. Respecto de las referencias 05 y 06 de V4, el recorrido conserva el orden y el paginador posterior al inventario, con los controles y temas nativos de la aplicación.

Los cambios abarcan `GranularScreen.tsx`, `GranularPreview.tsx`, `PersonalProgressSection.tsx`, la ruta `app/title/[id]/units.tsx`, `GranularReview.tsx` y la persistencia de navegación en `granularLocalNavigation.ts`. Se actualizaron el harness Chrome, la propuesta, el diseño, las tareas y el delta de seguimiento granular.

### Evidencia del correctivo

- `EDITORIAL_B_CONTINUOUS_TEST=1` con `s3-web.cjs` pasó en Chrome TEST. El recorrido del corpus de 5.000 verificó el desplazamiento de la página hasta Tu seguimiento, el scroll interno hasta el paginador, la altura del resumen antes y después de seleccionar, y el regreso a la ficha con una sola fuente. Probó el enlace del ámbito representado al alternar Kitsu, Tu lista y TMDB. Las capturas `b-r07-01` a `b-r07-07` documentan la secuencia. La matriz `b-r07-{320,390,768,1280}-{lista,mosaico}.png` documenta las dos composiciones y `b-r05-ficha-manual-clara.png` documenta el tema claro.
- `EDITORIAL_B_SCROLL_TEST=1` pasó con la página exterior continua. Conservó la validación de ancla, offset, foco, rango entre páginas naturales, operaciones posteriores y acceso por teclado a las confirmaciones con texto ampliado. La pasada integrada de Chrome TEST volvió a comprobar la ventana local, el segundo lote y la restauración, con cero solicitudes externas.
- Pasaron TypeScript, las suites de S1, S2 y S3, la exportación Web a `.expo/anime-editorial-b-r07-final/` y la validación estricta del change y de las 31 especificaciones principales.
- En SQLite descartable, la regresión de S3 reabrió la base tras seleccionar un grupo manual, Kitsu y una temporada TMDB. Verificó el ámbito exacto por título y comparó las unidades, marcas, fechas, cursor y revisión granular antes y después de guardar la preferencia.
- La pasada final de Chrome envió eventos de rueda del navegador sobre ambas regiones. Girar la rueda sobre el inventario desplazó sus unidades y conservó el offset exterior. Dos intentos de lanzamiento dentro del sandbox fallaron antes de abrir la aplicación por un error de Crashpad. La repetición con el perfil descartable fuera del sandbox pasó.
- El próximo recorrido físico debe verificar la transición de gestos entre la página y el inventario en ambos sentidos, también con navegación de tres botones, teclado abierto y TalkBack. Debe comprobar el regreso a la ficha tras cambiar de fuente y la conservación del ancla y del foco al alternar vistas y aplicar una decisión. Las capturas de Chrome acreditan la composición Web y sus interacciones automatizadas. El trackpad y los gestos de Android del correctivo requieren evidencia de plataforma.

OpenSpec permanece en 31/43. B.1, B.3 y B.5 conservan pendientes de aceptación aplicables al correctivo. La aceptación de las funcionalidades de B que se mantienen se conserva en este informe.

### Límites del desplazamiento interno

Lista y Mosaico comparten el ancho útil de seguimiento. El ancho se aplica al viewport de la lista virtualizada, de modo que el indicador y la superficie que recibe el gesto terminan en el borde del inventario. Los márgenes, el resumen, las herramientas y el paginador quedan en la página exterior. En Web se conserva la propagación de desplazamiento del navegador al llegar a un extremo. En Android las dos listas conservan el desplazamiento anidado y la lista interna recibe el contacto dentro de sus propios límites.

Pasó `EDITORIAL_B_CONTINUOUS_TEST=1` con hit testing y eventos de rueda de Chrome en Lista y Mosaico a 390 y 1280 px. Dentro del inventario se desplazaron las unidades y quedó fijo el offset exterior. En el margen ocurrió lo inverso. En el extremo superior de la lista interna, la rueda continuó desplazando la página. Las capturas de escritorio muestran el indicador junto al borde del inventario. Pasaron TypeScript y OpenSpec estricto del change y de las 31 especificaciones. La evidencia Web corresponde a eventos de rueda de Chrome. No se informó una prueba específica con trackpad físico.

## Aceptación definitiva de B

La revisión externa definitiva de B-R01–B-R07 fue favorable. El usuario confirmó en Android físico las ocho comprobaciones originales y las cuatro adicionales del correctivo final:

1. Página exterior continua.
2. Scroll interno delimitado al contenedor del inventario.
3. Persistencia de la fuente y resumen correspondiente en la ficha.
4. Conservación de posición, cambio de vista, teclado y barra contextual.

Esta aceptación de Android fue informada por el usuario. Las pruebas automatizadas de Chrome y sus capturas acreditan el recorrido Web por separado.

### Compatibilidad de virtualización en release

`GranularScreen.tsx` depende de `VirtualizedList.contextType`, un detalle interno de React Native y React Native Web. El proveedor con valor nulo aísla el contexto de la lista interior para que conserve su propia virtualización y su desplazamiento. Al actualizar React Native, React Native Web o Expo, conviene verificar que el contexto siga disponible y revisar en builds release de Web y Android la separación de regiones, el encadenamiento de gestos, las ventanas de 40 unidades, el ancla y el foco en Lista y Mosaico.

### Estado del checkpoint

B.1 y B.3 cerradas. OpenSpec queda en 33/43. La consulta directa de la rama remota confirmó que sigue en el boundary original `220e90862bd6e316c635fac97230e4a865f4ff2d`. B.5 queda pendiente únicamente de verificar y registrar el checkpoint publicado de B. Ese cierre llevará el change a 34/43. El patch acumulado se genera desde el boundary original.

Al iniciar C se verificó directamente que la rama remota publica el checkpoint de B `1c7fff2f10da5b6a2646dd3e7a5c804f6b2e90e2`, idéntico a HEAD y a la referencia upstream local. Queda cerrada B.5 con 34/43 tareas, antes de implementar C.
