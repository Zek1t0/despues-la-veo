import type { SQLiteDatabase } from "expo-sqlite";
import { granularTimer, setGranularPerformanceSink, type GranularTrace } from "../../core/granularPerformance";

export function installGranularTrace(web: boolean) {
  const target = globalThis as typeof globalThis & {
    granularTraceStart?: (operation: string) => void;
    granularPhases?: GranularTrace[];
  };
  if (web) {
    target.granularTraceStart = operation => {
      const samples: GranularTrace[] = [];
      target.granularPhases = samples;
      setGranularPerformanceSink({ operation, record: sample => samples.push(sample) });
    };
  } else {
    setGranularPerformanceSink({ operation: "mount", automatic: true, record: sample => console.log("GRANULAR_PHASE", JSON.stringify(sample)) });
  }
  return () => {
    delete target.granularTraceStart;
    setGranularPerformanceSink();
  };
}

function sqlPhase(sql: string) {
  if (/row_number\(\)/i.test(sql)) return "anchor.rank";
  if (/granular_group_references WHERE entity_id/i.test(sql)) return "screen.groups";
  if (/WITH episodes AS MATERIALIZED/i.test(sql)) return "kitsu.aggregates";
  if (/LIMIT \? OFFSET \?/i.test(sql)) return "window";
  if (/COUNT\(\*\) AS total.*NOT EXISTS/is.test(sql)) return "screen.manualCounts";
  if (/SELECT count\(\*\) AS total/is.test(sql)) return "count";
  if (/SELECT payload,revision/i.test(sql)) return "snapshot.payload";
  if (/SELECT revision,status,checked_at/i.test(sql)) return "snapshot.header";
  if (/SELECT r.entity_id,r.external_id/i.test(sql)) return "metadata.references";
  if (/app_preferences/i.test(sql)) return "preferences";
  return "other";
}

export function withGranularSqlTrace(db: SQLiteDatabase): SQLiteDatabase {
  return new Proxy(db, {
    get(target, key) {
      const method: unknown = Reflect.get(target, key);
      if (typeof method !== "function") return method;
      if (key === "withTransactionAsync") return async (work: () => Promise<void>) => {
        const begin = granularTimer("transaction.begin");
        let commit: ReturnType<typeof granularTimer>;
        try {
          await target.withTransactionAsync(async () => {
            begin?.();
            const body = granularTimer("transaction.body");
            try { await work(); }
            finally { body?.(); commit = granularTimer("transaction.finish"); }
          });
        } finally { commit?.(); }
      };
      if (key === "getAllAsync" || key === "getFirstAsync" || key === "runAsync" || key === "execAsync") {
        return async (sql: string, ...args: unknown[]) => {
          const finish = granularTimer(`sqlite.${sqlPhase(sql)}`);
          const value: unknown = await method.apply(target, [sql, ...args]);
          if (finish) {
            const size = granularTimer("trace.payloadEstimate");
            const inputBytes = JSON.stringify([sql, args]).length;
            const outputBytes = JSON.stringify(value)?.length ?? 0;
            size?.();
            finish({ inputBytes, outputBytes, rows: Array.isArray(value) ? value.length : value == null ? 0 : 1, method: key });
          }
          return value;
        };
      }
      return method.bind(target);
    },
  });
}
