import { editorialOrder, parseEditorialEpisode } from "../core/editorialEpisode";
import { granularTimer } from "../core/granularPerformance";
import { GUIDE_VALIDITY_MS, guideEvidenceCurrent, localCivilDay } from "../core/granularCoverage";
import { newGranularUuid } from "../core/granularTracking";
import { progressEligibility } from "../core/personalProgress";
import { kitsuEpisodeScope, type KitsuEpisode, type KitsuEpisodeScope } from "../providers/kitsu/editorialEpisodes";
import { KitsuError } from "../providers/kitsu/errors";
import { KITSU_EDITORIAL_POLICY, KITSU_EDITORIAL_SESSION_POLICY, KitsuEpisodeContinuationError,
  type KitsuEpisodeAction, type KitsuEpisodeBlock } from "../providers/kitsu/editorialOperation";
import { loadKitsuProductEpisodeBlock } from "../providers/kitsu/product";
import { initDb } from "./db";
import { attachReference, mutation, resolveIdentity, state, touch } from "./granularRepo";
import { getProgressClassificationWithDb, type ProgressDatabase, type ProgressWriteDb } from "./personalProgressRepo";
import { runSerializedStorageMutation } from "./storageMutationQueue";

type CachedEpisode = KitsuEpisode & {
  observedAt?: number;
  lastKnownAirDate?: NonNullable<KitsuEpisode["airDate"]>;
};

const hasFreshAirDate = (episode: CachedEpisode, observed: boolean, stale: boolean, now: number) =>
  observed && !stale && episode.observedAt !== undefined && guideEvidenceCurrent(episode.observedAt, now);

type Cache = {
  kind: "kitsu-episodes";
  evidence: Omit<KitsuEpisodeBlock["evidence"], "declaredTotal"> & { declaredTotal: number | null };
  continuation: KitsuEpisodeBlock["continuation"];
  observedIds: readonly string[];
  episodes: readonly CachedEpisode[];
  conflicts: readonly string[];
};
type SnapshotHeader = { revision: number; status: "partial" | "stale"; checked_at: number };
type Snapshot = SnapshotHeader & { payload: string };
type Inventory = {
  revision: number | null; nextEvidenceChange: number | null; evidence: Cache["evidence"] | null; coverage: "unknown" | "partial" | "empty" | "terminal";
  stale: boolean; durable: number; marked: number; observed: number; conserved: number;
  past: number; currentDay: number; future: number; unknown: number; next: string | null;
  retainedDates: Readonly<{ past: number; currentDay: number; future: number }>;
  continuation: Cache["continuation"]; conflicts: readonly string[];
};
export const kitsuSeriesKey = (animeId: string) => `kitsu:anime:${animeId}`;
const address = (scope: KitsuEpisodeScope) => [scope.ownerId, kitsuSeriesKey(scope.animeId)] as const;
const location = "owner_id=? AND series_id=? AND language='' AND season=0";
const cancelled = (signal: AbortSignal) => { if (signal.aborted) throw new KitsuError("cancelled"); };

async function snapshot(db: ProgressWriteDb, scope: KitsuEpisodeScope) {
  return db.getFirstAsync<Snapshot>(`SELECT payload,revision,status,checked_at FROM granular_guide_snapshots WHERE ${location}`, ...address(scope));
}
function payload(row: Snapshot | null): Cache | null {
  if (!row) return null;
  const decoded = granularTimer("kitsu.snapshot.decode");
  const value: Cache = JSON.parse(row.payload);
  decoded?.({ codeUnits: row.payload.length });
  if (value.kind !== "kitsu-episodes") throw Error("Snapshot editorial incompatible.");
  return value;
}
type ReadProjection = {
  key: string;
  header: SnapshotHeader | null;
  cache: Cache | null;
  byId: Map<string, CachedEpisode>;
  observed: Set<string>;
  dates?: { now: number; validUntil: number; stale: boolean; json: string };
  summary?: { ownerRevision: number; day: string; now: number; validUntil: number; value: Inventory };
};
// Retain one parsed snapshot per connection. Every reuse verifies the persisted
// header, including when an import invalidates or deletes the snapshot.
const readProjections = new WeakMap<ProgressWriteDb, ReadProjection>();

async function readProjection(db: ProgressWriteDb, scope: KitsuEpisodeScope) {
  const header = await db.getFirstAsync<SnapshotHeader>(
    `SELECT revision,status,checked_at FROM granular_guide_snapshots WHERE ${location}`, ...address(scope));
  const key = JSON.stringify(address(scope));
  const previous = readProjections.get(db);
  if (previous?.key === key && previous.header?.revision === header?.revision &&
      previous.header?.status === header?.status && previous.header?.checked_at === header?.checked_at) return previous;
  const cache = header ? payload(await snapshot(db, scope)) : null;
  const indexed = granularTimer("kitsu.snapshot.index");
  const projection: ReadProjection = { key, header, cache,
    byId: new Map(cache?.episodes.map(episode => [episode.reference.externalId, episode])),
    observed: new Set(cache?.observedIds ?? []) };
  indexed?.({ episodes: projection.byId.size });
  readProjections.set(db, projection);
  return projection;
}

async function assertOwner(db: ProgressWriteDb, scope: KitsuEpisodeScope) {
  const classification = await getProgressClassificationWithDb(db, scope.ownerId);
  if (classification.medium !== "audiovisual" || classification.contentFamily !== "anime" ||
      progressEligibility(classification) === "none" || !await db.getFirstAsync(`SELECT 1 FROM media_provider_references
        WHERE saved_title_id=? AND provider='kitsu' AND resource_namespace='anime' AND external_id=?`, scope.ownerId, scope.animeId)) {
    throw Error("El título no conserva el ámbito Kitsu solicitado.");
  }
  return classification;
}

async function storeEpisode(db: ProgressWriteDb, scope: KitsuEpisodeScope, episode: KitsuEpisode) {
  const { reference } = episode;
  if (reference.provider !== "kitsu" || reference.parentNamespace !== "anime" || reference.parentId !== scope.animeId ||
      reference.namespace !== "episode" || !/^[1-9][0-9]*$/.test(reference.externalId)) throw new KitsuError("invalid-response");
  const existing = await db.getFirstAsync<{ entity_id: string; coordinate: string; owner_id: string }>(`SELECT r.entity_id,u.coordinate,r.owner_id
    FROM granular_unit_references r JOIN granular_units u ON u.owner_id=r.owner_id AND u.id=r.entity_id
    WHERE r.provider='kitsu' AND r.parent_namespace='anime' AND r.parent_id=? AND r.namespace='episode' AND r.external_id=?`,
    scope.animeId, reference.externalId);
  if (existing && (existing.owner_id !== scope.ownerId || JSON.parse(existing.coordinate).kind !== "episode")) {
    return { conflict: true, changed: false };
  }
  const identity = await resolveIdentity(db, "unit", { ownerId: scope.ownerId, id: existing?.entity_id ?? newGranularUuid(), reference });
  const coordinate = parseEditorialEpisode({ kind: "episode", number: episode.number,
    relativeNumber: episode.relativeNumber, seasonNumber: episode.seasonNumber });
  const title = episode.title ?? episode.titles[0]?.title;
  const label = title ? [...title.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\uD800-\uDFFF]/gu, " ")].slice(0, 120).join("").trim() || null : null;
  const write = await db.runAsync(`INSERT INTO granular_units VALUES(?,?,NULL,?,?,?,?,?,?,0)
    ON CONFLICT(id) DO UPDATE SET coordinate=excluded.coordinate,label=COALESCE(excluded.label,granular_units.label)
    WHERE coordinate<>excluded.coordinate OR (excluded.label IS NOT NULL AND label IS NOT excluded.label)`,
    identity.id, scope.ownerId, JSON.stringify(coordinate), label, ...editorialOrder);
  await attachReference(db, "unit", scope.ownerId, identity.id, identity.attach);
  return { conflict: false, changed: !!write.changes };
}

type Loader = (scope: KitsuEpisodeScope, action: KitsuEpisodeAction, signal: AbortSignal) => Promise<KitsuEpisodeBlock>;
type DownloadProgress = { records: number; total: number | null };
export type DownloadResult = { stop: "terminal" | "partial" | "limit" | "cancelled"; committed: DownloadProgress | null };
export class KitsuInventoryRestartRequired extends KitsuError {
  constructor() { super("invalid-response"); }
}
type SessionTiming = { now: () => number; setTimer: typeof setTimeout; clearTimer: typeof clearTimeout };
const active = new WeakMap<ProgressDatabase, Map<string, { intent: string; continuous: boolean; task: Promise<DownloadResult> }>>();

export async function downloadKitsuInventory(input: KitsuEpisodeScope, platform: string, intent: "refresh" | "continue",
  caller: AbortSignal, options: { db?: ProgressDatabase; load?: Loader; continuous?: boolean;
    onProgress?: (progress: DownloadProgress) => void; timing?: SessionTiming } = {}): Promise<DownloadResult> {
  const scope = kitsuEpisodeScope(input);
  const db = options.db ?? await initDb();
  cancelled(caller);
  const continuous = options.continuous === true;
  let operations = active.get(db);
  if (!operations) { operations = new Map(); active.set(db, operations); }
  const key = JSON.stringify(address(scope));
  const previous = operations.get(key);
  if (previous) {
    if (previous.intent !== intent || previous.continuous !== continuous) throw Error("Ya hay una acción editorial en curso.");
    return new Promise<DownloadResult>((resolve, reject) => {
      const abort = () => reject(new KitsuError("cancelled"));
      caller.addEventListener("abort", abort, { once: true });
      void previous.task.then(resolve, reject).finally(() => caller.removeEventListener("abort", abort));
    });
  }
  const load: Loader = options.load ?? ((target, action, caller) => loadKitsuProductEpisodeBlock(target, platform, action, caller));
  const slot = operations;
  const { now, setTimer, clearTimer } = options.timing ?? { now: Date.now, setTimer: setTimeout, clearTimer: clearTimeout };
  const deadline = now() + KITSU_EDITORIAL_SESSION_POLICY.durationMs;
  const controller = new AbortController();
  const signal = controller.signal;
  const abort = () => controller.abort();
  caller.addEventListener("abort", abort, { once: true });
  const timer = continuous ? setTimer(abort, Math.max(0, deadline - now())) : undefined;
  let usedGets = 0;
  let blockStartGets = 0;
  const session = continuous ? {
    beforeGet: () => {
      if (now() >= deadline) controller.abort();
      cancelled(signal);
      if (usedGets >= KITSU_EDITORIAL_SESSION_POLICY.getBudget ||
          usedGets - blockStartGets >= KITSU_EDITORIAL_POLICY.getBudget) throw new KitsuError("invalid-request");
      usedGets++;
    },
    canWait: (ms: number) => now() + ms < deadline,
  } : undefined;
  let committed: DownloadProgress | null = null;
  const task = (async () => {
    let base = await runSerializedStorageMutation(async () => {
      const classification = await assertOwner(db, scope);
      return { classification, state: await state(db, scope.ownerId), row: await snapshot(db, scope) };
    });
    let blockIntent = intent;
    for (;;) {
      if (continuous && (now() >= deadline ||
          usedGets + KITSU_EDITORIAL_POLICY.getBudget > KITSU_EDITORIAL_SESSION_POLICY.getBudget)) {
        return { stop: "limit", committed } as const;
      }
      const old = payload(base.row);
      if (blockIntent === "continue" && (base.row?.status === "stale" || !old?.continuation)) throw new KitsuInventoryRestartRequired();
      cancelled(signal);
      const verify = async (connection: ProgressWriteDb) => {
        cancelled(signal);
        if (slot.get(key)?.task !== task || JSON.stringify(await assertOwner(connection, scope)) !== JSON.stringify(base.classification) ||
            (await state(connection, scope.ownerId)).revision !== base.state.revision ||
            (await connection.getFirstAsync<SnapshotHeader>(
              `SELECT revision,status,checked_at FROM granular_guide_snapshots WHERE ${location}`, ...address(scope)))?.revision !==
              base.row?.revision) throw Error("La revisión editorial cambió.");
      };
      // Recheck the committed revision before starting the next network block.
      if (committed) await runSerializedStorageMutation(() => verify(db));
      blockStartGets = usedGets;
      let block: KitsuEpisodeBlock;
      try {
        block = await load(scope, blockIntent === "continue" && old?.continuation
          ? { continuation: old.continuation, session } : { readDeclaredTotal: true, session }, signal);
      } catch (error) {
        const contradiction = error instanceof KitsuEpisodeContinuationError || error instanceof KitsuError && error.code === "invalid-response";
        if (blockIntent === "continue" && contradiction) await mutation(scope.ownerId, db, async connection => {
          await verify(connection);
          await connection.runAsync(`UPDATE granular_guide_snapshots SET status='stale',revision=revision+1 WHERE ${location}`, ...address(scope));
          await touch(connection, scope.ownerId);
          cancelled(signal);
          return { value: undefined, changed: true };
        });
        if (blockIntent === "continue" && contradiction) throw new KitsuInventoryRestartRequired();
        throw error;
      }
      if (block.scope.ownerId !== scope.ownerId || block.scope.animeId !== scope.animeId) throw new KitsuError("invalid-response");
      base = await mutation(scope.ownerId, db, async connection => {
        await verify(connection);
        const episodes = new Map(old?.episodes.map(episode => [episode.reference.externalId, episode]));
        const conflicts = new Set(blockIntent === "continue" ? old?.conflicts : []);
        let changed = false;
        const seen = new Set<string>();
        for (const episode of block.episodes) {
          cancelled(signal);
          const id = episode.reference.externalId;
          if (seen.has(id)) throw new KitsuError("invalid-response");
          seen.add(id);
          const result = await storeEpisode(connection, scope, episode);
          if (result.conflict) conflicts.add(id);
          const previous = episodes.get(id);
          const lastKnownAirDate = previous?.airDate ?? previous?.lastKnownAirDate;
          episodes.set(id, { ...episode,
            observedAt: block.evidence.checkedAt,
            title: episode.title ?? previous?.title ?? null,
            titles: episode.titles.length ? episode.titles : previous?.titles ?? [],
            synopsis: episode.synopsis ?? previous?.synopsis ?? null,
            thumbnail: episode.thumbnail ?? previous?.thumbnail ?? null,
            durationMinutes: episode.durationMinutes ?? previous?.durationMinutes ?? null,
            ...(!episode.airDate && lastKnownAirDate ? { lastKnownAirDate } : {}),
          });
          changed ||= result.changed;
        }
        const cache: Cache = { kind: "kitsu-episodes", evidence: { ...block.evidence,
          declaredTotal: block.evidence.declaredTotal === undefined ? old?.evidence.declaredTotal ?? null : block.evidence.declaredTotal },
          continuation: block.continuation,
          observedIds: [...(blockIntent === "continue" ? old?.continuation?.observedIds ?? [] : []), ...seen],
          episodes: [...episodes.values()], conflicts: [...conflicts] };
        const serialized = JSON.stringify(cache);
        let stored = base.row;
        if (base.row?.payload !== serialized || base.row.status !== "partial") {
          stored = { revision: (base.row?.revision ?? 0) + 1, checked_at: cache.evidence.checkedAt,
            status: "partial", payload: serialized };
          await connection.runAsync(`INSERT INTO granular_guide_snapshots VALUES(?,?,'',0,?,?,'partial',?,'[]')
            ON CONFLICT(owner_id,series_id,language,season) DO UPDATE SET revision=excluded.revision,
            checked_at=excluded.checked_at,status=excluded.status,payload=excluded.payload`,
            ...address(scope), stored.revision, stored.checked_at, serialized);
          changed = true;
        }
        if (changed) await touch(connection, scope.ownerId);
        cancelled(signal);
        return { value: { classification: base.classification, state: await state(connection, scope.ownerId),
          row: stored }, changed };
      });
      committed = { records: block.evidence.observedCount, total: block.evidence.relationshipCount };
      options.onProgress?.(committed);
      if (!block.continuation) return { stop: "terminal", committed } as const;
      if (!continuous) return { stop: "partial", committed } as const;
      blockIntent = "continue";
    }
  })().catch(error => {
    if (continuous && signal.aborted && error instanceof KitsuError && error.code === "cancelled") {
      return { stop: caller.aborted ? "cancelled" : "limit", committed } as const;
    }
    throw error;
  }).finally(() => {
    if (timer !== undefined) clearTimer(timer);
    caller.removeEventListener("abort", abort);
    if (slot.get(key)?.task === task) slot.delete(key);
  });
  slot.set(key, { intent, continuous, task });
  return task;
}

export async function readKitsuInventory(input: KitsuEpisodeScope, database?: ProgressDatabase, now = Date.now()): Promise<Inventory> {
  const scope = kitsuEpisodeScope(input);
  const db = database ?? await initDb();
  return runSerializedStorageMutation(async () => {
    let result!: Inventory;
    await db.withTransactionAsync(async () => {
      await assertOwner(db, scope);
      const projection = await readProjection(db, scope);
      const { header: row, cache, observed: observedIds, summary } = projection;
      const today = localCivilDay(new Date(now));
      const ownerRevision = (await state(db, scope.ownerId)).revision;
      if (summary?.ownerRevision === ownerRevision && summary.day === today && now >= summary.now && now < summary.validUntil) {
        result = summary.value;
        return;
      }
      const stale = !!row && (row.status === "stale" || !guideEvidenceCurrent(row.checked_at, now));
      let dates = projection.dates;
      if (!dates || dates.stale !== stale || now < dates.now || now >= dates.validUntil) {
        let validUntil = Infinity;
        const trackFreshness = (checked: number) => {
          if (checked > now) validUntil = Math.min(validUntil, checked);
          else if (guideEvidenceCurrent(checked, now)) validUntil = Math.min(validUntil, checked + GUIDE_VALIDITY_MS);
        };
        if (row && row.status !== "stale") trackFreshness(row.checked_at);
        const entries = cache?.episodes.map(episode => {
          const id = episode.reference.externalId;
          const observed = observedIds.has(id);
          if (observed && episode.observedAt !== undefined && !stale) trackFreshness(episode.observedAt);
          const date = hasFreshAirDate(episode, observed, stale, now) ? episode.airDate?.date ?? null : null;
          return { id, observed, date, retained: date === null ? (episode.airDate ?? episode.lastKnownAirDate)?.date ?? null : null };
        }) ?? [];
        const encoded = granularTimer("kitsu.dates.encode");
        dates = projection.dates = { now, validUntil, stale, json: JSON.stringify(entries) };
        encoded?.({ codeUnits: dates.json.length });
      }
      const { validUntil } = dates;
      const counts = await db.getFirstAsync<{ durable: number; marked: number; observed: number; past: number; today: number; future: number;
        retainedPast: number; retainedToday: number; retainedFuture: number; next: string | null }>(`
        WITH episodes AS MATERIALIZED (
          SELECT json_extract(e.value,'$.date') AS date, json_extract(e.value,'$.id') AS external_id,
            json_extract(e.value,'$.observed') AS observed, json_extract(e.value,'$.retained') AS retained
          FROM json_each(?) e
        ), personal AS (
          SELECT count(*) AS durable, COALESCE(sum(d.marked=1 AND u.retired=0),0) AS marked
          FROM granular_unit_references r JOIN granular_units u ON u.owner_id=r.owner_id AND u.id=r.entity_id
          LEFT JOIN granular_decisions d ON d.owner_id=u.owner_id AND d.unit_id=u.id
          WHERE r.owner_id=? AND r.provider='kitsu' AND r.parent_namespace='anime' AND r.parent_id=? AND r.namespace='episode'
            AND json_extract(u.coordinate,'$.kind')='episode'
        ), editorial AS (
        SELECT COALESCE(sum(observed),0) AS observed,
          COALESCE(sum(date<?),0) AS past, COALESCE(sum(date=?),0) AS today,
          COALESCE(sum(date>?),0) AS future, min(CASE WHEN date>? THEN date END) AS next,
          COALESCE(sum(retained<?),0) AS retainedPast, COALESCE(sum(retained=?),0) AS retainedToday,
          COALESCE(sum(retained>?),0) AS retainedFuture
        FROM episodes e CROSS JOIN granular_unit_references r
        JOIN granular_units u ON u.owner_id=r.owner_id AND u.id=r.entity_id
        WHERE r.owner_id=? AND r.provider='kitsu' AND r.parent_namespace='anime' AND r.parent_id=? AND r.namespace='episode'
          AND r.external_id=e.external_id AND json_extract(u.coordinate,'$.kind')='episode'
        )
        SELECT * FROM personal CROSS JOIN editorial`,
        dates.json, scope.ownerId, scope.animeId,
        today, today, today, today, today, today, today, scope.ownerId, scope.animeId);
      const { durable, marked, observed, past, today: currentDay, future, next, retainedPast, retainedToday, retainedFuture } = counts!;
      const evidence = cache?.evidence ?? null;
      const coverage = !evidence ? "unknown" : evidence.traversal === "partial" || cache!.conflicts.length ||
        (evidence.relationshipCount !== null && evidence.relationshipCount !== evidence.observedCount) ? "partial" :
        evidence.observedCount === 0 ? "empty" : "terminal";
      result = { revision: row?.revision ?? null, nextEvidenceChange: Number.isFinite(validUntil) ? validUntil : null, evidence, coverage, stale, durable, marked, observed, conserved: durable - observed,
        past, currentDay, future, retainedDates: { past: retainedPast, currentDay: retainedToday, future: retainedFuture },
        unknown: observed - past - currentDay - future, next, continuation: row?.status === "partial" ? cache?.continuation ?? null : null,
        conflicts: cache?.conflicts ?? [] };
      projection.summary = { ownerRevision, day: today, now, validUntil, value: result };
    });
    return result!;
  });
}

export async function readKitsuEpisodeAirDate(input: KitsuEpisodeScope, unitId: string, database?: ProgressDatabase, now = Date.now()) {
  const scope = kitsuEpisodeScope(input);
  const db = database ?? await initDb();
  return runSerializedStorageMutation(async () => {
    await assertOwner(db, scope);
    const ref = await db.getFirstAsync<{ external_id: string }>(`SELECT r.external_id FROM granular_unit_references r
      JOIN granular_units u ON u.owner_id=r.owner_id AND u.id=r.entity_id
      WHERE r.owner_id=? AND r.provider='kitsu' AND r.parent_namespace='anime' AND r.parent_id=?
        AND r.namespace='episode' AND u.id=? AND json_extract(u.coordinate,'$.kind')='episode'`, scope.ownerId, scope.animeId, unitId);
    if (!ref) return null;
    const { header: row, byId, observed: observedIds } = await readProjection(db, scope);
    const episode = byId.get(ref.external_id);
    const date = episode?.airDate ?? episode?.lastKnownAirDate;
    if (!episode || !date || !row) return null;
    const stale = row.status === "stale" || !guideEvidenceCurrent(row.checked_at, now);
    const observed = !!episode.airDate && hasFreshAirDate(episode, observedIds.has(ref.external_id), stale, now);
    return { date, status: observed ? "observed" as const : "retained" as const };
  });
}

export async function readKitsuWindowWithDb(db: ProgressWriteDb, scope: KitsuEpisodeScope, ids: readonly string[], now = Date.now()) {
  if (!ids.length) return new Map<string, { episode: CachedEpisode; date: string | null; retained: boolean }>();
  if (ids.length > 500) throw Error("Ventana editorial demasiado grande.");
  const { header: row, byId: episodes, observed } = await readProjection(db, scope);
  const links = await db.getAllAsync<{ entity_id: string; external_id: string }>(`SELECT r.entity_id,r.external_id
    FROM granular_unit_references r JOIN granular_units u ON u.owner_id=r.owner_id AND u.id=r.entity_id
    WHERE r.owner_id=? AND r.provider='kitsu' AND r.parent_namespace='anime' AND r.parent_id=? AND r.namespace='episode'
      AND json_extract(u.coordinate,'$.kind')='episode' AND u.id IN (SELECT value FROM json_each(?))`,
    scope.ownerId, scope.animeId, JSON.stringify(ids));
  const stale = !row || row.status === "stale" || !guideEvidenceCurrent(row.checked_at, now);
  return new Map(links.flatMap(({ entity_id, external_id }) => {
    const episode = episodes.get(external_id);
    if (!episode) return [];
    const date = (episode.airDate ?? episode.lastKnownAirDate)?.date ?? null;
    return [[entity_id, { episode, date, retained: !!date && (!episode.airDate || !hasFreshAirDate(episode, observed.has(external_id), stale, now)) }] as const];
  }));
}

export async function readKitsuWindow(scope: KitsuEpisodeScope, ids: readonly string[], database?: ProgressDatabase, now = Date.now()) {
  return runSerializedStorageMutation(async () => readKitsuWindowWithDb(database ?? await initDb(), scope, ids, now));
}
