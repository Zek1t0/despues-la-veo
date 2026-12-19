import { chapterEditorialOrder, isEditorialChapter, isMangaDexChapterReference, mangaDexGuideKey,
  parseEditorialChapter, supportsEditorialChapters, type EditorialChapter } from "../core/editorialChapter";
import { newGranularUuid } from "../core/granularTracking";
import type { MangaDexInventory } from "../providers/mangadex/editorialChapters";
import { mangaDexUuid, MANGADEX_FEED_LIMIT, type MangaDexPublicationReference, type MangaDexPublication,
  type MangaDexFeedScope } from "../providers/mangadex/editorialChapters";
import { MangaDexError } from "../providers/mangadex/errors";
import type { prepareMangaDexLink } from "../providers/mangadex/linking";
import { attachReference, mutation, state, touch } from "./granularRepo";
import { getProgressClassificationWithDb, type ProgressDatabase, type ProgressReadDb } from "./personalProgressRepo";
import { attachProviderReferenceWithDb, listProviderReferencesForSavedTitleWithDb } from "./savedTitleStorage";
import { initDb } from "./db";
import { runSerializedStorageMutation } from "./storageMutationQueue";
import { metadataText } from "../core/metadataValidation";
import { writeGranularSource } from "./granularLocalNavigation";

type Scope = Readonly<{ ownerId: string; mangaId: string }>;
const scopeParams = ({ ownerId, mangaId }: Scope) => [ownerId, mangaId] as const;
const scopeSql = "r.owner_id=? AND r.provider='mangadex' AND r.parent_namespace='manga' AND r.parent_id=? AND r.namespace='chapter'";

async function assertScope(db: ProgressReadDb, scope: Scope) {
  mangaDexUuid(scope.mangaId, "invalid-request");
  const classification = await getProgressClassificationWithDb(db, scope.ownerId);
  if (!supportsEditorialChapters(classification) ||
      !await db.getFirstAsync(`SELECT 1 FROM media_provider_references
        WHERE saved_title_id=? AND provider='mangadex' AND resource_namespace='manga' AND external_id=?`, ...scopeParams(scope))) {
    throw Error("El título no conserva el ámbito MangaDex solicitado.");
  }
}

export function confirmMangaDexWorkLink(ownerId: string, candidate: ReturnType<typeof prepareMangaDexLink>, confirmed: boolean,
  db?: ProgressDatabase) {
  return mutation(ownerId, db, async connection => {
    const refs = await listProviderReferencesForSavedTitleWithDb(connection, ownerId);
    const mangaUpdates = refs.filter(ref => ref.provider === "mangaupdates" && ref.resourceNamespace === "series");
    if (mangaUpdates.length !== 1 || !supportsEditorialChapters(await getProgressClassificationWithDb(connection, ownerId))) {
      throw Error("El título no conserva una referencia MangaUpdates inequívoca.");
    }
    const reference = candidate.confirm(confirmed, { ownerId, reference: mangaUpdates[0] });
    const existing = refs.filter(ref => ref.provider === "mangadex" && ref.resourceNamespace === "manga");
    if (existing.some(ref => ref.externalId !== reference.externalId)) throw Error("El título ya tiene otro vínculo MangaDex.");
    if (existing.length) return { changed: false, value: reference };
    await attachProviderReferenceWithDb(connection, reference, ownerId);
    await writeGranularSource(ownerId, { source: `mangadex:${reference.externalId}`, season: 0 }, connection);
    await touch(connection, ownerId);
    return { changed: true, value: reference };
  });
}

type StoredChapter = { id: string; editorial: EditorialChapter; retired: boolean; members: string[] };
async function readMembers(db: ProgressReadDb, scope: Scope) {
  const rows = await db.getAllAsync<{ id: string; coordinate: string; retired: number; external_id: string }>(
    `SELECT u.id,u.coordinate,u.retired,r.external_id FROM granular_unit_references r
    JOIN granular_units u ON u.owner_id=r.owner_id AND u.id=r.entity_id WHERE ${scopeSql} ORDER BY u.id,r.external_id`, ...scopeParams(scope));
  const chapters = new Map<string, StoredChapter>();
  const memberships = new Map<string, string>();
  for (const row of rows) {
    memberships.set(row.external_id, row.id);
    const coordinate: unknown = JSON.parse(row.coordinate);
    if (!isEditorialChapter(coordinate)) continue;
    const chapter = chapters.get(row.id) ?? {
      id: row.id, editorial: parseEditorialChapter(coordinate), retired: row.retired === 1, members: [],
    };
    chapter.members.push(row.external_id);
    chapters.set(row.id, chapter);
  }
  return { chapters, memberships };
}

export async function readMangaDexChapters(db: ProgressReadDb, scope: Scope) {
  await assertScope(db, scope);
  return [...(await readMembers(db, scope)).chapters.values()];
}

type Feed = { offset: number | null; memberUnits: [string, string][]; seen: string[];
  publications: MangaDexPublication[] };
type FeedPayload = { kind: string; feed?: Feed };
export const MANGADEX_FEED_MAX_ROWS = 400;
export function checkMangaDexCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw new MangaDexError("cancelled");
}

/** Commits one observed aggregate. Local decisions and existing references are append-only here. */
export function commitMangaDexInventory(scope: Scope, inventory: MangaDexInventory, expectedRevision: number, db?: ProgressDatabase,
  download?: { signal: AbortSignal }) {
  return mutation(scope.ownerId, db, async connection => {
    checkMangaDexCancelled(download?.signal);
    await assertScope(connection, scope);
    const current = await state(connection, scope.ownerId);
    if (inventory.mangaId !== scope.mangaId || current.revision !== expectedRevision) {
      throw Error("La obra o revisión MangaDex cambió.");
    }
    const { chapters, memberships } = await readMembers(connection, scope);
    const key = mangaDexGuideKey(scope.mangaId);
    const snapshot = await connection.getFirstAsync<{ payload: string; issues: string; status: string }>(
      "SELECT payload,issues,status FROM granular_guide_snapshots WHERE owner_id=? AND series_id=? AND language='' AND season=0",
      scope.ownerId, key);
    const previous = snapshot ? JSON.parse(snapshot.payload) as { conflictSets?: string[][] } : null;
    // Older snapshots only recorded a flat set, so keep its members together until all can be verified.
    const pending: string[][] = previous?.conflictSets ?? (snapshot ? [JSON.parse(snapshot.issues) as string[]] : []);
    const incoming = new Set<string>();
    const usage = new Map<string, number>();
    const plans = inventory.groups.map(group => {
      if (!isMangaDexChapterReference(group.representative) || group.representative.parentId !== scope.mangaId ||
          !group.members.some(ref => ref.externalId === group.representative.externalId) ||
          !Number.isSafeInteger(group.reportedPublicationCount) || group.reportedPublicationCount < group.members.length) {
        throw Error("Membresía MangaDex inválida.");
      }
      const matches = new Set<string>();
      for (const ref of group.members) {
        if (!isMangaDexChapterReference(ref) || ref.parentId !== scope.mangaId || incoming.has(ref.externalId)) {
          throw Error("Membresía MangaDex contradictoria.");
        }
        incoming.add(ref.externalId);
        const owner = memberships.get(ref.externalId);
        if (owner) matches.add(owner);
      }
      for (const id of matches) usage.set(id, (usage.get(id) ?? 0) + 1);
      return { group, matches, editorial: parseEditorialChapter({ kind: "chapter", number: group.number, volume: group.volume }) };
    });
    const incomplete = plans.some(({ group }) => group.reportedPublicationCount > group.members.length);
    const exact = new Set<string>();
    for (const plan of plans) {
      const { group, matches } = plan;
      if (!matches.size) continue;
      const [id] = matches;
      const prior = chapters.get(id);
      const members = group.members.filter(ref => memberships.get(ref.externalId) === id).length;
      // Durable member references also protect restored units that have no local snapshot.
      if (matches.size !== 1 || !prior || usage.get(id) !== 1 || members !== prior.members.length ||
          (incomplete && members !== group.members.length)) {
        pending.push([...matches]);
      } else if (!incomplete && members === group.members.length) {
        exact.add(id);
      }
    }
    const related = new Map<string, Set<string>>();
    for (const ids of pending) {
      const live = ids.filter(id => chapters.has(id) || usage.has(id));
      const connected = new Set(live);
      for (const id of live) for (const member of related.get(id) ?? []) connected.add(member);
      for (const id of connected) related.set(id, connected);
    }
    // A split or merge is resolved only when every involved unit has its own exact, complete group again.
    const conflictSets = [...new Set(related.values())]
      .filter(ids => [...ids].some(id => !exact.has(id)))
      .map(ids => [...ids].sort()).sort((left, right) => left[0].localeCompare(right[0]));
    const conflicts = new Set(conflictSets.flat());
    const known: string[] = [], unavailable: string[] = [];
    const memberUnits: Feed["memberUnits"] = [];
    let changed = false;
    for (const { group, matches, editorial } of plans) {
      const [id] = matches;
      const prior = chapters.get(id);
      const additions = group.members.filter(ref => !memberships.has(ref.externalId));
      if (id && conflicts.has(id)) continue;
      // An unmatched group in partial evidence could be another view of an existing unit.
      if (!prior && incomplete && chapters.size > 0) continue;
      const unitId = prior?.id ?? newGranularUuid();
      const coordinate = JSON.stringify(editorial);
      if (!prior) {
        await connection.runAsync("INSERT INTO granular_units VALUES(?,?,NULL,?,NULL,?,?,?,?,0)",
          unitId, scope.ownerId, coordinate, ...chapterEditorialOrder(editorial));
        changed = true;
      } else if (JSON.stringify(prior.editorial) !== coordinate) {
        await connection.runAsync(`UPDATE granular_units SET coordinate=?,sort_kind=?,sort_group=?,sort_whole=?,sort_fraction=?
          WHERE owner_id=? AND id=?`, coordinate, ...chapterEditorialOrder(editorial), scope.ownerId, unitId);
        changed = true;
      }
      for (const ref of additions) {
        await attachReference(connection, "unit", scope.ownerId, unitId,
          [ref.provider, ref.parentNamespace, ref.parentId, ref.namespace, ref.externalId]);
        changed = true;
      }
      known.push(unitId);
      if (download) for (const member of group.members) memberUnits.push([member.externalId, unitId]);
      if (group.isUnavailable === true) unavailable.push(unitId);
    }
    // The snapshot records observations only. Missing units retain their UUIDs, decisions and local retirement state.
    const feed: Feed | undefined = download && memberUnits.length ?
      { offset: 0, memberUnits, seen: [], publications: [] } : undefined;
    const payload = JSON.stringify({ kind: "mangadex-chapters", known: known.sort(), incomplete,
      observedGroups: plans.length, conflictSets, unavailable: unavailable.sort(), feed });
    const issues = JSON.stringify([...conflicts].sort());
    if (snapshot?.payload !== payload || snapshot.issues !== issues || snapshot.status !== "partial") {
      await connection.runAsync(`INSERT INTO granular_guide_snapshots VALUES(?,?,'',0,1,?,'partial',?,?)
        ON CONFLICT(owner_id,series_id,language,season) DO UPDATE SET revision=revision+1,checked_at=excluded.checked_at,
        status='partial',payload=excluded.payload,issues=excluded.issues`, scope.ownerId, key, Date.now(), payload, issues);
      changed = true;
    }
    if (changed) await touch(connection, scope.ownerId);
    checkMangaDexCancelled(download?.signal);
    return { changed, value: { known, conflicts: [...conflicts], incomplete, revision: current.revision + Number(changed) } };
  });
}

async function readFeedSnapshot(db: ProgressReadDb, scope: Scope) {
  const snapshot = await db.getFirstAsync<{ payload: string; revision: number }>(
    `SELECT payload,revision FROM granular_guide_snapshots WHERE owner_id=? AND series_id=? AND language='' AND season=0
      AND status='partial'`, scope.ownerId, mangaDexGuideKey(scope.mangaId));
  if (!snapshot) return null;
  const payload = JSON.parse(snapshot.payload) as FeedPayload;
  return payload.kind === "mangadex-chapters" && payload.feed ? { snapshot, payload, feed: payload.feed } : null;
}

export function readMangaDexDownload(scope: Scope, db?: ProgressDatabase) {
  return runSerializedStorageMutation(async () => {
    const connection = db ?? await initDb();
    await assertScope(connection, scope);
    const current = await readFeedSnapshot(connection, scope);
    const { revision } = await state(connection, scope.ownerId);
    if (!current) return { revision, feed: null };
    const members: MangaDexPublicationReference[] = current.feed.memberUnits.map(([externalId]) => ({
      provider: "mangadex", parentNamespace: "manga", parentId: scope.mangaId, namespace: "chapter", externalId,
    }));
    const target: MangaDexFeedScope = { mangaId: scope.mangaId, groups: [{ members }] };
    return { revision, feed: { offset: current.feed.offset, snapshotRevision: current.snapshot.revision, target } };
  });
}

export function commitMangaDexFeedPage(scope: Scope, expected: { revision: number; snapshotRevision: number; offset: number },
  page: { nextOffset: number | null; seen: readonly string[]; publications: readonly MangaDexPublication[] },
  signal: AbortSignal, db?: ProgressDatabase) {
  return mutation(scope.ownerId, db, async connection => {
    checkMangaDexCancelled(signal);
    await assertScope(connection, scope);
    const current = await readFeedSnapshot(connection, scope);
    if (!current || current.snapshot.revision !== expected.snapshotRevision || current.feed.offset !== expected.offset ||
        (await state(connection, scope.ownerId)).revision !== expected.revision) throw Error("La obra o revisión MangaDex cambió.");
    const seen = new Set(current.feed.seen);
    if (page.seen.length > MANGADEX_FEED_LIMIT ||
        (page.nextOffset !== null && page.nextOffset !== expected.offset + MANGADEX_FEED_LIMIT)) {
      throw new MangaDexError("invalid-response");
    }
    for (const id of page.seen) {
      if (seen.has(id)) throw new MangaDexError("invalid-response");
      seen.add(id);
    }
    const members = new Map(current.feed.memberUnits);
    const pageIds = new Set(page.seen);
    for (const publication of page.publications) {
      const ref = publication.reference;
      const unitId = members.get(ref.externalId);
      if (!unitId || !pageIds.has(ref.externalId) || !isMangaDexChapterReference(ref) || ref.parentId !== scope.mangaId) {
        throw new MangaDexError("invalid-response");
      }
      if (metadataText(publication.title, 120) && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029\uD800-\uDFFF]/u.test(publication.title)) {
        await connection.runAsync("UPDATE granular_units SET label=? WHERE owner_id=? AND id=? AND label IS NULL",
          publication.title, scope.ownerId, unitId);
      }
    }
    current.feed.publications.push(...page.publications);
    current.feed.seen = [...seen];
    current.feed.offset = page.nextOffset !== null && page.nextOffset < MANGADEX_FEED_MAX_ROWS ? page.nextOffset : null;
    await connection.runAsync(`UPDATE granular_guide_snapshots SET payload=?,revision=revision+1
      WHERE owner_id=? AND series_id=? AND language='' AND season=0`,
    JSON.stringify(current.payload), scope.ownerId, mangaDexGuideKey(scope.mangaId));
    await touch(connection, scope.ownerId);
    checkMangaDexCancelled(signal);
    return { changed: true, value: current.feed.offset };
  });
}
