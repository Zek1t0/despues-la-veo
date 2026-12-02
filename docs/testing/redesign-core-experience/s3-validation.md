# S3 · Fichas y editores

Rama `feat/redesign-core-experience`. Boundary S3 `20da06ccb2515196845b5476d85ffc8552197a0d`. HEAD, la referencia de seguimiento y el hash consultado directamente en origin coincidían antes de editar. OpenSpec tenía 7/19 tareas y el árbol e índice estaban limpios. La tarea 3.4 quedó completada con la aprobación externa y la aceptación manual comunicadas por el usuario.

## Implementación

- Ficha local, TMDB, Kitsu y MangaUpdates comparten la composición de portada, título, formato, año, géneros disponibles y backdrop. El encabezado se monta dentro de las ramas que ya aplican las restricciones de visibilidad. MangaUpdates mantiene su política sin portadas. Los datos de TMDB para el backdrop se usan en presentación y pasan por la política de imágenes existente.
- La ficha local separa Resumen, Mi registro e Información. Resumen contiene el progreso aplicable antes de la sinopsis. Mi registro conserva los editores, pin y acciones personales. Información conserva las fuentes, atribución y acciones editoriales. Las fichas remotas ofrecen las secciones editoriales y conservan las acciones de resolver, guardar o abrir el registro local.
- La edición de notas y progreso mantiene el borrador al alternar secciones. Cancelar lo descarta. El cursor requiere Guardar para cambiar su numeración y conserva validación, revisión ante conflictos y confirmación para restablecer una posición guardada. El seguimiento granular mantiene sus acciones y su lectura independiente. Una lista manual vacía evita presentar un conteo 0 de 0.
- Alta manual usa campos y botones compartidos. Su confirmación por cambio de clasificación incompatible se aplica a progreso persistido y se conserva. Stack, Alta manual y los accesos secundarios de Ajustes y Etiquetas comparten la flecha, con el comportamiento de retorno que corresponde a cada ruta. Las fichas y Alta manual reservan espacio inferior según el inset.
- Las decisiones para el rediseño interno de Ajustes se detallan en el diseño de OpenSpec para un change posterior.

## Resultados y evidencia

### Revisión R01–R04

- Resumen usa un único mensaje discreto cuando no hay sinopsis ni contenido pertinente. En local, los controles y avisos aplicables de cursor o seguimiento cuentan como contenido. En TMDB se conservan la puntuación pública y la dirección cuando existen.
- Estado y Puntuación abren Mi registro y llevan al encabezado accesible del editor correspondiente. Los paneles ocultos conservan sus borradores y quedan fuera del layout y del árbol de accesibilidad. El editor de progreso solo captura Escape y Atrás mientras su sección está activa y la ficha tiene foco.
- El encabezado mantiene la composición lateral de V2 cuando hay espacio. Se apila cuando el nombre, formato y géneros necesitan más ancho. La decisión usa la escala de fuente en Android y espacio relativo al texto en Web.
- El modo de galería monta las mismas vistas remotas con fixtures de TMDB y MangaUpdates, junto con el servicio sintético de Kitsu. El fixture remoto muestra la resolución de un guardado sintético. Las acciones de persistencia quedan desactivadas en los fixtures de TMDB y MangaUpdates. Las rutas reales conservan sus gates y el perfil de Chrome bloquea destinos externos.
- V2 conserva la prioridad de identidad, estado y acciones rápidas, y las tres secciones locales. Los casos de vacío, el acceso directo con foco y el encabezado apilado precisan la maqueta para datos ausentes y texto ampliado. Los encabezados secundarios se contrastaron con Recomendaciones.
- Expo Router real comprobó el foco de Estado y Puntuación, la persistencia del borrador al pulsar Escape desde otra sección, y los estados de cursor y marcas con una base desechable. El contrato Android simulado verificó el retiro del listener de Atrás al ocultar el editor y su reinstalación al volver a mostrarlo.

El usuario comunicó la aprobación externa y la aceptación manual de S3. OpenSpec queda en 11/19. La comunicación confirma el resultado global sin detallar dispositivos ni resultados por escenario. La lista de comprobaciones se conserva como guía de reproducción.

- **Chrome con Expo Router real.** Pasaron el retorno desde Recomendaciones, Ajustes y ficha, alta manual con título sintético, las tres secciones, conservación y cancelación de borradores, guardado de notas, episodio cero y capítulo decimal `042,500` → `42.5`. Se capturaron escritorio, 320 y 390 px, y la ficha estrecha con ampliación de texto simulada. Se comprobó el estado restringido de MangaUpdates en Web y la ficha TMDB sin credencial.
- **Chrome TEST con fixtures.** La galería montó Kitsu con un servicio sintético y las vistas activas de TMDB y MangaUpdates con datos estáticos sin arte. Se comprobó Información y atribución en Kitsu, el resumen vacío en TMDB y MangaUpdates y las acciones visibles de un guardado en MangaUpdates. La aceptación comunicada no detalla recorridos con proveedores reales.
- **Regresiones y SQLite aislado.** Pasaron el contrato S2 y su navegación real, el contrato simulado y la galería Chrome S1, el contraste de S1, progreso manual con validación, reintento y concurrencia, tracking granular, identidad universal, sensibilidad, credenciales TMDB y backups aplicables v8/v11.
- **Alcance de las simulaciones.** Las regresiones de UI de sensibilidad recorrieron las nueve clasificaciones con componentes de pantalla en un harness de hooks. La regresión de runtime Android fue simulada. Dos harnesses históricos siguen fallando en el límite S2: metadata 4 intenta importar el repositorio SQLite que su guard impide abrir, y dominio expandido 5 falla al inicializar `EventEmitter` de Expo en Node.
- **Validación estática.** TypeScript, exportación Web offline, OpenSpec estricto, whitespace e integridad inversa del parche.

Las capturas se guardaron en `.expo/redesign-s3-evidence/`.

| Capturas | Evidencia |
|---|---|
| `encabezado-recomendaciones-390.png`, `encabezado-ajustes-390.png`, `alta-manual-390.png` | Flechas y títulos secundarios en rutas reales. |
| `local-resumen-serie-390.png`, `local-mi-registro-escritorio.png`, `local-informacion-320.png` | Tres secciones en móvil y escritorio. |
| `local-informacion-texto-200-320.png` | Texto ampliado en pantalla estrecha. |
| `editor-episodio-cero-390.png`, `progreso-confirmado-cero-390.png`, `editor-manga-decimal-390.png` | Edición y persistencia de episodio cero, y edición decimal de manga. |
| `local-{pelicula,anime,manhwa,manhua,comic,one-shot,literatura}-390.png` | Formatos de producción creados desde Alta manual en un perfil desechable. Serie y manga se muestran en las capturas anteriores. |
| `local-manga-solo-marcas-390.png`, `local-manga-cursor-y-marcas-390.png`, `local-manga-cursor-restablecido-y-marcas-390.png`, `local-cursor-incompatible-390.png` | Marcas solas, ambos progresos y estados de restablecimiento e incompatibilidad. |
| `remota-kitsu-resumen-390.png`, `remota-kitsu-informacion-390.png` | Ficha Kitsu con datos sintéticos y procedencia. |
| `remota-tmdb-disponible-390.png`, `remota-mangaupdates-guardada-390.png` | Fichas activas sin arte, incluida una resolución guardada simulada. |
| `remota-tmdb-generos-texto-200-320.png` | Encabezado apilado al 200 % con título y géneros, sin desbordamiento horizontal. |
| `remota-mangaupdates-restringida-390.png`, `remota-tmdb-sin-credencial-390.png` | Estados de las rutas remotas en un perfil Web aislado. |

## Inventario

- **Fichas y navegación:** rutas locales, TMDB y MangaUpdates bajo `app/`, componente Kitsu, layout de pestañas y `ProductionRootLayout`.
- **Componentes:** `TitleDetailHeader`, `DetailSections`, `SecondaryBackButton`, `OrganizationUI`, `ManualEntryForm`, `PersonalProgressSection` y `GranularPreview`.
- **TEST y planificación:** revisión de medios, harness Chrome de S3, actualizaciones de regresiones de sensibilidad, progreso y navegación S2, y artefactos `design.md` y `tasks.md`.

El inventario exacto por archivo está en `.expo/redesign-s3.patch`. El parche usa el formato binario de Git. Las capturas se entregan por separado en el directorio de evidencia.

## Cómo iniciar TEST

Desde PowerShell en la raíz del repo:

```powershell
$env:EXPO_PUBLIC_MEDIA_REVIEW = '1'
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_OFFLINE = '1'
node node_modules/expo/bin/cli start --web --lan --port 8225
```

En Web, abrir [revisión de medios](http://localhost:8225/dev/media-review). Usar **Abrir ficha Kitsu TEST**, **Agregar manual TEST** o sembrar el corpus y abrir **Biblioteca de prueba**. En Android, iniciar Metro con `start --dev-client --lan --port 8225` con las mismas variables, abrir el cliente de desarrollo desde el QR y seleccionar las mismas acciones. Esta galería usa SQLite TEST y servicios de proveedor sintéticos.

Sin un Metro previo en ese puerto, `node docs/testing/redesign-core-experience/s3-web.cjs` arranca la galería en un perfil desechable de Chrome. Con `$env:S3_ROUTER_TEST = '1'` arranca las rutas reales de Expo Router y crea títulos TEST en la base del perfil desechable. Ambos modos bloquean red externa. Limpiar esa variable para volver al modo galería.

## Guía de reproducción manual

- En Web comparar encabezados de Recomendaciones, Ajustes, Alta manual y ficha en móvil y escritorio. Abrir desde un enlace con parámetros y verificar Atrás del navegador, Volver y el retorno a Recomendaciones cuando corresponda.
- En Android repetir con navegación de tres botones y gestos. Abrir el teclado en Alta manual y notas, desplazarse hasta Guardar y Cancelar y comprobar que siguen alcanzables. Repetir con fuente del sistema ampliada y TalkBack.
- En una serie TEST, introducir episodio cero, alternar secciones, cancelar un cambio de esquema y guardar otro con datos nuevos. Comparar con capítulo decimal, especial y una clasificación incompatible. Confirmar que restablecer aún pide confirmación.
- Comparar película, anime, manga, manhwa, manhua, cómic, one-shot y literatura. En Biblioteca y Colecciones revisar cursor solo, marcas solas, ambos, ninguno, cursor incompatible y restablecido. Verificar que los controles correspondan al formato y que un fallo de lectura ofrezca reintento.
- Revisar las fichas remotas con proveedor habilitado en el entorno de prueba, arte ausente, contenido restringido, atribución y resolución de guardados. Comprobar que el retorno conserva el contexto de Recomendaciones y los parámetros.
