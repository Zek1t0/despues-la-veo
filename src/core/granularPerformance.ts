export type GranularTrace = { operation: string; phase: string; start: number; end: number; data?: Record<string, string | number> };
type Sink = { operation: string; automatic?: boolean; record: (sample: GranularTrace) => void };
let sink: Sink | undefined;
let eventId = 0;

export function setGranularPerformanceSink(value?: Sink) {
  sink = value;
}

export function granularTimer(phase: string) {
  const target = sink;
  if (!target) return undefined;
  const { operation } = target;
  const start = performance.now();
  return (data?: GranularTrace["data"]) => target.record({ operation, phase, start, end: performance.now(), data });
}

export function traceGranularEvent(phase: string) {
  if (sink?.automatic) sink.operation = `${phase}-${++eventId}`;
  granularTimer(phase)?.();
}

export async function traceGranular<T>(phase: string, task: () => Promise<T>): Promise<T> {
  const finish = granularTimer(phase);
  try { return await task(); }
  finally { finish?.(); }
}
