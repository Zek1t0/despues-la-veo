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

- [ ] 3.1 Conectar ficha y Episodios con Tu lista y Guía Kitsu, conservando Lista, Cuadrícula, filtros y navegación TMDB. Verificar recuentos separados y ausencia de selector sintético.
- [ ] 3.2 Incorporar acciones de descarga, continuación y actualización y sus estados accesibles. Probar progreso de descarga separado del consumo, error recuperable, cobertura parcial y desconocida, y fecha de consulta offline.
- [ ] 3.3 Mostrar fechas y procedencia. Verificar doce declarados con ocho fechas pasadas y cuatro futuras, próxima fecha prevista, casos sin fecha, día civil de hoy y ausencia de porcentajes no acreditados o afirmaciones de streaming.
- [ ] 3.4 Reutilizar tarjetas, menús, selección y barra contextual. Probar marcado y desmarcado de episodios con y sin número, exclusión de los sin número en intervalos Kitsu, fechas de consumo, confirmación de futuros, selección invalidada por revisión y preservación del cursor.
- [ ] 3.5 Integrar revelación de sinopsis y arte sujeto al permiso, con placeholders y filtros sensibles. Confirmar cero solicitudes de thumbnail antes de revelar o con gate bloqueado.
- [ ] 3.6 Integrar búsqueda, anterior, siguiente y edición del número con controles actuales. Probar total filtrado, consulta sin coincidencias en guía parcial, saltos inválidos y ausencia de solicitudes remotas al navegar.
- [ ] 3.7 Restaurar navegación al volver y reiniciar en Lista y Cuadrícula. Probar ancla que cambia de página, fallback ajustado y cursor personal intacto.
- [ ] 3.8 Integrar Marcar hasta aquí en la barra contextual para una selección elegible. Probar vista previa con alcance, total real, filas ocultas, cobertura parcial, futuros y confirmación de lotes.
- [ ] 3.9 Cerrar checkpoint S3 con revisión funcional sobre datos descartables en Web y Android de desarrollo. Verificar el flujo integrado y registrar por separado simulación, fixture y dispositivo real.

## 4. S4 — Regresión y aceptación

- [ ] 4.1 Ejecutar `npx tsc --noEmit`, validación estricta OpenSpec y suites de granular, metadata, sensibilidad, identidad y backup. Registrar round-trip v12, importación histórica incluida v11, conflictos de identidad, reimportación, invalidación afectada, conservación de snapshots y regresión TMDB. Reproducir el rechazo v12 en el lector del boundary anterior y documentar la frontera de restauración.
- [ ] 4.2 Revalidar el corpus de Kitsu mediante GET públicos acotados. Registrar fecha, host, rutas reproducibles, conteos, discrepancias y casos que queden sin evidencia. Distinguir HTTP de plataforma y fixtures.
- [ ] 4.3 Verificar Web en navegador real y Android en dispositivo físico con bibliotecas descartables. Probar descarga, continuación, reintento, sesión offline, lista extensa, vista estrecha, texto ampliado, teclado y TalkBack según plataforma.
- [ ] 4.4 Verificar builds de producción Web y Android con gate cerrado y TEST determinista sin solicitudes episódicas o de arte externas. Documentar evidencia y permisos de uso, retención y arte por separado de la aceptación técnica.
- [ ] 4.5 Ejecutar la matriz N1–N4 en inventarios Kitsu, TMDB y manuales de hasta 5.000 unidades. Verificar fracciones, repetidos, numeración relativa y ausente, búsqueda, filtros, ventanas, saltos, reinicio offline, cero tráfico editorial al navegar, marcado explícito y masivo, cobertura parcial, concurrencia, fechas intactas y exclusión del intervalo por ámbito, orden o ausencia de número.
- [ ] 4.6 Cerrar checkpoint S4 con resultados reproducibles por modalidad, pendientes registrados, revisión externa y aceptación del usuario. Mantener abiertas las comprobaciones pendientes hasta contar con evidencia nueva.
