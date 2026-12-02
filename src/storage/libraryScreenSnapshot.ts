import { listGranularLibraryProgressWithDb } from "./granularPresentationRepo";
import type { SavedTitleWithProviderReferences } from "../core/savedTitle";
import { LIBRARY_PIN_CONTEXT, type TitlePin } from "../core/contextualPin";
import { initDb } from "./db";
import { listSavedTitlesWithDb } from "./savedTitlesRepo";
import { runSerializedStorageMutation } from "./storageMutationQueue";
import { listTitlePinsForContextWithDb } from "./titlePinsRepo";
import { listPersonalProgressWithDb, type ProgressDatabase } from "./personalProgressRepo";
import type { PersonalProgress } from "../core/personalProgress";

export type LibraryScreenSnapshot = {
  items: SavedTitleWithProviderReferences[];
  pins: TitlePin[];
  granularCounts?: Record<string, number>; progressById: Record<string, PersonalProgress> | null;
  granularUpdatedAt?: Record<string, number>;
  progressReadError: unknown | null;
};

export async function getLibraryScreenSnapshot(
  database?: Parameters<typeof listSavedTitlesWithDb>[0] & Parameters<typeof listTitlePinsForContextWithDb>[0] & ProgressDatabase
): Promise<LibraryScreenSnapshot> {
  return runSerializedStorageMutation(async () => {
    const db = database ?? await initDb();
    let snapshot!: LibraryScreenSnapshot;
    await db.withTransactionAsync(async () => {
      const items = await listSavedTitlesWithDb(db);
      const pins = await listTitlePinsForContextWithDb(db, LIBRARY_PIN_CONTEXT);
      const ids = items.map(item => item.id);
      let granular: Awaited<ReturnType<typeof listGranularLibraryProgressWithDb>> | undefined;
      let progressById: Record<string, PersonalProgress> | null = null, progressReadError: unknown | null = null;
      try { progressById = await listPersonalProgressWithDb(db, ids); }
      catch (error) { progressReadError = error ?? new Error("No se pudo leer el cursor."); }
      try { granular = await listGranularLibraryProgressWithDb(db, ids); }
      catch (error) { progressReadError ??= error ?? new Error("No se pudieron leer las marcas."); }
      snapshot = { items, pins, granularCounts: granular?.counts, granularUpdatedAt: granular?.updatedAt, progressById, progressReadError };
    });
    return snapshot;
  });
}
