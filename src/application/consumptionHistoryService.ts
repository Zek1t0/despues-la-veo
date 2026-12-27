import type { ConsumptionFilters, ConsumptionPeriod } from "../core/consumptionHistory";
import type { SchemaDatabase } from "../storage/databaseSchema";
import { findConsumptionWorksWithDb, readConsumptionPageWithDb, readConsumptionStatsWithDb, type HistoryCursor,
  type HistoryAnchor, type HistoryQuery } from "../storage/consumptionHistoryRepo";
import { libraryPresentationRevision, subscribeLibraryInvalidation } from "../storage/libraryInvalidation";
import { runSerializedStorageMutation } from "../storage/storageMutationQueue";

type PageCursor = HistoryCursor & { revision: number; queryKey: string };

export function createConsumptionHistoryService(db: Pick<SchemaDatabase, "getAllAsync">) {
  async function readPage(query: HistoryQuery, cursor?: PageCursor, anchor?: HistoryAnchor) {
    const revision = libraryPresentationRevision();
    const queryKey = JSON.stringify([query.scope, query.filters]);
    if (cursor && (cursor.revision !== revision || cursor.queryKey !== queryKey)) {
      throw new Error("El historial cambió. Volvé a cargar la consulta.");
    }
    const page = await readConsumptionPageWithDb(db, query, cursor, anchor);
    return { ...page, next: page.next && { ...page.next, revision, queryKey } };
  }
  return {
    subscribe: subscribeLibraryInvalidation,
    page: (query: HistoryQuery, cursor?: PageCursor) => runSerializedStorageMutation(() => readPage(query, cursor)),
    restorePage: (query: HistoryQuery, anchor: HistoryAnchor) =>
      runSerializedStorageMutation(() => readPage(query, undefined, anchor)),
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
