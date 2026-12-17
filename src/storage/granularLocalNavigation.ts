import { canonicalChapter } from "../core/personalProgress";
import { granularUuid } from "../core/granularTracking";
import { guideEvidenceCurrent, localCivilDay, partitionGranularSelection } from "../core/granularCoverage";
import { publishLibraryInvalidation } from "./libraryInvalidation";
import { initDb } from "./db";
import { setGranularDecisions, state, type GranularRow } from "./granularRepo";
import type { ProgressDatabase, ProgressWriteDb } from "./personalProgressRepo";
import { runSerializedStorageMutation } from "./storageMutationQueue";
import { mangaDexChapterKind, mangaDexChapterReference, mangaDexIdentityConflict, mangaDexIdentityKnown,
  mangaDexOrderKnown, mangaDexUnavailable } from "./mangaDexLocalProjection";

export type LocalUnitScope = { ownerId: string } & (
  { source: "manual"; group?: string | null } |
  { source: "history" } |
  { source: "tmdb"; seriesId: string; season: number; group?: string | null; language?: string } |
  { source: "kitsu"; animeId: string } |
  { source: "mangadex"; mangaId: string }
);
export type LocalUnitFilter = { query?: string; status?: "active" | "retired" | "marked" | "pending"; unitIds?: readonly string[]; announcedAfter?: string };
type SqlValue = string | number | null;
type Row = GranularRow & { editorialNumber: number | null; rangeEligible: number };
type Page = { revision: number; page: number; pages: number; total: number; rows: GranularRow[] };

function selection(scope: LocalUnitScope, filter: LocalUnitFilter, pageRead = false) {
  const predicates = ["u.owner_id=?"], values: SqlValue[] = [scope.ownerId];
  const reference = "SELECT 1 FROM granular_unit_references r WHERE r.owner_id=u.owner_id AND r.entity_id=u.id";
  const editorialNumber = "json_extract(u.coordinate,'$.number')";
  if ("group" in scope && scope.group !== undefined) { predicates.push("u.group_id IS ?"); values.push(scope.group); }
  if (scope.source === "manual") predicates.push(`NOT EXISTS(${reference})`);
  if (scope.source === "history") {
    predicates.push("json_extract(u.coordinate,'$.mode') IS NOT NULL",
      "u.id IN (SELECT entity_id FROM granular_unit_references WHERE owner_id=? AND provider='kitsu')");
    values.push(scope.ownerId);
  }
  if (filter.unitIds) { predicates.push("u.id IN (SELECT value FROM json_each(?))"); values.push(JSON.stringify(filter.unitIds)); }
  if (scope.source === "tmdb") {
    predicates.push(`EXISTS(${reference} AND r.provider='tmdb' AND r.parent_namespace='tv' AND r.parent_id=? AND r.namespace='episode')`,
      "u.sort_kind=1 AND u.sort_group=?");
    values.push(scope.seriesId, scope.season);
  }
  if (scope.source === "kitsu") {
    const kitsuReference = "r.provider='kitsu' AND r.parent_namespace='anime' AND r.parent_id=? AND r.namespace='episode'";
    predicates.push(pageRead
      ? `u.id IN (SELECT r.entity_id FROM granular_unit_references r WHERE r.owner_id=? AND ${kitsuReference})`
      : `EXISTS(${reference} AND ${kitsuReference})`,
      "json_extract(u.coordinate,'$.kind')='episode'",
      `EXISTS(SELECT 1 FROM media_provider_references p WHERE p.saved_title_id=? AND p.provider='kitsu'
        AND p.resource_namespace='anime' AND p.external_id=?)`);
    if (pageRead) values.push(scope.ownerId);
    values.push(scope.animeId, scope.ownerId, scope.animeId);
    if (filter.announcedAfter) {
      predicates.push(`u.id IN (
        WITH announced AS MATERIALIZED (
          SELECT json_extract(e.value,'$.reference.externalId') AS external_id
          FROM granular_guide_snapshots s, json_each(s.payload,'$.episodes') e
          WHERE s.owner_id=? AND s.series_id=? AND s.language='' AND s.season=0
            AND COALESCE(json_extract(e.value,'$.airDate.date'),json_extract(e.value,'$.lastKnownAirDate.date'))>?
        )
        SELECT r.entity_id FROM announced a JOIN granular_unit_references r ON r.external_id=a.external_id
        WHERE r.owner_id=? AND r.provider='kitsu' AND r.parent_namespace='anime' AND r.parent_id=? AND r.namespace='episode')`);
      values.push(scope.ownerId, `kitsu:anime:${scope.animeId}`, filter.announcedAfter, scope.ownerId, scope.animeId);
    }
  }
  if (scope.source === "mangadex") {
    predicates.push(mangaDexChapterKind, `EXISTS(${reference} AND ${mangaDexChapterReference} AND r.parent_id=?)`,
      `EXISTS(SELECT 1 FROM media_provider_references p WHERE p.saved_title_id=u.owner_id
        AND p.provider='mangadex' AND p.resource_namespace='manga' AND p.external_id=?)`);
    values.push(scope.mangaId, scope.mangaId);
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
      } else if (scope.source !== "mangadex") {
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
    if (scope.source === "mangadex") {
      text.push(`${editorialNumber}=? OR instr(lower('volumen '||json_extract(u.coordinate,'$.volume')),lower(?))>0`);
      values.push(numeric, query);
      if (/^\d{1,6}(?:\.\d{1,6})?$/.test(numeric)) {
        const [whole, fraction = ""] = canonicalChapter(numeric).split(".");
        text.push("u.sort_kind=2 AND u.sort_whole=? AND u.sort_fraction=?");
        values.push(Number(whole), fraction.padEnd(6, "0"));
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
    rangeEligible: scope.source === "mangadex" ? `${mangaDexIdentityKnown} AND ${mangaDexOrderKnown}` :
      scope.source === "kitsu" ? `${editorialNumber} IS NOT NULL` : "1",
    chapterFields: scope.source === "mangadex" ?
      `,CASE WHEN ${mangaDexIdentityConflict} THEN 'conflict' WHEN ${mangaDexIdentityKnown} THEN 'known' ELSE 'unverified' END AS chapterIdentity,
        ${mangaDexOrderKnown} AS chapterOrder,${mangaDexUnavailable} AS chapterUnavailable` : "",
  };
}

function preferenceKey(scope: LocalUnitScope) {
  return "granular.navigation:" + JSON.stringify([scope.ownerId, scope.source, scope.source === "kitsu" ? scope.animeId :
    scope.source === "mangadex" ? scope.mangaId :
    scope.source === "tmdb" ? [scope.seriesId, scope.season, scope.language ?? "es-AR", scope.group === undefined ? "all" : scope.group] :
      [scope.source === "manual" && scope.group !== undefined ? scope.group : "all"]]);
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

export type GranularSourcePreference = { source: string; season: number; group?: string | null };

const sourceKey=(ownerId:string)=>"granular.source:"+JSON.stringify(ownerId);

export async function readGranularSource(ownerId:string,database?:ProgressDatabase):Promise<GranularSourcePreference|null>{
  return runSerializedStorageMutation(async()=>{
    const db=database??await initDb();
    const row=await db.getFirstAsync<{value:string}>("SELECT value FROM app_preferences WHERE key=?",sourceKey(ownerId));
    try{
      const value=JSON.parse(row?.value??"null");
      return value&&typeof value.source==="string"&&Number.isInteger(value.season)&&value.season>=0&&value.season<=9999&&
        (value.group===undefined||value.group===null||typeof value.group==="string")?value:null;
    }catch{return null;}
  });
}

export async function saveGranularSource(ownerId:string,value:GranularSourcePreference,database?:ProgressDatabase){
  const changed=await runSerializedStorageMutation(async()=>{
    const db=database??await initDb();
    return db.runAsync(`INSERT INTO app_preferences VALUES(?,?,?)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at
      WHERE app_preferences.value<>excluded.value`,sourceKey(ownerId),JSON.stringify(value),Date.now());
  });
  if(changed.changes)publishLibraryInvalidation([ownerId]);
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
      const q = selection(scope, filter, true);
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
      const rows = await db.getAllAsync<GranularRow>(`SELECT u.*,d.marked,d.consumed_on,d.revision,d.updated_at ${q.chapterFields} ${q.from}
        ORDER BY ${q.order} LIMIT ? OFFSET ?`, ...q.values, limit, (current - 1) * limit);
      page = { revision, page: current, pages, total, rows };
    });
    return page!;
  });
}

// A historical unit may have several references. Use the latest applicable date
// so an earlier date on another reference cannot bypass explicit confirmation.
export async function readHistoricalUnitDatesWithDb(db: ProgressWriteDb, ownerId: string, ids: readonly string[]) {
  const rows = await db.getAllAsync<{ id: string; date: string }>(`
    WITH selected(id) AS (SELECT value FROM json_each(?)), dates AS (
      SELECT r.entity_id AS id, COALESCE(json_extract(e.value,'$.airDate.date'),
        json_extract(e.value,'$.lastKnownAirDate.date')) AS date
      FROM selected JOIN granular_unit_references r ON r.entity_id=selected.id
      JOIN granular_guide_snapshots s ON s.owner_id=r.owner_id AND s.series_id='kitsu:anime:'||r.parent_id
        AND s.language='' AND s.season=0
      JOIN json_each(s.payload,'$.episodes') e ON json_extract(e.value,'$.reference.externalId')=r.external_id
      WHERE r.owner_id=? AND r.provider='kitsu' AND r.parent_namespace='anime' AND r.namespace='episode'
      UNION ALL
      SELECT r.entity_id, json_extract(m.value,'$.airDate')
      FROM selected JOIN granular_unit_references r ON r.entity_id=selected.id
      JOIN granular_guide_snapshots s ON s.owner_id=r.owner_id AND s.series_id=r.parent_id
      JOIN json_each(s.payload,'$.members') m ON json_extract(m.value,'$.unitId')=r.entity_id
        AND CAST(json_extract(m.value,'$.id') AS TEXT)=r.external_id
      WHERE r.owner_id=? AND r.provider='tmdb' AND r.parent_namespace='tv' AND r.namespace='episode'
    )
    SELECT id,max(date) AS date FROM dates WHERE date IS NOT NULL GROUP BY id`, JSON.stringify(ids), ownerId, ownerId);
  return new Map(rows.map(({ id, date }) => [id, date]));
}

export async function readHistoricalUnitDates(ownerId: string, ids: readonly string[], database?: ProgressDatabase) {
  return runSerializedStorageMutation(async () => readHistoricalUnitDatesWithDb(database ?? await initDb(), ownerId, ids));
}

export async function assertLocalUnitSelectionWithDb(db: ProgressWriteDb, scope: LocalUnitScope, ids: readonly string[]) {
  const q = selection(scope,{status:"active"});
  const result = await db.getFirstAsync<{total:number}>(`SELECT count(*) AS total ${q.from}
    ${scope.source === "mangadex" ? `AND ${mangaDexIdentityKnown}` : ""}
    AND u.id IN (SELECT value FROM json_each(?))`,...q.values,JSON.stringify(ids));
  if(result?.total!==ids.length)throw Error("El conjunto de unidades elegibles cambió.");
}

async function airDates(db: ProgressWriteDb, scope: LocalUnitScope): Promise<Map<string, string>> {
  if (scope.source === "manual" || scope.source === "history" || scope.source === "mangadex") return new Map();
  if (scope.source === "tmdb") {
    const row = await db.getFirstAsync<{ payload: string }>(`SELECT payload FROM granular_guide_snapshots
      WHERE owner_id=? AND series_id=? AND season=? AND language=?`, scope.ownerId, scope.seriesId, scope.season, scope.language ?? "es-AR");
    const members: { unitId: string; airDate: string | null }[] = row ? JSON.parse(row.payload)?.members ?? [] : [];
    return new Map(members.flatMap(member => member.airDate ? [[member.unitId, member.airDate]] : []));
  }
  const rows = await db.getAllAsync<{ id: string; date: string }>(`
    WITH dates AS MATERIALIZED (
      SELECT json_extract(e.value,'$.reference.externalId') AS external_id,
        COALESCE(json_extract(e.value,'$.airDate.date'),json_extract(e.value,'$.lastKnownAirDate.date')) AS date
      FROM granular_guide_snapshots s, json_each(s.payload,'$.episodes') e
      WHERE s.owner_id=? AND s.series_id=? AND s.language='' AND s.season=0
    )
    SELECT r.entity_id AS id,d.date FROM dates d JOIN granular_unit_references r ON r.external_id=d.external_id
    WHERE r.owner_id=? AND r.provider='kitsu' AND r.parent_namespace='anime' AND r.parent_id=?
      AND r.namespace='episode' AND d.date IS NOT NULL`,
    scope.ownerId, `kitsu:anime:${scope.animeId}`, scope.ownerId, scope.animeId);
  return new Map(rows.map(row => [row.id, row.date]));
}

type Candidate = { unitId: string; expectedRevision: number | null; airDate: string | null };
type Interval = Readonly<{ scope: LocalUnitScope; revision: number; ids: readonly Candidate[];
  hidden: number; excluded: number; partial: boolean; reset?: true }>;

async function resolveGranularInterval(scope: LocalUnitScope, selected: readonly string[], visible: readonly string[],
  database?: ProgressDatabase, now = Date.now(), previewOnly = false, selectionRevision?: number) {
  if (scope.source === "history") throw Error("Marcar hasta aquí no está disponible para unidades históricas.");
  if (selected.length < 1 || selected.length > 2 || new Set(selected).size !== selected.length) throw Error("Seleccioná uno o dos límites distintos.");
  const endpoints = selected.map(granularUuid);
  return runSerializedStorageMutation(async () => {
    const db = database ?? await initDb();
    let result!: Interval;
    let hasPending = false;
    let provisional: GranularRow[] = [];
    await db.withTransactionAsync(async () => {
      const { revision } = await state(db, scope.ownerId);
      const q = selection(scope, {});
      const targets = await db.getAllAsync<Row>(`SELECT u.*, ${q.editorialNumber} AS editorialNumber,(${q.rangeEligible}) AS rangeEligible ${q.from}
        AND u.id IN (SELECT value FROM json_each(?)) ORDER BY ${q.order}`, ...q.values, JSON.stringify(endpoints));
      if (targets.length !== endpoints.length || targets.some(row => row.retired || !row.rangeEligible)) {
        throw Error("Extremo no elegible.");
      }
      const lower = targets.length === 2 ? targets[0] : null;
      const upper = targets[targets.length - 1];
      if (lower && scope.source === "manual" && lower.group_id !== upper.group_id) throw Error("Seleccioná unidades del mismo grupo.");
      const rangeScope = lower && scope.source === "manual" ? {...scope,group:lower.group_id} : scope;
      const range = selection(rangeScope, {});
      const tuple = scope.source === "kitsu" ? [q.editorialNumber,"u.id"] : ["u.sort_kind","u.sort_group","u.sort_whole","u.sort_fraction","u.id"];
      const valuesFor = (row: Row): SqlValue[] => scope.source === "kitsu" ? [row.editorialNumber,row.id] :
        [row.sort_kind,row.sort_group,row.sort_whole,row.sort_fraction,row.id];
      const compare = (operator: ">=" | "<=") => `AND (${tuple.join(",")})${operator}(${tuple.map(()=>"?").join(",")})`;
      const boundary = `${compare("<=")} ${lower?compare(">="):""}`;
      const args = [...range.values,...valuesFor(upper),...(lower?valuesFor(lower):[])];
      if (selectionRevision !== undefined) {
        if (revision !== selectionRevision) throw Error("Cambió el inventario. Volvé a seleccionar los límites.");
        provisional = await db.getAllAsync<GranularRow>(
          `SELECT u.*,d.marked,d.consumed_on,d.revision,d.updated_at ${range.chapterFields} ${range.from} ${boundary}
            AND u.retired=0 AND (${range.rangeEligible}) ORDER BY ${range.order}`, ...args);
        return;
      }
      if (previewOnly) {
        const pending = await db.getFirstAsync<{found:number}>(`SELECT 1 AS found ${range.from} ${boundary}
          AND u.retired=0 AND (${range.rangeEligible}) AND COALESCE(d.marked,0)=0 LIMIT 1`,...args);
        result = {scope:rangeScope,revision,ids:[],hidden:0,excluded:0,partial:false};
        hasPending = !!pending;
        return;
      }
      const rows = await db.getAllAsync<{ id: string; marked: number | null; revision: number | null; retired: number; rangeEligible: number }>(
        `SELECT u.id,d.marked,d.revision,u.retired,(${range.rangeEligible}) AS rangeEligible ${range.from} ${boundary} ORDER BY ${range.order}`, ...args);
      const dates = await airDates(db, rangeScope), shown = new Set(visible);
      const ids = rows.filter(row => !row.retired && row.rangeEligible && row.marked !== 1)
        .map(row => ({ unitId: row.id, expectedRevision: row.revision, airDate: dates.get(row.id) ?? null }));
      let partial = scope.source === "kitsu" || scope.source === "mangadex";
      if (scope.source === "tmdb") {
        const cache = await db.getFirstAsync<{ status: string; checked_at: number }>(`SELECT status,checked_at FROM granular_guide_snapshots
          WHERE owner_id=? AND series_id=? AND season=? AND language=?`, scope.ownerId, scope.seriesId, scope.season, scope.language ?? "es-AR");
        partial = !cache || cache.status !== "accredited" || !guideEvidenceCurrent(cache.checked_at, now);
      }
      result = Object.freeze({ scope: Object.freeze({ ...rangeScope }), revision, ids: Object.freeze(ids.map(unit => Object.freeze(unit))),
        hidden: ids.filter(unit => !shown.has(unit.unitId)).length, excluded: rows.length - ids.length, partial });
    });
    return {plan:result,hasPending,provisional};
  });
}

export async function prepareGranularInterval(scope: LocalUnitScope, selected: readonly string[], visible: readonly string[],
  database?: ProgressDatabase, now = Date.now()): Promise<Interval> {
  return (await resolveGranularInterval(scope,selected,visible,database,now)).plan;
}

export async function resolveGranularRangeSelection(scope: LocalUnitScope, endpoints: readonly string[],
  revision: number, database?: ProgressDatabase) {
  if (endpoints.length !== 2) throw Error("Seleccioná dos límites distintos.");
  const {provisional} = await resolveGranularInterval(scope,endpoints,[],database,Date.now(),false,revision);
  return provisional;
}

export async function hasPendingGranularInterval(scope: LocalUnitScope, selected: readonly string[], database?: ProgressDatabase) {
  return (await resolveGranularInterval(scope,selected,[],database,Date.now(),true)).hasPending;
}

export async function prepareGranularReset(scope: LocalUnitScope, visible: readonly string[], database?: ProgressDatabase): Promise<Interval> {
  if (scope.source === "history") throw Error("No se admite el desmarcado histórico global.");
  return runSerializedStorageMutation(async () => {
    const db = database ?? await initDb();
    let plan!: Interval;
    await db.withTransactionAsync(async () => {
      const {revision} = await state(db,scope.ownerId);
      const q = selection(scope,{status:"marked"});
      const rows = await db.getAllAsync<{id:string; revision:number}>(
        `SELECT u.id,d.revision ${q.from} ${scope.source === "mangadex" ? `AND ${mangaDexIdentityKnown}` : ""} ORDER BY ${q.order}`,...q.values);
      const shown = new Set(visible);
      const ids = rows.map(row => Object.freeze({unitId:row.id,expectedRevision:row.revision,airDate:null}));
      plan = Object.freeze({scope:Object.freeze({...scope}),revision,ids:Object.freeze(ids),reset:true,
        hidden:ids.filter(unit=>!shown.has(unit.unitId)).length,excluded:0,partial:false});
    });
    return plan;
  });
}

/** Each call confirms one explicit partition and returns the only revision that can confirm the next. */
export function createGranularIntervalConfirmation(plan: Interval, database?: ProgressDatabase) {
  if (plan.scope.source === "history") throw Error("Marcar hasta aquí no está disponible para unidades históricas.");
  const batches = partitionGranularSelection(plan.ids.map(unit => ({ ...unit })));
  const scope = { ...plan.scope };
  let next = 0, revision = plan.revision, busy = false;
  const status = () => ({ completed: next, pending: batches.length - next,
    confirmedUnits: batches.slice(0, next).reduce((sum, units) => sum + units.length, 0),
    pendingUnits: batches.slice(next).reduce((sum, units) => sum + units.length, 0) });
  let executing = false, used = false;
  async function confirm(index: number, approvedFuture: Iterable<string>, consumedOn: string | null, now = Date.now()) {
    if (busy || index !== next || !batches[index]) throw Error("Confirmación fuera de orden.");
    busy = true;
    try {
      const approved = new Set(approvedFuture);
      const today = localCivilDay(new Date(now));
      await setGranularDecisions(scope.ownerId, revision,
        batches[index].map(({ unitId, expectedRevision }) => ({ unitId, expectedRevision, marked: !plan.reset, consumedOn })),
        database, now, async db => {
          if ((await state(db, scope.ownerId)).revision !== revision) throw Error("La revisión granular cambió.");
          const q = selection(scope, { status: plan.reset ? "marked" : "pending" });
          const eligibility = !plan.reset ? q.rangeEligible : scope.source === "mangadex" ? mangaDexIdentityKnown : "1";
          const result = await db.getFirstAsync<{ total: number }>(`SELECT count(*) AS total ${q.from}
            AND (${eligibility}) AND u.id IN (SELECT value FROM json_each(?))`,
            ...q.values, JSON.stringify(batches[index].map(unit => unit.unitId)));
          if (result?.total !== batches[index].length) throw Error("El conjunto de unidades elegibles cambió.");
          if (plan.reset) return;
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
  }
  return {
    batches: batches.map(batch => batch.map(unit => ({ ...unit }))),
    status,
    confirm(index: number, approved: readonly string[], consumedOn: string | null, now?: number) {
      if(used)throw Error("La autorización global ya fue utilizada.");
      return confirm(index,approved,consumedOn,now);
    },
    async execute(approvedFuture: readonly string[], onProgress: (value: ReturnType<typeof status>) => void | Promise<void> = () => {}) {
      if (executing || used || next !== 0) throw Error("La operación ya fue iniciada.");
      const approved = new Set(approvedFuture);
      const day = localCivilDay(new Date());
      if (!plan.reset && batches.some(batch => batch.some(unit => unit.airDate && unit.airDate > day && !approved.has(unit.unitId)))) {
        throw Error("Confirmá los episodios futuros.");
      }
      executing = true;
      used = true;
      try {
        for (let index = 0; index < batches.length; index++) {
          if (localCivilDay(new Date()) !== day) throw Error("Cambió el día. Revisá la operación.");
          await onProgress(await confirm(index, approved, null));
        }
        return status();
      } finally { executing = false; }
    },
  };
}
