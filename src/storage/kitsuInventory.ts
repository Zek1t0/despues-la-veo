import { editorialOrder, parseEditorialEpisode } from "../core/editorialEpisode";
import { guideEvidenceCurrent, localCivilDay } from "../core/granularCoverage";
import { newGranularUuid } from "../core/granularTracking";
import { progressEligibility } from "../core/personalProgress";
import { kitsuEpisodeScope, type KitsuEpisode, type KitsuEpisodeScope } from "../providers/kitsu/editorialEpisodes";
import { KitsuError } from "../providers/kitsu/errors";
import { KitsuEpisodeContinuationError, type KitsuEpisodeAction, type KitsuEpisodeBlock } from "../providers/kitsu/editorialOperation";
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
type Snapshot = { payload: string; revision: number; status: "partial" | "stale"; checked_at: number };
type Inventory = {
  revision: number | null; evidence: Cache["evidence"] | null; coverage: "unknown" | "partial" | "empty" | "terminal";
  stale: boolean; durable: number; observed: number; conserved: number;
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
  const value: Cache = JSON.parse(row.payload);
  if (value.kind !== "kitsu-episodes") throw Error("Snapshot editorial incompatible.");
  return value;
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
const active = new WeakMap<ProgressDatabase, Map<string, { intent: string; signal: AbortSignal; task: Promise<void> }>>();

export async function downloadKitsuInventory(input: KitsuEpisodeScope, platform: string, intent: "refresh" | "continue",
  signal: AbortSignal, options: { db?: ProgressDatabase; load?: Loader } = {}) {
  const scope = kitsuEpisodeScope(input);
  const db = options.db ?? await initDb();
  cancelled(signal);
  let operations = active.get(db);
  if (!operations) { operations = new Map(); active.set(db, operations); }
  const key = JSON.stringify(address(scope));
  const previous = operations.get(key);
  if (previous && !previous.signal.aborted) {
    if (previous.intent !== intent) throw Error("Ya hay una acción editorial en curso.");
    return new Promise<void>((resolve, reject) => {
      const abort = () => reject(new KitsuError("cancelled"));
      signal.addEventListener("abort", abort, { once: true });
      void previous.task.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
    });
  }
  const load: Loader = options.load ?? ((target, action, caller) => loadKitsuProductEpisodeBlock(target, platform, action, caller));
  const slot = operations;
  const task = (async () => {
    const base = await runSerializedStorageMutation(async () => {
      const classification = await assertOwner(db, scope);
      return { classification, state: await state(db, scope.ownerId), row: await snapshot(db, scope) };
    });
    const old = payload(base.row);
    if (intent === "continue" && (base.row?.status === "stale" || !old?.continuation)) throw Error("La guía requiere reiniciar la descarga.");
    cancelled(signal);
    const verify = async (connection: ProgressWriteDb) => {
      cancelled(signal);
      if (slot.get(key)?.task !== task || JSON.stringify(await assertOwner(connection, scope)) !== JSON.stringify(base.classification) ||
          (await state(connection, scope.ownerId)).revision !== base.state.revision ||
          (await snapshot(connection, scope))?.revision !== base.row?.revision) throw Error("La revisión editorial cambió.");
    };
    let block: KitsuEpisodeBlock;
    try {
      block = await load(scope, intent === "continue" && old?.continuation
        ? { continuation: old.continuation } : { readDeclaredTotal: true }, signal);
    } catch (error) {
      const contradiction = error instanceof KitsuEpisodeContinuationError || error instanceof KitsuError && error.code === "invalid-response";
      if (intent === "continue" && contradiction) await mutation(scope.ownerId, db, async connection => {
        await verify(connection);
        await connection.runAsync(`UPDATE granular_guide_snapshots SET status='stale',revision=revision+1 WHERE ${location}`, ...address(scope));
        await touch(connection, scope.ownerId);
        cancelled(signal);
        return { value: undefined, changed: true };
      });
      throw error;
    }
    if (block.scope.ownerId !== scope.ownerId || block.scope.animeId !== scope.animeId) throw new KitsuError("invalid-response");
    await mutation(scope.ownerId, db, async connection => {
      await verify(connection);
      const episodes = new Map(old?.episodes.map(episode => [episode.reference.externalId, episode]));
      const conflicts = new Set(intent === "continue" ? old?.conflicts : []);
      let changed = false;
      const seen = new Set<string>();
      for (const episode of block.episodes) {
        cancelled(signal);
        const id = episode.reference.externalId;
        if (seen.has(id)) throw new KitsuError("invalid-response");
        seen.add(id);
        const result = await storeEpisode(connection, scope, episode);
        if (result.conflict) { conflicts.add(id); continue; }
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
        observedIds: [...(intent === "continue" ? old?.continuation?.observedIds ?? [] : []), ...seen],
        episodes: [...episodes.values()], conflicts: [...conflicts] };
      const serialized = JSON.stringify(cache);
      if (base.row?.payload !== serialized || base.row.status !== "partial") {
        await connection.runAsync(`INSERT INTO granular_guide_snapshots VALUES(?,?,'',0,?,?,'partial',?,'[]')
          ON CONFLICT(owner_id,series_id,language,season) DO UPDATE SET revision=excluded.revision,
          checked_at=excluded.checked_at,status=excluded.status,payload=excluded.payload`,
          ...address(scope), (base.row?.revision ?? 0) + 1, cache.evidence.checkedAt, serialized);
        changed = true;
      }
      if (changed) await touch(connection, scope.ownerId);
      cancelled(signal);
      return { value: undefined, changed };
    });
  })().finally(() => { if (slot.get(key)?.task === task) slot.delete(key); });
  slot.set(key, { intent, signal, task });
  return task;
}

export async function readKitsuInventory(input: KitsuEpisodeScope, database?: ProgressDatabase, now = Date.now()): Promise<Inventory> {
  const scope = kitsuEpisodeScope(input);
  const db = database ?? await initDb();
  return runSerializedStorageMutation(async () => {
    let result!: Inventory;
    await db.withTransactionAsync(async () => {
      await assertOwner(db, scope);
      const row = await snapshot(db, scope), cache = payload(row);
      const today = localCivilDay(new Date(now));
      const stale = !!row && (row.status === "stale" || !guideEvidenceCurrent(row.checked_at, now));
      const observedIds = new Set(cache?.observedIds ?? []);
      const dates = cache?.episodes.map(episode => {
        const id = episode.reference.externalId;
        const observed = observedIds.has(id);
        const date = hasFreshAirDate(episode, observed, stale, now) ? episode.airDate?.date ?? null : null;
        return { id, observed, date, retained: date === null ? (episode.airDate ?? episode.lastKnownAirDate)?.date ?? null : null };
      }) ?? [];
      const counts = await db.getFirstAsync<{ durable: number; observed: number; past: number; today: number; future: number;
        retainedPast: number; retainedToday: number; retainedFuture: number; next: string | null }>(`
        WITH episodes AS (
          SELECT json_extract(e.value,'$.date') AS date, json_extract(e.value,'$.id') AS external_id,
            json_extract(e.value,'$.observed') AS observed, json_extract(e.value,'$.retained') AS retained
          FROM json_each(?) e
        )
        SELECT count(*) AS durable, COALESCE(sum(observed),0) AS observed,
          COALESCE(sum(date<?),0) AS past, COALESCE(sum(date=?),0) AS today,
          COALESCE(sum(date>?),0) AS future, min(CASE WHEN date>? THEN date END) AS next,
          COALESCE(sum(retained<?),0) AS retainedPast, COALESCE(sum(retained=?),0) AS retainedToday,
          COALESCE(sum(retained>?),0) AS retainedFuture
        FROM granular_unit_references r JOIN granular_units u ON u.owner_id=r.owner_id AND u.id=r.entity_id
        LEFT JOIN episodes e ON e.external_id=r.external_id
        WHERE r.owner_id=? AND r.provider='kitsu' AND r.parent_namespace='anime' AND r.parent_id=? AND r.namespace='episode'
          AND json_extract(u.coordinate,'$.kind')='episode'`,
        JSON.stringify(dates), today, today, today, today, today, today, today, scope.ownerId, scope.animeId);
      const { durable, observed, past, today: currentDay, future, next, retainedPast, retainedToday, retainedFuture } = counts!;
      const evidence = cache?.evidence ?? null;
      const coverage = !evidence ? "unknown" : evidence.traversal === "partial" || cache!.conflicts.length ||
        (evidence.relationshipCount !== null && evidence.relationshipCount !== evidence.observedCount) ? "partial" :
        evidence.observedCount === 0 ? "empty" : "terminal";
      result = { revision: row?.revision ?? null, evidence, coverage, stale, durable, observed, conserved: durable - observed,
        past, currentDay, future, retainedDates: { past: retainedPast, currentDay: retainedToday, future: retainedFuture },
        unknown: observed - past - currentDay - future, next, continuation: row?.status === "partial" ? cache?.continuation ?? null : null,
        conflicts: cache?.conflicts ?? [] };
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
    const row = await snapshot(db, scope);
    const cache = payload(row);
    const episode = cache?.episodes.find(value => value.reference.externalId === ref.external_id);
    const date = episode?.airDate ?? episode?.lastKnownAirDate;
    if (!episode || !date || !row) return null;
    const stale = row.status === "stale" || !guideEvidenceCurrent(row.checked_at, now);
    const observed = !!episode.airDate && hasFreshAirDate(episode, !!cache?.observedIds?.includes(ref.external_id), stale, now);
    return { date, status: observed ? "observed" as const : "retained" as const };
  });
}
