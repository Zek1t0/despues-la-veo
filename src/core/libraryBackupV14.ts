import { parseCompletionDate } from "./completionDate";
import { createLibraryBackupV13, parseLibraryBackupV13 } from "./libraryBackupV13";
import { metadataObject } from "./metadataValidation";

export type BackupCompletionDecision = { itemId: string; completedOn: string | null };

export function parseLibraryBackupV14(text: string) {
  try {
    const root: unknown = JSON.parse(text);
    if (!metadataObject(root) || root.version !== 14 || !Array.isArray(root.completionDecisions)) {
      throw new Error("Backup v14 inválido o sin bloque de decisiones de finalización.");
    }
    const previous = parseLibraryBackupV13(JSON.stringify({ ...root, version: 13 }));
    if (!previous.ok) return previous;
    const claims = new Map<string, number>();
    for (const row of root.completionDecisions) {
      if (metadataObject(row) && typeof row.itemId === "string") {
        claims.set(row.itemId, (claims.get(row.itemId) ?? 0) + 1);
      }
    }
    const completionDecisions: BackupCompletionDecision[] = [];
    const completionIssues: { reference: string; reason: string }[] = [];
    for (const [index, row] of root.completionDecisions.entries()) {
      try {
        if (!metadataObject(row) || typeof row.itemId !== "string" || !row.itemId.trim() ||
            Object.keys(row).length !== 2) throw new Error("Decisión de finalización inválida.");
        if (claims.get(row.itemId) !== 1) throw new Error("Decisión de finalización duplicada.");
        completionDecisions.push({ itemId: row.itemId, completedOn: parseCompletionDate(row.completedOn) });
      } catch (error) {
        completionIssues.push({ reference: `Finalización ${index + 1}`,
          reason: error instanceof Error ? error.message : "Decisión de finalización inválida." });
      }
    }
    return { ok: true as const, payload: { ...previous.payload, version: 14 as const, completionDecisions, completionIssues } };
  } catch (error) {
    return { ok: false as const, error: { field: "root" as const,
      message: error instanceof Error ? error.message : "Backup v14 inválido." } };
  }
}

export type ParsedLibraryBackupV14 = Extract<ReturnType<typeof parseLibraryBackupV14>, { ok: true }>["payload"];

export function createLibraryBackupV14(
  items: Parameters<typeof createLibraryBackupV13>[0], pins: Parameters<typeof createLibraryBackupV13>[1],
  appearance: Parameters<typeof createLibraryBackupV13>[2], exportedAt: string | undefined,
  extras: Parameters<typeof createLibraryBackupV13>[4] & { completionDecisions: BackupCompletionDecision[] },
) {
  const { completionDecisions, ...previousExtras } = extras;
  const owners = new Map(items.map(item => [item.id, item.status]));
  const seen = new Set<string>();
  for (const decision of completionDecisions) {
    if (!owners.has(decision.itemId) || seen.has(decision.itemId) ||
        (parseCompletionDate(decision.completedOn) !== null && owners.get(decision.itemId) !== "done")) {
      throw new Error("El snapshot contiene una decisión de finalización inválida.");
    }
    seen.add(decision.itemId);
  }
  return { ...createLibraryBackupV13(items, pins, appearance, exportedAt, previousExtras),
    version: 14 as const, completionDecisions };
}
