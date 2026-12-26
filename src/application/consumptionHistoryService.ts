import type { ConsumptionFilters, ConsumptionPeriod } from "../core/consumptionHistory";
import type { SchemaDatabase } from "../storage/databaseSchema";
import { readConsumptionPageWithDb, readConsumptionStatsWithDb, type HistoryCursor,
  type HistoryQuery } from "../storage/consumptionHistoryRepo";
import { libraryPresentationRevision, subscribeLibraryInvalidation } from "../storage/libraryInvalidation";
import { runSerializedStorageMutation } from "../storage/storageMutationQueue";

type PageCursor = HistoryCursor & { revision: number; queryKey: string };

export function createConsumptionHistoryService(db: Pick<SchemaDatabase, "getAllAsync">) {
  return {
    subscribe: subscribeLibraryInvalidation,
    page: (query: HistoryQuery, cursor?: PageCursor) => runSerializedStorageMutation(async () => {
      const revision = libraryPresentationRevision();
      const queryKey = JSON.stringify([query.scope, query.filters]);
      if (cursor && (cursor.revision !== revision || cursor.queryKey !== queryKey)) {
        throw new Error("El historial cambió. Volvé a cargar la consulta.");
      }
      const page = await readConsumptionPageWithDb(db, query, cursor);
      return { records: page.records, next: page.next && { ...page.next, revision, queryKey } };
    }),
    stats: (period: ConsumptionPeriod, filters?: ConsumptionFilters) =>
      runSerializedStorageMutation(() => readConsumptionStatsWithDb(db, period, filters)),
  };
}

export async function getConsumptionHistoryService() {
  const { initDb } = await import("../storage/db");
  return createConsumptionHistoryService(await initDb());
}
