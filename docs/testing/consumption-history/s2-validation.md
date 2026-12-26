# Validación S2 de historial y estadísticas

Base publicada `66886e1d3821d86759253d2f66b3f877cbf47686` en `feat/add-consumption-history-and-statistics`. El hash de origin coincidió con el local y el árbol estaba limpio antes de empezar S2.

| Comprobación | Resultado |
|---|---|
| `node docs/testing/consumption-history/s2.cjs` | Pasó. La preferencia sensible se aplica antes de limitar la página, contar estadísticas y buscar obras. Un cursor anterior al cambio de filtro se rechaza. |
| `node docs/testing/consumption-history/s2-web.cjs` | Pasó en Chrome 159 con un perfil TEST aislado, Metro local y tráfico externo bloqueado. Se verificaron la fecha inválida y su corrección, Hoy, retiro, omisión, cancelación y aviso al dejar el estado Terminado. También se comprobaron dos páginas, Sin fecha, tres períodos, filtros compartidos, vuelta a la consulta y acceso directo. El recorrido de ficha desde Historial no emitió solicitudes a proveedores. |
| `npx tsc --noEmit` y `openspec validate add-consumption-history-and-statistics --strict` | Pasaron. |
| `git diff --cached --check` y `git apply --reverse --check` | Pasaron con el patch incremental y un índice temporal. |

## Capturas Chrome TEST

| Pantalla | Oscuro, 960 × 1000 | Claro, 960 × 1000 | Móvil, 390 × 844 |
|---|---|---|---|
| Historial | [Oscuro](../../../.expo/consumption-history-s2-evidence/historial-oscuro.png) | [Claro](../../../.expo/consumption-history-s2-evidence/historial-claro.png) | [Móvil](../../../.expo/consumption-history-s2-evidence/historial-movil.png) |
| Estadísticas | [Oscuro](../../../.expo/consumption-history-s2-evidence/estadisticas-oscuro.png) | [Claro](../../../.expo/consumption-history-s2-evidence/estadisticas-claro.png) | [Móvil](../../../.expo/consumption-history-s2-evidence/estadisticas-movil.png) |
| Editor de fecha | [Oscuro](../../../.expo/consumption-history-s2-evidence/editor-oscuro.png) | [Claro](../../../.expo/consumption-history-s2-evidence/editor-claro.png) | [Móvil](../../../.expo/consumption-history-s2-evidence/editor-movil.png) |

Las capturas se generan en `.expo/consumption-history-s2-evidence`. La vista móvil corresponde a un viewport de Chrome. La aceptación Android y el rendimiento quedan en S3.

## Correctivo S2-R01

- Biblioteca usa el panel compartido y las operaciones transaccionales de finalización. Cambiar a Planeado sin fecha conserva el acceso rápido. La escritura de estado actualiza solo el estado y su reloj general.
- Al volver de una ficha tras una edición, Historial reconstruye las páginas visitadas desde el inicio con cursores nuevos. Recupera el registro abierto o el vecino previo más cercano que siga en la consulta.
- Pasó la prueba focalizada `node docs/testing/consumption-history/s2.cjs`. Verificó que se preservan los datos personales y editoriales existentes, que se rechaza un cursor obsoleto y que las páginas reconstruidas reflejan el cambio de fecha.
- Pasó el recorrido `CONSUMPTION_R01=1` de Chrome TEST. Comprobó cancelación, retiro confirmado, omisión, operación rápida sin fecha y guardado con Hoy. Tras editar desde el episodio 33 de la segunda página, comprobó que el episodio volvió a quedar visible y que Estadísticas reflejó dos finalizaciones.
- Pasaron TypeScript, OpenSpec estricto, whitespace y la comprobación en reversa del patch incremental. Un intento de ejecutar la aserción histórica de metadata se detuvo al cargar `granularPresentationRepo` porque ese harness prohíbe la importación de la DB personal. La cobertura del correctivo corresponde a los recorridos focalizados indicados arriba.

Capturas del correctivo: [aviso de retiro](../../../.expo/consumption-history-s2-evidence/r01-biblioteca-retiro.png), [fecha opcional](../../../.expo/consumption-history-s2-evidence/r01-biblioteca-completar.png) y [ancla restaurada](../../../.expo/consumption-history-s2-evidence/r01-historial-ancla.png).

## Aprobación externa

S2 y S2-R01 cuentan con aprobación externa definitiva para consolidar y publicar el checkpoint de la feature.
