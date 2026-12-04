## 1. S1 — Adaptador editorial Kitsu

- [ ] 1.1 Definir el contrato de ámbito, página, episodio y evidencia. Verificar IDs canónicos y pertenencia, incluidos IDs grandes, especial independiente y dos obras con la misma numeración.
- [ ] 1.2 Normalizar números absolutos y relativos, títulos, sinopsis, thumbnail, duración y fechas. Verificar `airdate`, fecha inválida, día civil, fecha futura, campos ausentes y payload estructural inválido.
- [ ] 1.3 Integrar transporte y gates inyectables. Probar máximo de 20 por página, presupuesto total, espaciado, host, ruta, offset, ciclos, IDs repetidos, cancelación, timeout y 429 con y sin `Retry-After`.
- [ ] 1.4 Cerrar checkpoint S1 con fixtures de anime terminado, en emisión, anunciado y especial. Registrar resultados del adaptador, cero red externa en TEST, ninguna consulta por episodio y gate de producción cerrado.

## 2. S2 — Inventario y persistencia

- [ ] 2.1 Ejecutar la prueba de viabilidad v10/v11 en almacenamiento descartable antes de integrar escrituras. Demostrar aislamiento con IDs Kitsu/TMDB numéricamente iguales, lectura de snapshots históricos, materialización durable y orden representable, round-trip y merge Kitsu, invalidación de evidencia importada y lectura offline sin frescura ni acreditación fabricadas. Detener el trabajo incompatible y presentar alternativas si falla.
- [ ] 2.2 Implementar proyección y escrituras de inventario por ámbito con resolución de UUID, revisión y snapshot. Probar materialización repetida, conservación de ausencias, cambio de referencia en vuelo, revisión concurrente y rollback transaccional.
- [ ] 2.3 Incorporar caché y continuación. Probar huellas de bordes, conteo cambiado, registros duplicados, límite alcanzado, reanudación, deduplicación y cancelación. Verificar que un bloque válido parcial persiste y un fallo intermedio conserva el último bloque confirmado.
- [ ] 2.4 Implementar vigencia y evidencia separada. Verificar cero observado, sin consulta, parcial, terminal, discrepancia de conteos, vencimiento, reloj anterior y comparación entre registros observados y durables.
- [ ] 2.5 Integrar exportación, restauración, merge e invalidación v11. Verificar referencias calificadas, casos conflictivos, importación repetida y lectura offline de unidades restauradas con decisiones, sin acreditar.
- [ ] 2.6 Implementar búsqueda local y consultas acotadas de conteo y ventana, con la misma revisión y orden. Probar 5.000 unidades, numeración alternativa, capítulos, títulos, filtros, saltos y ámbitos independientes.
- [ ] 2.7 Persistir y resolver la navegación local por UUID y página. Probar cambio de orden, ancla ausente, página fuera de rango y aislamiento por título y ámbito. Verificar el esquema v10 y el contenido exportable v11.
- [ ] 2.8 Preparar el resolvedor reutilizable de intervalos canónicos y la confirmación por IDs. Probar alcance compartido, más de 500 candidatos, retiradas, unidades futuras, fechas existentes, cambios concurrentes y rollback de un lote.
- [ ] 2.9 Cerrar checkpoint S2 con regresiones en BD descartable. Comparar identidad, estado, unidades manuales, grupos, marcas, fechas y cursor antes y después de descargar o actualizar. Verificar que la restauración de guía respeta el merge explícito y que los ámbitos ajenos conservan sus snapshots.

## 3. S3 — Integración funcional

- [ ] 3.1 Conectar ficha y Episodios con Tu lista y Guía Kitsu, conservando Lista, Cuadrícula, filtros y navegación TMDB. Verificar recuentos separados y ausencia de selector sintético.
- [ ] 3.2 Incorporar acciones de descarga, continuación y actualización y sus estados accesibles. Probar progreso de descarga separado del consumo, error recuperable, cobertura parcial y desconocida, y fecha de consulta offline.
- [ ] 3.3 Mostrar fechas y procedencia. Verificar doce declarados con ocho fechas pasadas y cuatro futuras, próxima fecha prevista, casos sin fecha, día civil de hoy y ausencia de porcentajes no acreditados o afirmaciones de streaming.
- [ ] 3.4 Reutilizar tarjetas, menús, selección y barra contextual. Probar marcas y desmarcas individuales y por lotes, fechas de consumo, confirmación de futuros, selección invalidada por revisión y preservación del cursor.
- [ ] 3.5 Integrar revelación de sinopsis y arte sujeto al permiso, con placeholders y filtros sensibles. Confirmar cero solicitudes de thumbnail antes de revelar o con gate bloqueado.
- [ ] 3.6 Integrar búsqueda, anterior, siguiente y edición del número con controles actuales. Probar total filtrado, consulta sin coincidencias en guía parcial, saltos inválidos y ausencia de solicitudes remotas al navegar.
- [ ] 3.7 Restaurar navegación al volver y reiniciar en Lista y Cuadrícula. Probar ancla que cambia de página, fallback ajustado y cursor personal intacto.
- [ ] 3.8 Integrar Marcar hasta aquí en la barra contextual para una selección elegible. Probar vista previa con alcance, total real, filas ocultas, cobertura parcial, futuros y confirmación de lotes.
- [ ] 3.9 Cerrar checkpoint S3 con revisión funcional sobre datos descartables en Web y Android de desarrollo. Verificar el flujo integrado y registrar por separado simulación, fixture y dispositivo real.

## 4. S4 — Regresión y aceptación

- [ ] 4.1 Ejecutar `npx tsc --noEmit`, validación estricta OpenSpec y suites de granular, metadata, sensibilidad, identidad y backup. Registrar round-trip v11, importación histórica, conservación de snapshots y regresión TMDB.
- [ ] 4.2 Revalidar el corpus de Kitsu mediante GET públicos acotados. Registrar fecha, host, rutas reproducibles, conteos, discrepancias y casos que queden sin evidencia. Distinguir HTTP de plataforma y fixtures.
- [ ] 4.3 Verificar Web en navegador real y Android en dispositivo físico con bibliotecas descartables. Probar descarga, continuación, reintento, sesión offline, lista extensa, vista estrecha, texto ampliado, teclado y TalkBack según plataforma.
- [ ] 4.4 Verificar builds de producción Web y Android con gate cerrado y TEST determinista sin solicitudes episódicas o de arte externas. Documentar evidencia y permisos de uso, retención y arte por separado de la aceptación técnica.
- [ ] 4.5 Ejecutar la matriz N1–N4 en inventarios Kitsu, TMDB y manuales de hasta 5.000 unidades. Verificar búsquedas y filtros, saltos y restauración tras reinicio offline, lecturas de ventana, cero tráfico editorial al navegar, marcado masivo por lotes, cobertura parcial, concurrencia, fechas intactas y exclusión de unidades posteriores y ajenas.
- [ ] 4.6 Cerrar checkpoint S4 con resultados reproducibles por modalidad, pendientes registrados, revisión externa y aceptación del usuario. Mantener abiertas las comprobaciones pendientes hasta contar con evidencia nueva.
