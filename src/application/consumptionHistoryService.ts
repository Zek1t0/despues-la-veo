import type { ConsumptionFilters, ConsumptionPeriod } from "../core/consumptionHistory";
import type { SchemaDatabase } from "../storage/databaseSchema";
import { findConsumptionWorksWithDb, readConsumptionPageWithDb, readConsumptionStatsWithDb, type HistoryCursor,
  type HistoryQuery } from "../storage/consumptionHistoryRepo";
import { libraryPresentationRevision, subscribeLibraryInvalidation } from "../storage/libraryInvalidation";
import { runSerializedStorageMutation } from "../storage/storageMutationQueue";

type PageCursor = HistoryCursor & { revision: number; queryKey: string };

export function createConsumptionHistoryService(db: Pick<SchemaDatabase, "getAllAsync">) {
  async function readPage(query: HistoryQuery, cursor?: PageCursor) {
    const revision = libraryPresentationRevision();
    const queryKey = JSON.stringify([query.scope, query.filters]);
    if (cursor && (cursor.revision !== revision || cursor.queryKey !== queryKey)) {
      throw new Error("El historial cambió. Volvé a cargar la consulta.");
    }
    const page = await readConsumptionPageWithDb(db, query, cursor);
    return { records: page.records, next: page.next && { ...page.next, revision, queryKey } };
  }
  return {
    subscribe: subscribeLibraryInvalidation,
    page: (query: HistoryQuery, cursor?: PageCursor) => runSerializedStorageMutation(() => readPage(query, cursor)),
    restorePages: (query: HistoryQuery, count: number) => runSerializedStorageMutation(async () => {
      const first = await readPage(query);
      const records = [...first.records];
      let next = first.next;
      while (next && records.length < count) {
        const page = await readPage(query, next);
        records.push(...page.records);
        next = page.next;
      }
      return { records, next };
    }),
    stats: (period: ConsumptionPeriod, filters?: ConsumptionFilters) =>
      runSerializedStorageMutation(() => readConsumptionStatsWithDb(db, period, filters)),
    works: (search: string, hideSensitive: boolean) =>
      runSerializedStorageMutation(() => findConsumptionWorksWithDb(db, search, hideSensitive)),
  };
}

export async function getConsumptionHistoryService() {
  const { initDb } = await import("../storage/db");
  return createConsumptionHistoryService(await initDb());
}
