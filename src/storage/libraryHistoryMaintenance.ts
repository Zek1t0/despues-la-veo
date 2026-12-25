import { pruneLibraryActivityWithDb } from "./libraryActivityRepo";
import { pruneMetadataRunsWithDb } from "./metadataRunRepo";
import { runSerializedStorageMutation } from "./storageMutationQueue";
import type { SchemaDatabase } from "./databaseSchema";

export async function maintainLibraryHistory(database?: Pick<SchemaDatabase, "runAsync" | "withTransactionAsync">, clock = Date.now) {
  const db = database ?? await (await import("./db")).initDb();
  await runSerializedStorageMutation(() => db.withTransactionAsync(async () => {
    const now = clock();
    await pruneLibraryActivityWithDb(db, now);
    await pruneMetadataRunsWithDb(db, now);
  }));
}
