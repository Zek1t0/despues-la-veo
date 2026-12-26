import { parseCompletionDate, type CompletionSnapshot } from "../core/completionDate";
import type { SchemaDatabase } from "./databaseSchema";

export const COMPLETION_DATE_TABLE_SQL = `CREATE TABLE personal_title_completion (
  saved_title_id TEXT PRIMARY KEY NOT NULL REFERENCES saved_titles(id) ON DELETE CASCADE,
  completed_on TEXT CHECK(completed_on IS NULL OR completed_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  revision INTEGER NOT NULL CHECK(typeof(revision) = 'integer' AND revision BETWEEN 1 AND 9007199254740991)
);`;
export const COMPLETION_DATE_RETIRE_SQL = `CREATE TRIGGER retire_title_completion
AFTER UPDATE OF status ON saved_titles
WHEN OLD.status = 'done' AND NEW.status <> 'done'
BEGIN
  UPDATE personal_title_completion SET completed_on = NULL, revision = revision + 1
  WHERE saved_title_id = NEW.id AND completed_on IS NOT NULL;
END;`;

export async function verifyCompletionDateSchema(db: SchemaDatabase): Promise<void> {
  const normalize = (sql: string) => sql.trim().replace(/;$/, "").replace(/\s+/g, " ");
  const rows = await db.getAllAsync<{ name: string; sql: string }>(
    "SELECT name, sql FROM sqlite_master WHERE name IN ('personal_title_completion', 'retire_title_completion');"
  );
  const definitions = new Map(rows.map(row => [row.name, normalize(row.sql)]));
  if (definitions.get("personal_title_completion") !== normalize(COMPLETION_DATE_TABLE_SQL) ||
      definitions.get("retire_title_completion") !== normalize(COMPLETION_DATE_RETIRE_SQL)) {
    throw new Error("Esquema de fecha de finalización inválido.");
  }
  const dates = await db.getAllAsync<{ completed_on: string; status: string }>(`
    SELECT c.completed_on, s.status FROM personal_title_completion c
    LEFT JOIN saved_titles s ON s.id = c.saved_title_id WHERE c.completed_on IS NOT NULL OR s.id IS NULL;`);
  for (const row of dates) {
    if (row.status !== "done") throw new Error("Fecha de finalización sin obra completada.");
    parseCompletionDate(row.completed_on);
  }
}

type CompletionReadDb = Pick<SchemaDatabase, "getFirstAsync">;

export async function readCompletionWithDb(db: CompletionReadDb, id: string): Promise<CompletionSnapshot | null> {
  const row = await db.getFirstAsync<{ status: CompletionSnapshot["status"]; updated_at: number;
    revision: number | null; completed_on: string | null }>(`
    SELECT s.status, s.updated_at, c.revision, c.completed_on
    FROM saved_titles s LEFT JOIN personal_title_completion c ON c.saved_title_id = s.id
    WHERE s.id = ?;`, id);
  return row && { status: row.status, updatedAt: row.updated_at, revision: row.revision,
    completedOn: row.revision === null ? undefined : parseCompletionDate(row.completed_on) };
}

/** Caller owns the transaction and validates the effective title state. */
export async function writeCompletionWithDb(db: Pick<SchemaDatabase, "runAsync">, id: string, completedOn: string | null) {
  await db.runAsync(`INSERT INTO personal_title_completion(saved_title_id, completed_on, revision) VALUES (?, ?, 1)
    ON CONFLICT(saved_title_id) DO UPDATE SET completed_on = excluded.completed_on, revision = revision + 1
    WHERE completed_on IS NOT excluded.completed_on;`, id, completedOn);
}
