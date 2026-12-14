## 1. S1 — Adaptador editorial Kitsu

- [x] 1.1 Definir el contrato de ámbito, página, episodio y evidencia. Verificar IDs canónicos y pertenencia, incluidos IDs grandes, especial independiente y dos obras con la misma numeración.
- [x] 1.2 Normalizar números absolutos y relativos, títulos, sinopsis, thumbnail, duración y fechas. Verificar `airdate`, fecha inválida, día civil, fecha futura, campos ausentes y payload estructural inválido.
- [x] 1.3 Integrar transporte y gates inyectables. Probar máximo de 20 por página, presupuesto total, espaciado, host, ruta, offset, ciclos, IDs repetidos, cancelación, timeout y 429 con y sin `Retry-After`.
- [x] 1.4 Cerrar checkpoint S1 con fixtures de anime terminado, en emisión, anunciado y especial. Registrar resultados del adaptador, cero red externa en TEST, ninguna consulta por episodio y gate de producción cerrado.

## 2. S2 — Inventario y persistencia

Como parte de 2.1 y 2.5, verificar conversión inequívoca, conservación histórica de cualquier otra combinación restaurable por v11 y estabilidad de ambas ramas v12 al reimportar. Incluir datos locales preexistentes y conflictos entre una referencia histórica y la guía, sin adopción ni pérdida. Conservar las pruebas de los bloqueos anteriores.

- [x] 2.1 Ejecutar una prueba nueva de viabilidad SQLite v10 y Backup v12 en almacenamiento descartable, antes de iniciar 2.2–2.8. Usar el verificador v10, demostrar aislamiento Kitsu/TMDB/manual con IDs coincidentes, conservar snapshots históricos y probar la representación y orden de 2, 2.5, 3, repetidos y sin número. Probar materialización, consultas acotadas, round-trip v12 con decisiones y fechas, importación v11 histórica, merge, invalidación afectada y lectura offline sin frescura fabricada. Conservar `s2-viability.cjs` como evidencia del bloqueo original. Detener el trabajo afectado si falla y solicitar aprobación antes de modificar el esquema.
- [x] 2.2 Implementar descriptor editorial, proyección y escrituras por ámbito con UUID, revisión y snapshot. Probar materialización repetida, conservación de ausencias, cambio de referencia en vuelo, revisión concurrente y rollback transaccional. Verificar que el cursor personal y las coordenadas manuales e históricas mantienen su validación y significado.
- [x] 2.3 Incorporar caché y continuación. Probar huellas de bordes, conteo cambiado, registros duplicados, límite alcanzado, reanudación, deduplicación y cancelación. Verificar que un bloque válido parcial persiste y un fallo intermedio conserva el último bloque confirmado.
- [x] 2.4 Implementar vigencia y evidencia separada. Verificar cero observado, sin consulta, parcial, terminal, discrepancia de conteos, vencimiento, reloj anterior y comparación entre registros observados y durables.
- [x] 2.5 Integrar escritor y lector v12 por versión, merge e invalidación y conservar lectores v1–v11. Probar envoltorio inválido, unidades con ramas contradictorias, referencias calificadas, propietarios, importación repetida, UUID, marcas y fechas. Verificar restauración offline y evidencia preservada o invalidada según el ámbito y sin nueva acreditación.
- [x] 2.6 Implementar búsqueda local y consultas acotadas de conteo y ventana, con la misma revisión y orden. Probar 5.000 unidades, fracciones, numeración alternativa, números repetidos, unidades sin número, capítulos, títulos, filtros, saltos y ámbitos independientes.
- [x] 2.7 Persistir y resolver la navegación local por UUID y página. Probar ancla en episodio sin número, cambio de orden, ancla ausente, página fuera de rango y aislamiento por título y ámbito. Verificar v10 y la exclusión de navegación en v12.
- [x] 2.8 Preparar el resolvedor reutilizable de intervalos canónicos y la confirmación por IDs. Probar orden fraccionario y desempates, exclusión de unidades Kitsu sin número, alcance compartido, más de 500 candidatos, retiradas, futuros, fechas existentes, concurrencia y rollback.
- [x] 2.9 Cerrar checkpoint S2 con regresiones en BD descartable. Comparar identidad, estado, unidades manuales, grupos, marcas, fechas y cursor antes y después de descargar o actualizar. Verificar que la restauración de guía respeta el merge explícito y que los ámbitos ajenos conservan sus snapshots.

## 3. S3 — Integración funcional

- [x] 3.1 Conectar ficha y Episodios con Tu lista y Guía Kitsu, conservando Lista, Cuadrícula, filtros y navegación TMDB. Verificar recuentos separados y ausencia de selector sintético.
- [x] 3.2 Incorporar acciones de descarga, continuación y actualización y sus indicadores accesibles de descarga inicial y actualización. Probar progreso de descarga separado del consumo, error recuperable, cobertura parcial y desconocida, y fecha de consulta offline.
- [x] 3.3 Mostrar fechas y procedencia. Verificar doce declarados con ocho fechas pasadas y cuatro futuras, próxima fecha prevista, casos sin fecha, día civil de hoy y ausencia de porcentajes no acreditados o afirmaciones de streaming.
- [x] 3.4 Reutilizar tarjetas, menús, selección y barra contextual. Probar marcado y desmarcado de episodios con y sin número, exclusión de los sin número en intervalos Kitsu, fechas de consumo, confirmación de futuros, selección invalidada por revisión y preservación del cursor. R08: separar número, título, duración, marca y fecha; verificar mosaico adaptable de altura uniforme y acceso al título completo fuera de la tarjeta.
- [x] 3.5 Integrar revelación de sinopsis y arte sujeto al permiso, con placeholders y filtros sensibles. Confirmar cero solicitudes de thumbnail antes de revelar o con gate bloqueado.
- [x] 3.6 Integrar búsqueda, anterior, siguiente y edición del número con controles actuales. Probar total filtrado, consulta sin coincidencias en guía parcial, R05, edición reversible y agrupada, página única, actividad durante búsqueda, salto y restauración, saltos inválidos y ausencia de solicitudes remotas al navegar.
- [x] 3.7 Restaurar navegación al volver y reiniciar en Lista y Cuadrícula. Probar ancla que cambia de página, fallback ajustado y cursor personal intacto.
- [x] 3.8 Integrar Marcar hasta aquí en la barra contextual para un extremo elegible y Marcar rango para dos extremos compatibles como operación histórica de S3, conservada en A hasta su reemplazo por Seleccionar rango en B. Probar orden inclusivo, confirmación compacta con más de mil futuros, autorización única, ejecución automática y resultado parcial. R06–R07: aplicar también al marcado y desmarcado masivos y a Desmarcar todos por fuente, temporada o grupo.
- [x] 3.9 Cerrar checkpoint S3 con revisión funcional sobre datos descartables en Web y Android de desarrollo. Verificar el flujo integrado y registrar por separado simulación, fixture y dispositivo real.

## 4. S4 — Regresión y aceptación

Las pruebas anteriores siguen trazables en S1–S4. 4.3 y 4.4 reutilizan la evidencia acreditada en A–C. El cierre de C.4 omite la repetición física de su matriz y deja visibles las limitaciones de 4.3. Para 4.4 se reutiliza la verificación Web de producción y se comparte con C.5 la comprobación pendiente del APK sobre almacenamiento descartable. 4.6 requiere los checkpoints y la aceptación integrada.

- [x] 4.1 Ejecutar `npx tsc --noEmit`, validación estricta OpenSpec y suites de granular, metadata, sensibilidad, identidad y backup. Registrar round-trip v12, importación histórica incluida v11, conflictos de identidad, reimportación, invalidación afectada, conservación de snapshots y regresión TMDB. Reproducir el rechazo v12 en el lector del boundary anterior y documentar la frontera de restauración.
- [x] 4.2 Revalidar el corpus de Kitsu mediante GET públicos acotados. Registrar fecha, host, rutas reproducibles, conteos, discrepancias y casos que queden sin evidencia. Distinguir HTTP de plataforma y fixtures.
- [ ] 4.3 Verificar Web en navegador real y Android en dispositivo físico con bibliotecas descartables. Probar descarga, continuación, reintento, sesión offline, lista extensa, vista estrecha, texto ampliado, teclado y TalkBack según plataforma.
- [ ] 4.4 Verificar builds de producción Web y Android con gate cerrado y TEST determinista sin solicitudes episódicas o de arte externas. Documentar evidencia y permisos de uso, retención y arte por separado de la aceptación técnica.
- [x] 4.5 Ejecutar la matriz N1–N4 en inventarios Kitsu, TMDB y manuales de hasta 5.000 unidades. Verificar fracciones, repetidos, numeración relativa y ausente, búsqueda, filtros, ventanas, saltos, reinicio offline, cero tráfico editorial al navegar, marcado explícito y masivo, cobertura parcial, concurrencia, fechas intactas y exclusión del intervalo por ámbito, orden o ausencia de número.
- [ ] 4.6 Cerrar aceptación final de S4 tras los checkpoints A, B y C con resultados reproducibles por modalidad, pendientes registrados, revisión externa y aceptación del usuario. Mantener abiertas las comprobaciones pendientes hasta contar con evidencia nueva.


## A · Adaptación visual V4

- [x] A.1 Crear las variantes completa y compacta del resumen y conectar datos y acciones reales. Verificar alcance por fuente, próxima emisión, detalles, cursor, enlace de ficha y ausencia de porcentajes no acreditados.
- [x] A.2 Adaptar encabezado, herramientas, Lista, Mosaico, paginador, barra contextual, confirmaciones y resultados. Comparar las cuatro capturas y verificar temas, densidad, controles reales preservados y revelación explícita.
- [x] A.3 Revisar visualmente V4 en Web y Android con viewport estrecho, tablet, escritorio y texto ampliado. Verificar títulos largos y metadata ausente y obtener aprobación visual del usuario.
- [x] A.4 Registrar diff, evidencia nueva por plataforma y checkpoint A tras aprobar la revisión.

## B · Interacción, desplazamiento y áreas seguras

- [x] B.1 Probar la página exterior continua, el contenedor interno virtualizado y su arbitraje de gestos. Verificar la ficha de fuente única, el fallback y la posición manual compacta de B-R05–B-R07. Verificar altura adaptativa, búsqueda y paginación accesibles y ancla, offset y foco estables entre Lista/Mosaico, mutaciones, descargas y restauración.
- [x] B.2 Implementar Seleccionar rango provisional entre páginas. Verificar extremos invertidos y marcados, grupos, cancelación, revisión obsoleta, cero escrituras y marcado, desmarcado o fechas posteriores con confirmación única; conservar Marcar hasta aquí.
- [x] B.3 Ajustar insets y teclado en las rutas reales y en MediaReview. Validar Android físico con gestos, tres botones, TalkBack y Volver, y foco y teclado en Web.
- [x] B.4 Revisar regresiones de ámbitos, fechas, sensibilidad, marcas, cursor y Backup v12; repetir 3.200 marcas con 1.200 anunciadas y fallo de segundo lote.
- [x] B.5 Registrar resultados de interacción y checkpoint B tras revisión externa y aceptación de plataforma. Revisión, aceptación y hash publicado registrados en `b-validation.md`.

## C · Descarga continua y rendimiento

- [x] C.1 Registrar trazas de 12, 500 y 5.000 filas con metadata. Conservar las repeticiones de Chrome y Node SQLite. Para Android físico, registrar una muestra orientativa de B y C por escenario con el criterio aprobado, indicando diferencias de recorrido y tramos sin evidencia.
- [x] C.2 Implementar orquestación acotada por autorización sobre bloques de hasta cinco GET. Verificar presupuesto total, reloj, 429/Retry-After, revisión, continuidad, cancelación, reanudación, vigencia, fallos y gate cerrado.
- [x] C.3 Aplicar cambios locales respaldados por EXPLAIN y trazas. Medir antes/después; verificar resultados idénticos, revisiones, invalidación, fechas, escrituras parciales y ventanas de 40 filas.
- [x] C.4 Aceptar la matriz integrada con las regresiones automatizadas, Chrome TEST, HTTP real autorizado y comprobaciones físicas anteriores acreditadas. Registrar como limitación la matriz física adicional de descarga omitida por decisión del usuario.
- [ ] C.5 Revisar artefactos de producción, gates, TEST sin tráfico editorial e integridad v10/v12 e importación v1–v11. Evidencia Web, compilación, firma e integridad registradas. Pendiente ejecutar el APK con almacenamiento descartable y confirmar gate, importación v12, lectura local y MediaReview deshabilitado.
- [ ] C.6 Registrar checkpoint C, diff, mediciones reproducibles y aceptación externa antes de la revisión integrada de 4.6. Aprobación de C-R01–C-R05 registrada. Cerrar después de C.5 y de verificar el checkpoint publicado.
