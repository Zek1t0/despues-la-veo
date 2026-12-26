import type { ParsedLibraryBackupV14 } from "../core/libraryBackupV14";
import type { LibraryBackupMergeDb, LibraryImportIssue } from "./libraryBackupMerge";
import { readCompletionWithDb, writeCompletionWithDb } from "./completionDateRepo";

export async function mergeCompletionWithDb(
  db: LibraryBackupMergeDb, payload: ParsedLibraryBackupV14, mapping: ReadonlyMap<string, string>,
) {
  const issues: LibraryImportIssue[] = [...payload.completionIssues];
  const conflicts: LibraryImportIssue[] = [];
  const failed: LibraryImportIssue[] = [];
  const changedIds: string[] = [];
  const candidates = new Map<string, typeof payload.completionDecisions>();
  for (const decision of payload.completionDecisions) {
    const target = mapping.get(decision.itemId);
    if (!target) {
      issues.push({ reference: decision.itemId, reason: "La obra de la finalización no pudo resolverse." });
      continue;
    }
    const group = candidates.get(target) ?? [];
    group.push(decision);
    candidates.set(target, group);
  }
  for (const [target, group] of candidates) {
    const [decision] = group;
    if (group.length !== 1) {
      issues.push({ reference: target, reason: "Varias decisiones de finalización resuelven a la misma obra." });
      continue;
    }
    const local = await readCompletionWithDb(db, target);
    if (!local || (decision.completedOn !== null && local.status !== "done")) {
      issues.push({ reference: decision.itemId, reason: "La fecha requiere una obra completada tras la importación." });
      continue;
    }
    if (local.completedOn === decision.completedOn) continue;
    if (local.completedOn !== undefined) {
      conflicts.push({ reference: decision.itemId, reason: "Fecha de finalización en conflicto. Se conservó la decisión local." });
      continue;
    }
    await db.runAsync("SAVEPOINT completion_record;");
    try {
      await writeCompletionWithDb(db, target, decision.completedOn);
    } catch (error) {
      await db.runAsync("ROLLBACK TO SAVEPOINT completion_record;");
      await db.runAsync("RELEASE SAVEPOINT completion_record;");
      failed.push({ reference: decision.itemId,
        reason: error instanceof Error ? error.message : "No se pudo restaurar la decisión de finalización." });
      continue;
    }
    await db.runAsync("RELEASE SAVEPOINT completion_record;");
    changedIds.push(target);
  }
  return { issues, conflicts, failed, changedIds };
}
