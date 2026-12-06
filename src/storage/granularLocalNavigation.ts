import { canonicalChapter } from "../core/personalProgress";
import { granularUuid } from "../core/granularTracking";
import { guideEvidenceCurrent, localCivilDay, partitionGranularSelection } from "../core/granularCoverage";
import { initDb } from "./db";
import { setGranularDecisions, state, type GranularRow } from "./granularRepo";
import type { ProgressDatabase, ProgressWriteDb } from "./personalProgressRepo";
import { runSerializedStorageMutation } from "./storageMutationQueue";

export type LocalUnitScope = { ownerId: string } & (
  { source: "manual"; group?: string | null } |
  { source: "tmdb"; seriesId: string; season: number; group?: string | null; language?: string } |
  { source: "kitsu"; animeId: string }
);
export type LocalUnitFilter = { query?: string; status?: "active" | "retired" | "marked" | "pending" };
type SqlValue = string | number | null;
type Row = GranularRow & { editorialNumber: number | null; airDate: string | null };
type Page = { revision: number; page: number; pages: number; total: number; rows: GranularRow[] };

function selection(scope: LocalUnitScope, filter: LocalUnitFilter) {
  const predicates = ["u.owner_id=?"], values: SqlValue[] = [scope.ownerId];
  const reference = "SELECT 1 FROM granular_unit_references r WHERE r.owner_id=u.owner_id AND r.entity_id=u.id";
  const editorialNumber = "json_extract(u.coordinate,'$.number')";
  if ("group" in scope && scope.group !== undefined) { predicates.push("u.group_id IS ?"); values.push(scope.group); }
  if (scope.source === "manual") predicates.push(`NOT EXISTS(${reference})`);
  if (scope.source === "tmdb") {
    predicates.push(`EXISTS(${reference} AND r.provider='tmdb' AND r.parent_namespace='tv' AND r.parent_id=? AND r.namespace='episode')`,
      "u.sort_kind=1 AND u.sort_group=?");
    values.push(scope.seriesId, scope.season);
  }
  if (scope.source === "kitsu") {
    predicates.push(`EXISTS(${reference} AND r.provider='kitsu' AND r.parent_namespace='anime' AND r.parent_id=? AND r.namespace='episode')`,
      "json_extract(u.coordinate,'$.kind')='episode'",
      `EXISTS(SELECT 1 FROM media_provider_references p WHERE p.saved_title_id=u.owner_id AND p.provider='kitsu'
        AND p.resource_namespace='anime' AND p.external_id=?)`);
    values.push(scope.animeId, scope.animeId);
  }
  if (filter.status === "active") predicates.push("u.retired=0");
  if (filter.status === "retired") predicates.push("u.retired=1");
  if (filter.status === "marked") predicates.push("u.retired=0 AND d.marked=1");
  if (filter.status === "pending") predicates.push("u.retired=0 AND COALESCE(d.marked,0)=0");
  const query = filter.query?.trim() ?? "";
  if (query) {
    const text = ["instr(lower(COALESCE(u.label,'')),lower(?))>0"];
    values.push(query);
    const numeric = query.replace(",", ".");
    if (/^\d+(?:\.\d+)?$/.test(numeric) && Number.isFinite(Number(numeric)) && Number(numeric) <= Number.MAX_SAFE_INTEGER) {
      if (scope.source === "kitsu") {
        text.push(`${editorialNumber}=? OR json_extract(u.coordinate,'$.relativeNumber')=?`);
        values.push(Number(numeric), Number(numeric));
      } else {
        if (!numeric.includes(".")) {
          text.push("u.sort_kind IN (0,1) AND u.sort_whole=?");
          values.push(Number(numeric));
        }
        if (/^\d{1,6}(?:\.\d{1,6})?$/.test(numeric)) {
          text.push("json_extract(u.coordinate,'$.chapter')=?");
          values.push(canonicalChapter(numeric));
        }
      }
    }
    predicates.push(`(${text.map(term => `(${term})`).join(" OR ")})`);
  }
  return {
    from: `FROM granular_units u LEFT JOIN granular_decisions d ON d.owner_id=u.owner_id AND d.unit_id=u.id WHERE ${predicates.join(" AND ")}`,
    values,
    order: scope.source === "kitsu" ? `${editorialNumber} IS NULL,${editorialNumber},u.id` :
      "u.sort_kind,u.sort_group,u.sort_whole,u.sort_fraction,u.id",
    editorialNumber,
  };
}

function preferenceKey(scope: LocalUnitScope) {
  return "granular.navigation:" + JSON.stringify([scope.ownerId, scope.source, scope.source === "kitsu" ? scope.animeId :
    scope.source === "tmdb" ? [scope.seriesId, scope.season, scope.language ?? "es-AR", scope.group === undefined ? "all" : scope.group] :
      [scope.group === undefined ? "all" : scope.group]]);
}

export async function saveGranularNavigation(scope: LocalUnitScope, anchor: string | null, page: number, database?: ProgressDatabase) {
  if (!Number.isSafeInteger(page) || page < 1) throw Error("Página inválida.");
  if (anchor !== null) granularUuid(anchor);
  return runSerializedStorageMutation(async () => {
    const db = database ?? await initDb();
    await db.runAsync(`INSERT INTO app_preferences VALUES(?,?,?)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`,
      preferenceKey(scope), JSON.stringify({ anchor, page }), Date.now());
  });
}

export async function readLocalUnitPage(scope: LocalUnitScope, filter: LocalUnitFilter, limit: number,
  requested: number | "restore", database?: ProgressDatabase): Promise<Page> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 500 ||
      (requested !== "restore" && (!Number.isSafeInteger(requested) || requested < 1))) throw Error("Página inválida.");
  return runSerializedStorageMutation(async () => {
    const db = database ?? await initDb();
    let page!: Page;
    await db.withTransactionAsync(async () => {
      const { revision } = await state(db, scope.ownerId);
      const q = selection(scope, filter);
      const total = (await db.getFirstAsync<{ total: number }>(`SELECT count(*) AS total ${q.from}`, ...q.values))!.total;
      const pages = Math.ceil(total / limit);
      let current: number = requested === "restore" ? 1 : requested;
      if (requested === "restore") {
        const saved = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_preferences WHERE key=?", preferenceKey(scope));
        if (saved) {
          try {
            const pref = JSON.parse(saved.value);
            if (Number.isSafeInteger(pref.page) && pref.page > 0) current = pref.page;
            if (typeof pref.anchor === "string") {
              const rank = await db.getFirstAsync<{ rank: number }>(`SELECT rank FROM (
                SELECT u.id, row_number() OVER (ORDER BY ${q.order}) AS rank ${q.from}
              ) WHERE id=?`, ...q.values, pref.anchor);
              if (rank) current = Math.ceil(rank.rank / limit);
            }
          } catch (error) {
            if (!(error instanceof SyntaxError)) throw error;
          }
        }
        current = Math.min(current, Math.max(1, pages));
      }
      if (current > Math.max(1, pages)) throw Error("Página fuera del inventario local.");
      const rows = await db.getAllAsync<GranularRow>(`SELECT u.*,d.marked,d.consumed_on,d.revision,d.updated_at ${q.from}
        ORDER BY ${q.order} LIMIT ? OFFSET ?`, ...q.values, limit, (current - 1) * limit);
      page = { revision, page: current, pages, total, rows };
    });
    return page!;
  });
}

async function airDates(db: ProgressWriteDb, scope: LocalUnitScope): Promise<Map<string, string>> {
  if (scope.source === "manual") return new Map();
  if (scope.source === "tmdb") {
    const row = await db.getFirstAsync<{ payload: string }>(`SELECT payload FROM granular_guide_snapshots
      WHERE owner_id=? AND series_id=? AND season=? AND language=?`, scope.ownerId, scope.seriesId, scope.season, scope.language ?? "es-AR");
    const members: { unitId: string; airDate: string | null }[] = row ? JSON.parse(row.payload)?.members ?? [] : [];
    return new Map(members.flatMap(member => member.airDate ? [[member.unitId, member.airDate]] : []));
  }
  const rows = await db.getAllAsync<{ id: string; date: string }>(`SELECT r.entity_id AS id,
    COALESCE(json_extract(e.value,'$.airDate.date'),json_extract(e.value,'$.lastKnownAirDate.date')) AS date
    FROM granular_guide_snapshots s, json_each(s.payload,'$.episodes') e JOIN granular_unit_references r
    ON r.owner_id=s.owner_id AND r.provider='kitsu' AND r.parent_namespace='anime' AND r.parent_id=? AND r.namespace='episode'
      AND r.external_id=json_extract(e.value,'$.reference.externalId')
    WHERE s.owner_id=? AND s.series_id=? AND s.language='' AND s.season=0 AND date IS NOT NULL`,
    scope.animeId, scope.ownerId, `kitsu:anime:${scope.animeId}`);
  return new Map(rows.map(row => [row.id, row.date]));
}

type Candidate = { unitId: string; expectedRevision: number | null; airDate: string | null };
type Interval = Readonly<{ scope: LocalUnitScope; revision: number; ids: readonly Candidate[];
  hidden: number; excluded: number; partial: boolean }>;

export async function prepareGranularInterval(scope: LocalUnitScope, selected: readonly string[], visible: readonly string[],
  database?: ProgressDatabase, now = Date.now()): Promise<Interval> {
  if (selected.length !== 1) throw Error("Seleccioná una unidad.");
  const endpoint = granularUuid(selected[0]);
  return runSerializedStorageMutation(async () => {
    const db = database ?? await initDb();
    let result!: Interval;
    await db.withTransactionAsync(async () => {
      const { revision } = await state(db, scope.ownerId);
      const q = selection(scope, {});
      const target = await db.getFirstAsync<Row>(`SELECT u.*,${q.editorialNumber} AS editorialNumber ${q.from} AND u.id=?`, ...q.values, endpoint);
      if (!target || target.retired || (scope.source === "kitsu" && target.editorialNumber === null)) throw Error("Extremo no elegible.");
      const end = scope.source === "kitsu" ? `AND (${q.editorialNumber},u.id)<=(?,?)` :
        "AND (u.sort_kind,u.sort_group,u.sort_whole,u.sort_fraction,u.id)<=(?,?,?,?,?)";
      const limit: SqlValue[] = scope.source === "kitsu" ? [target.editorialNumber, endpoint] :
        [target.sort_kind, target.sort_group, target.sort_whole, target.sort_fraction, endpoint];
      const rows = await db.getAllAsync<{ id: string; marked: number | null; revision: number | null; retired: number }>(
        `SELECT u.id,d.marked,d.revision,u.retired ${q.from} ${end} ORDER BY ${q.order}`, ...q.values, ...limit);
      const dates = await airDates(db, scope), shown = new Set(visible);
      const ids = rows.filter(row => !row.retired && row.marked !== 1)
        .map(row => ({ unitId: row.id, expectedRevision: row.revision, airDate: dates.get(row.id) ?? null }));
      let partial = scope.source === "kitsu";
      if (scope.source === "tmdb") {
        const cache = await db.getFirstAsync<{ status: string; checked_at: number }>(`SELECT status,checked_at FROM granular_guide_snapshots
          WHERE owner_id=? AND series_id=? AND season=? AND language=?`, scope.ownerId, scope.seriesId, scope.season, scope.language ?? "es-AR");
        partial = !cache || cache.status !== "accredited" || !guideEvidenceCurrent(cache.checked_at, now);
      }
      result = Object.freeze({ scope: Object.freeze({ ...scope }), revision, ids: Object.freeze(ids.map(unit => Object.freeze(unit))),
        hidden: ids.filter(unit => !shown.has(unit.unitId)).length, excluded: rows.length - ids.length, partial });
    });
    return result;
  });
}

/** Each call confirms one explicit partition and returns the only revision that can confirm the next. */
export function createGranularIntervalConfirmation(plan: Interval, database?: ProgressDatabase) {
  const batches = partitionGranularSelection(plan.ids.map(unit => ({ ...unit })));
  const scope = { ...plan.scope };
  let next = 0, revision = plan.revision, busy = false;
  const status = () => ({ completed: next, pending: batches.length - next,
    confirmedUnits: batches.slice(0, next).reduce((sum, units) => sum + units.length, 0),
    pendingUnits: batches.slice(next).reduce((sum, units) => sum + units.length, 0) });
  return {
    batches: batches.map(batch => batch.map(unit => ({ ...unit }))),
    status,
    async confirm(index: number, approvedFuture: readonly string[], consumedOn: string | null, now = Date.now()) {
      if (busy || index !== next || !batches[index]) throw Error("Confirmación fuera de orden.");
      busy = true;
      try {
        const approved = new Set(approvedFuture);
        const today = localCivilDay(new Date(now));
        await setGranularDecisions(scope.ownerId, revision,
          batches[index].map(({ unitId, expectedRevision }) => ({ unitId, expectedRevision, marked: true, consumedOn })),
          database, now, async db => {
            if ((await state(db, scope.ownerId)).revision !== revision) throw Error("La revisión granular cambió.");
            const q = selection(scope, { status: "pending" });
            const numberPredicate = scope.source === "kitsu" ? `AND ${q.editorialNumber} IS NOT NULL` : "";
            const result = await db.getFirstAsync<{ total: number }>(`SELECT count(*) AS total ${q.from}
              ${numberPredicate} AND u.id IN (SELECT value FROM json_each(?))`,
              ...q.values, JSON.stringify(batches[index].map(unit => unit.unitId)));
            if (result?.total !== batches[index].length) throw Error("El conjunto de unidades elegibles cambió.");
            const dates = await airDates(db, scope);
            for (const unit of batches[index]) {
              const date = dates.get(unit.unitId) ?? null;
              if (date !== unit.airDate || (date !== null && date > today && !approved.has(unit.unitId))) {
                throw Error("Revisá las fechas editoriales y confirmá los episodios futuros.");
              }
            }
          });
        revision++;
        next++;
        return status();
      } finally { busy = false; }
    },
  };
}
