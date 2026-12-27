import { consumptionPeriodRange, type ConsumptionCategory, type ConsumptionFilters,
  type ConsumptionPeriod } from "../core/consumptionHistory";
import { isEditorialChapter, parseEditorialChapter } from "../core/editorialChapter";
import { parseEditorialEpisode } from "../core/editorialEpisode";
import { metadataObject } from "../core/metadataValidation";
import { parsePortableMetadata } from "../core/mediaMetadataState";
import { sensitiveSignal } from "../core/sensitiveContent";
import { parseProgressPosition } from "../core/personalProgress";
import type { SchemaDatabase } from "./databaseSchema";

type ReadDb = Pick<SchemaDatabase, "getAllAsync">;
type RecordKind = "completion" | "episode" | "chapter" | "special";
type HistoryScope = { kind: "dated"; period: ConsumptionPeriod } | { kind: "undated" };
export type HistoryCursor = Readonly<{ day: string | null; kind: RecordKind; id: string }>;
export type HistoryQuery = Readonly<{ scope: HistoryScope; filters?: ConsumptionFilters; limit?: number }>;
export type HistoryAnchor = Readonly<{ keys: readonly string[]; ordinal: number }>;
const historyOrder = "h.day DESC, h.kind, h.id";

const categorySql = `CASE
  WHEN s.content_family IN ('anime', 'manga', 'manhwa', 'manhua') THEN s.content_family
  WHEN s.primary_format IN ('movie', 'tv') THEN s.primary_format ELSE 'other' END`;
const referenceMatch = "r.owner_id = h.itemId AND r.entity_id = h.id";

const projection = `WITH history AS (
  SELECT s.id, s.id AS itemId, s.title, ${categorySql} AS category, 'completion' AS kind,
    c.completed_on AS day, 0 AS retired, NULL AS coordinate, NULL AS label
  FROM saved_titles s LEFT JOIN personal_title_completion c ON c.saved_title_id = s.id
  WHERE s.status = 'done' AND s.medium IN ('audiovisual', 'comic')
  UNION ALL
  SELECT u.id, s.id, s.title, ${categorySql},
    CASE WHEN json_extract(u.coordinate, '$.kind') = 'chapter' OR u.sort_kind = 2 THEN 'chapter'
         WHEN json_extract(u.coordinate, '$.kind') = 'episode' OR u.sort_kind IN (0, 1) THEN 'episode'
         ELSE 'special' END,
    d.consumed_on, u.retired, u.coordinate, u.label
  FROM granular_decisions d
  JOIN granular_units u ON u.owner_id = d.owner_id AND u.id = d.unit_id
  JOIN saved_titles s ON s.id = d.owner_id
  WHERE d.marked = 1 AND s.medium IN ('audiovisual', 'comic')
)`;

async function hiddenTitleIds(db: ReadDb, hideSensitive?: boolean) {
  if (!hideSensitive) return [];
  const rows = await db.getAllAsync<{ id: string; external_id: string; document_json: string }>(`
    SELECT s.saved_title_id AS id, s.external_id, m.document_json
    FROM media_metadata_selection s
    JOIN media_metadata m USING (saved_title_id, provider, resource_namespace, external_id)
    JOIN media_provider_references r USING (saved_title_id, provider, resource_namespace, external_id)
    WHERE s.provider = 'kitsu' AND s.resource_namespace = 'anime'
      AND NOT EXISTS (SELECT 1 FROM manual_entry_identities i WHERE i.saved_title_id = s.saved_title_id);`);
  return rows.flatMap(row => {
    try {
      const stored: unknown = JSON.parse(row.document_json);
      const metadata = parsePortableMetadata(metadataObject(stored) ? stored.metadata ?? stored : stored);
      return metadata.provenance.reference.externalId === row.external_id && sensitiveSignal(metadata) === true ? [row.id] : [];
    } catch {
      return []; // An unreadable document does not establish the explicit signal.
    }
  });
}

async function conditions(db: ReadDb, filters: ConsumptionFilters, period?: ConsumptionPeriod) {
  const sql: string[] = [];
  const params: (string | number)[] = [];
  const hidden = await hiddenTitleIds(db, filters.hideSensitive);
  if (hidden.length) {
    sql.push("h.itemId NOT IN (SELECT value FROM json_each(?))");
    params.push(JSON.stringify(hidden));
  }
  const range = period && consumptionPeriodRange(period);
  if (range) {
    sql.push("h.day >= ? AND h.day < ?");
    params.push(...range);
  }
  if (filters.category !== undefined) {
    sql.push("h.category = ?");
    params.push(filters.category);
  }
  if (filters.itemId !== undefined) {
    sql.push("h.itemId = ?");
    params.push(filters.itemId);
  }
  const source = filters.source;
  if (source === "completion") sql.push("h.kind = 'completion'");
  if (source === "manual") {
    sql.push(`h.kind <> 'completion' AND NOT EXISTS (SELECT 1 FROM granular_unit_references r WHERE ${referenceMatch})`);
  }
  if (source && typeof source === "object") {
    sql.push(`h.kind <> 'completion' AND EXISTS (
      SELECT 1 FROM granular_unit_references r WHERE ${referenceMatch} AND r.provider = ?
    )`);
    params.push(source.provider);
  }
  return { sql, params };
}

type HistoryRow = HistoryCursor & { itemId: string; title: string; category: ConsumptionCategory;
  retired: number; coordinate: string | null; label: string | null; providers: string;
  ordinal: number | null; targetOrdinal: number | null };

export async function readConsumptionPageWithDb(db: ReadDb, query: HistoryQuery, cursor?: HistoryCursor, anchor?: HistoryAnchor) {
  const dated = query.scope.kind === "dated";
  const { sql, params } = await conditions(db, query.filters ?? {}, query.scope.kind === "dated" ? query.scope.period : undefined);
  const limit = query.limit ?? 40;
  const take = Number.isFinite(limit) ? Math.max(1, Math.min(100, Math.trunc(limit))) : 40;
  sql.push(dated ? "h.day IS NOT NULL" : "h.day IS NULL");
  if (cursor) {
    if (dated !== (cursor.day !== null)) throw new Error("Cursor incompatible con el historial.");
    if (cursor.day === null) {
      sql.push("(h.kind, h.id) > (?, ?)");
      params.push(cursor.kind, cursor.id);
    } else {
      sql.push("(h.day < ? OR (h.day = ? AND (h.kind, h.id) > (?, ?)))");
      params.push(cursor.day, cursor.day, cursor.kind, cursor.id);
    }
  }
  const where = sql.join(" AND ");
  const window = anchor ? `ranked AS (
    SELECT h.*, ROW_NUMBER() OVER (ORDER BY ${historyOrder}) - 1 AS ordinal
    FROM history h WHERE ${where}
  ), target AS (
    SELECT COALESCE(
      (SELECT r.ordinal FROM json_each(?) keys JOIN ranked r ON r.kind || '-' || r.id = keys.value
        ORDER BY keys.key LIMIT 1),
      MIN(?, COALESCE((SELECT MAX(ordinal) FROM ranked), 0))
    ) AS ordinal
  ), page AS (
    SELECT r.*, t.ordinal AS targetOrdinal FROM ranked r CROSS JOIN target t
    WHERE r.ordinal >= MAX(0, t.ordinal - ?) ORDER BY r.ordinal LIMIT ?
  )` : `page AS (
    SELECT h.*, NULL AS ordinal, NULL AS targetOrdinal FROM history h WHERE ${where}
    ORDER BY ${historyOrder} LIMIT ?
  )`;
  if (anchor) params.push(JSON.stringify(anchor.keys), anchor.ordinal, Math.floor(take / 2));
  const rows = await db.getAllAsync<HistoryRow>(`${projection}, ${window}
  SELECT h.*, (SELECT json_group_array(provider) FROM (
    SELECT DISTINCT r.provider FROM granular_unit_references r
    WHERE h.kind <> 'completion' AND ${referenceMatch} ORDER BY r.provider
  )) AS providers FROM page h
  ORDER BY ${historyOrder};`, ...params, take + 1);
  const records = rows.slice(0, take).map(row => {
    const { providers, coordinate, retired, ordinal, targetOrdinal, ...record } = row;
    const descriptor: unknown = coordinate === null ? null : JSON.parse(coordinate);
    const position = isEditorialChapter(descriptor) ? parseEditorialChapter(descriptor) :
      metadataObject(descriptor) && descriptor.kind === "episode" ?
        parseEditorialEpisode(descriptor) : parseProgressPosition(descriptor);
    const sources: string[] = JSON.parse(providers);
    return { ...record, position, retired: retired === 1,
      sources: row.kind === "completion" ? ["completion"] : sources.length ? sources : ["manual"] };
  });
  const last = records.at(-1);
  const target = rows.find(row => row.ordinal !== null && row.ordinal === row.targetOrdinal);
  return { records, offset: rows[0]?.ordinal ?? 0,
    anchorKey: target ? `${target.kind}-${target.id}` : undefined,
    next: rows.length > take && last ? { day: last.day, kind: last.kind, id: last.id } : undefined };
}

export async function readConsumptionStatsWithDb(db: ReadDb, period: ConsumptionPeriod, filters: ConsumptionFilters = {}) {
  const { sql, params } = await conditions(db, filters, period);
  return db.getAllAsync<{ category: ConsumptionCategory; kind: RecordKind; total: number; undated: number }>(`
    ${projection}
    SELECT h.category, h.kind, COUNT(*) AS total, COUNT(*) - COUNT(h.day) AS undated
    FROM history h ${sql.length ? `WHERE ${sql.join(" AND ")}` : ""}
    GROUP BY h.category, h.kind ORDER BY h.category, h.kind;`, ...params);
}

export async function findConsumptionWorksWithDb(db: ReadDb, search: string, hideSensitive: boolean) {
  const hidden = await hiddenTitleIds(db, hideSensitive);
  return db.getAllAsync<{ id: string; title: string }>(`
    SELECT id, title FROM saved_titles
    WHERE medium IN ('audiovisual', 'comic') AND instr(lower(title), lower(?)) > 0
      AND id NOT IN (SELECT value FROM json_each(?))
    ORDER BY title COLLATE NOCASE, id LIMIT 20;`, search.trim(), JSON.stringify(hidden));
}
