# S1 · Validación del adaptador editorial Kitsu

## Boundary y alcance

Rama `feat/anime-editorial-episode-guides`. Boundary **`8dab29b854914f6943db106d0cdc381f4f4f2c1f`**. Antes de editar, HEAD, la referencia upstream y la consulta remota de solo lectura coincidían. El árbol y el índice estaban limpios y OpenSpec informaba 0/28 tareas completas.

## Archivos

| Archivo | Función |
|---|---|
| `src/providers/kitsu/editorialEpisodes.ts` | Ámbito, página, identidad y normalización de episodios. |
| `src/providers/kitsu/editorialOperation.ts` | Presupuesto, evidencia, continuación y admisión por ámbito. |
| `src/providers/kitsu/client.ts` | Transporte compartido con gates y conteo por intento real. |
| `src/providers/kitsu/product.ts` | Entrada episódica de desarrollo sobre el mismo cliente de búsqueda y detalle. |
| `docs/testing/anime-editorial-episode-guides/s1-editorial.cjs` | Fixtures deterministas y pruebas de contrato. |
| `docs/testing/anime-editorial-episode-guides/s1-validation.md` | Evidencia y comandos de revisión. |
| `openspec/changes/add-anime-editorial-episode-guides/tasks.md` | Estado de 1.1–1.3. |
| `.expo/anime-editorial-s1.patch` | Exportación local desde el boundary, fuera del contenido del propio parche. |

## Contratos

El episodio usa ID decimal canónico en cadena y referencia calificada por Kitsu, anime padre, espacio de nombres y episodio. La obra define el ámbito. La temporada y las numeraciones son descriptores. La colección acota la pertenencia y un enlace de datos `media.data` explícito debe coincidir con el anime solicitado. Los campos opcionales inválidos o ausentes quedan desconocidos. La fecha civil preserva la procedencia de `airdate` o `airDate`. Dos variantes válidas que discrepan dejan fecha desconocida. Las etiquetas temporales expresan fecha pasada según fuente, hoy sin hora, prevista y desconocida. El thumbnail solo se normaliza como URL bajo la política de hosts.

La operación distingue total declarado opcional, conteo de relación, registros observados, recorrido terminal o parcial, fuente, hora de consulta y GET intentados. El valor declarado indefinido significa que esa acción omitió la consulta auxiliar y permite conservar el dato anterior. La continuación de S2 recibe alcance, offset siguiente, IDs observados y firmas de los bordes. Una divergencia observada al revalidar se expresa mediante `KitsuEpisodeContinuationError`. Los bordes esperados se comprueban sin volver a incorporarlos. El proveedor usa offsets y la revalidación de bordes no detecta todos los cambios intermedios del catálogo.

El presupuesto inicial de cinco GET se consume en transporte e incluye auxiliar, páginas, bordes y reintentos. Los enlaces de continuación se verifican y el cliente reconstruye la solicitud. Los 429 solo reintentan con espera válida, acotada y presupuesto restante. Sin un `Retry-After` válido se conserva el bloqueo del cliente. TEST usa un transporte de fixtures separado. Desarrollo Web/Android usa el host configurado y producción rechaza la operación directamente en el servicio y el cliente.

## Comandos

Desde la raíz del repositorio, ejecutar cada comando por separado.

```powershell
node docs/testing/anime-editorial-episode-guides/s1-editorial.cjs
node docs/testing/anime-catalog-manual-entries/b3-contracts.cjs
node docs/testing/anime-catalog-manual-entries/b3-verification.cjs
node docs/testing/enriched-media-metadata/section-1-providers.cjs
node docs/testing/enriched-media-metadata/section-5-bindings.cjs
npx tsc --noEmit
openspec validate add-anime-editorial-episode-guides --strict
openspec validate --specs --strict
openspec instructions apply --change add-anime-editorial-episode-guides --json
git diff --check
git apply --reverse --check .expo/anime-editorial-s1.patch
```

## Matriz y resultados

| Prueba | Evidencia | Resultado |
|---|---|---|
| Identidad grande, especial, obras con igual numeración, catálogo terminado, en emisión y anunciado | Fixtures de colección y título | OK |
| Metadata incompleta, civil pasada/hoy/futura, ausente, inválida o contradictoria, URL de arte admitida o rechazada | Fixtures de normalización | OK |
| Vacío, parcial, terminal, duplicados, conteo inconsistente, ciclo, salto, ruta, parámetros y origen inválidos | Fixtures de protocolo | OK |
| Cinco GET reales, presupuesto configurable, auxiliar, bordes, reintento, espaciado y continuación sin duplicar | Transporte instrumentado | OK |
| Timeout, cancelación, observador que se retira, 429 con y sin espera | Reloj y transporte inyectados | OK |
| TEST aislado, gates directo y de producto, endpoints permitidos | Espías de transporte con cero tráfico externo, cero GET individuales de episodio y cero descargas de arte | OK |
| Búsqueda, detalle, metadatos y refresh vigentes | Fixtures nuevos y regresiones B3, proveedores y bindings de refresh | OK |
| TypeScript, OpenSpec y whitespace | CLI | OK |
| Parche completo y comprobación reversa | Git, diff binario del árbol y diffs individuales contra NUL, sin usar el índice | OK |

El harness histórico `development-activation-verification.cjs` se interrumpe al cargar `recommendationInboxRepo.ts` bajo su guardia `No personal DB allowed`. El fallo se reprodujo de forma idéntica en una copia temporal creada con `git archive` del boundary, incluyendo `app`, `src` y el directorio del harness, y usando `NODE_PATH` hacia las dependencias locales. Las pruebas sustitutas de producto usan transporte simulado. La regresión B3 de SQLite usa una base descartable y corresponde al comportamiento histórico.

S1 solo aporta evidencia determinista. Las pruebas físicas, consultas vivas de aceptación, persistencia episódica, UI y N1–N4 corresponden a S2–S4.

## Revisión externa

El usuario confirmó que la revisión externa del parche S1 de siete archivos fue favorable. Se cierra 1.4 con esa aprobación y la evidencia determinista registrada arriba.

## Consideraciones para la integración S2

- Distinguir `KitsuEpisodeContinuationError` por su tipo antes de clasificar el código `invalid-response`. El adaptador lo devuelve cuando un borde revalidado es inválido o discrepa, cambia el conteo durante la continuación o se repite un ID al continuar. S2 debe descartar el bloque candidato, invalidar esa continuación y ofrecer un reinicio explícito conservando el último inventario local consistente. Una página nueva malformada puede producir un `invalid-response` genérico. Ese caso y los fallos de transporte deben conservar el último estado consistente y tratarse según su propio diagnóstico, sin atribuir automáticamente el fallo a un cambio del catálogo.
- Si `evidence.declaredTotal` es `undefined`, conservar el total declarado del snapshot anterior del mismo ámbito. Significa que la acción omitió la consulta auxiliar. Un número, incluido cero, es un valor declarado. `null` indica que la consulta se hizo y el total quedó desconocido. El conteo de relación y las filas observadas mantienen su propio significado.

## Estado

- 1.1 completada.
- 1.2 completada.
- 1.3 completada.
- 1.4 completada con revisión externa favorable. Progreso **4/28**.
