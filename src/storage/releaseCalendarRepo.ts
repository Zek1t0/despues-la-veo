import { parsePortableMetadata } from "../core/mediaMetadataState";
import { metadataObject, metadataTimestamp } from "../core/metadataValidation";
import { providerReferencesEqual, type ProviderReference } from "../core/providerReference";
import { civilReleaseDate, instantReleaseDate, compareReleaseEvents, releaseEventMatches, releaseEventKey, guideReleaseValidity, groupReleaseCalendarEvents, upcomingReleaseQuery, type ReleaseCalendarProjection, type ReleaseCoverage, type ReleaseCalendarQuery, type ReleaseEvent } from "../core/releaseCalendar";
import { isMangaDexChapterReference } from "../core/editorialChapter";
import { guideScopeEvidence } from "./granularDurableGuide";
import type { SeasonIndexEntry } from "../providers/tmdb/tmdbGuide";
import { GUIDE_VALIDITY_MS } from "../core/granularCoverage";
import type { UnitReference } from "../core/libraryBackupV11";
import type { TitleStatus } from "../core/savedTitle";
import type { SavedTitleStorageReadDatabase } from "./savedTitleStorage";
import { runSerializedStorageMutation } from "./storageMutationQueue";

type MetadataRow = {
  id: string; title: string; status: TitleStatus; medium: string;
  provider: string; resource_namespace: string; external_id: string;
  document_json: string; metadata_changed_at: number;
};

function workReference(row: MetadataRow): ProviderReference {
  return { provider: row.provider, resourceNamespace: row.resource_namespace, externalId: row.external_id };
}

async function readWorkReleases(db: SavedTitleStorageReadDatabase, query: ReleaseCalendarQuery): Promise<ReleaseEvent[]> {
  const { interval, filters } = query;
  if (!filters.statuses.length || filters.kinds && !filters.kinds.includes("work-release")) return [];
  const rows = await db.getAllAsync<MetadataRow>(`
    SELECT t.id,t.title,t.status,t.medium,m.provider,m.resource_namespace,m.external_id,m.document_json,m.metadata_changed_at
    FROM media_metadata m JOIN saved_titles t ON t.id=m.saved_title_id
    JOIN media_provider_references r ON r.saved_title_id=t.id AND r.provider=m.provider
      AND r.resource_namespace=m.resource_namespace AND r.external_id=m.external_id
    WHERE t.status IN (SELECT value FROM json_each(?)) AND m.provider IN ('tmdb','kitsu')
      AND (? IS NULL OR m.provider IN (SELECT value FROM json_each(?)))
      AND CASE WHEN json_valid(m.document_json) THEN COALESCE(json_extract(m.document_json,'$.metadata.fields.startDate'),
        json_extract(m.document_json,'$.fields.startDate')) END >= ?
      AND CASE WHEN json_valid(m.document_json) THEN COALESCE(json_extract(m.document_json,'$.metadata.fields.startDate'),
        json_extract(m.document_json,'$.fields.startDate')) END < ?;`,
    JSON.stringify(filters.statuses), filters.sources ? JSON.stringify(filters.sources) : null,
    JSON.stringify(filters.sources ?? []), interval.from, interval.until);
  const events: ReleaseEvent[] = [];
  for (const row of rows) {
    try {
      const stored: unknown = JSON.parse(row.document_json);
      const metadata = parsePortableMetadata(metadataObject(stored) ? stored.metadata ?? stored : stored);
      const reference = workReference(row);
      if (!metadataTimestamp(row.metadata_changed_at) || !providerReferencesEqual(metadata.provenance.reference, reference) ||
          metadata.fields.classification && metadata.fields.classification.medium !== row.medium) continue;
      const date = civilReleaseDate(metadata.fields.startDate);
      if (!date) continue;
      const event: ReleaseEvent = {
        ...date, savedTitleId: row.id, workReference: reference, status: row.status, label: row.title,
        kind: "work-release", evidence: { source: "metadata", validity: "indeterminate", checkedAt: metadata.provenance.checkedAt },
      };
      if (releaseEventMatches(event, query)) events.push(event);
    } catch { /* Uninterpretable local documents provide no editorial evidence. */ }
  }
  return events;
}

export function readReleaseCalendarProjection(query: ReleaseCalendarQuery, database?: SavedTitleStorageReadDatabase): Promise<ReleaseCalendarProjection> {
  return runSerializedStorageMutation(async () => {
    const db = database ?? await (await import("./db")).initDb();
    const events = [...await readWorkReleases(db, query), ...await readTmdbReleases(db, query),
      ...await readKitsuReleases(db, query), ...await readMangaDexReleases(db, query)].sort(compareReleaseEvents);
    const { coverage, nextEvidenceChange } = await readReleaseCoverage(db, query);
    return { events, rows: groupReleaseCalendarEvents(events, query), coverage, nextEvidenceChange };
  });
}

export async function readReleaseCalendar(query: ReleaseCalendarQuery, database?: SavedTitleStorageReadDatabase): Promise<ReleaseEvent[]> {
  return [...(await readReleaseCalendarProjection(query, database)).events];
}

export async function readUpcomingReleases(now = Date.now(), database?: SavedTitleStorageReadDatabase): Promise<ReleaseCalendarProjection> {
  const projection = await readReleaseCalendarProjection(upcomingReleaseQuery(now), database);
  const rows = projection.rows.slice(0, 3);
  return { ...projection, rows, events: rows.flatMap(row => row.members) };
}

type TmdbRow = {
  owner_id: string; title: string; status: TitleStatus; series_id: string; language: string; season: number;
  snapshot_status: "accredited" | "partial" | "stale"; checked_at: number; index_at: number | null; index_payload: string | null;
  issues: string; member: string; guide_id: string; guide_number: number; member_count: number;
  coordinate: string; episode_id: string; durable: string;
};

async function readTmdbReleases(db: SavedTitleStorageReadDatabase, query: ReleaseCalendarQuery): Promise<ReleaseEvent[]> {
  const { filters, now, interval } = query;
  if (!filters.statuses.length || filters.sources && !filters.sources.includes("tmdb") ||
      filters.kinds && !filters.kinds.includes("episode-air")) return [];
  // Materialize identities with dates in the interval, then recover their other observations.
  const rows = await db.getAllAsync<TmdbRow>(`
    WITH scopes AS NOT MATERIALIZED (
      SELECT s.owner_id,s.series_id,s.language,s.season,s.status snapshot_status,s.checked_at,s.issues,t.title,t.status,
        CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END AS payload
      FROM granular_guide_snapshots s JOIN saved_titles t ON t.id=s.owner_id
      JOIN media_provider_references w ON w.saved_title_id=t.id AND w.provider='tmdb'
        AND w.resource_namespace='tv' AND w.external_id=s.series_id
      WHERE t.status IN (SELECT value FROM json_each(?)) AND t.medium='audiovisual'
        AND t.primary_format NOT IN ('movie','music')
    ), relevant AS MATERIALIZED (
      SELECT DISTINCT s.owner_id,s.series_id,
        json_extract(CASE WHEN m.type='object' THEN m.value ELSE '{}' END,'$.id') episode_id
      FROM scopes s JOIN json_each(s.payload,'$.members') m
      WHERE json_type(s.payload,'$.members')='array'
        AND json_extract(CASE WHEN m.type='object' THEN m.value ELSE '{}' END,'$.airDate') >= ?
        AND json_extract(CASE WHEN m.type='object' THEN m.value ELSE '{}' END,'$.airDate') < ?
    ), relevant_series AS (
      SELECT DISTINCT owner_id,series_id FROM relevant
    ), durable_seasons AS (
      SELECT DISTINCT u.owner_id,g.parent_id series_id,g.external_id id,u.sort_group number
      FROM relevant_series rs JOIN granular_units u ON u.owner_id=rs.owner_id AND u.sort_kind=1
      JOIN granular_groups local ON local.owner_id=u.owner_id AND local.id=u.group_id
      JOIN granular_group_references g ON g.owner_id=u.owner_id AND g.entity_id=local.id
        AND g.provider='tmdb' AND g.parent_namespace='tv' AND g.namespace='season' AND g.parent_id=rs.series_id
      JOIN granular_unit_references e ON e.owner_id=u.owner_id AND e.entity_id=u.id
        AND e.provider='tmdb' AND e.parent_namespace='tv' AND e.namespace='episode' AND e.parent_id=g.parent_id
    ), durable AS MATERIALIZED (
      SELECT owner_id,series_id,json_group_array(json_object('id',id,'number',number,'count',NULL,'title',NULL)) entries
      FROM durable_seasons GROUP BY owner_id,series_id
    )
    SELECT s.owner_id,s.title,s.status,s.series_id,s.language,s.season,s.snapshot_status,s.checked_at,
      i.checked_at index_at,i.payload index_payload,s.issues,m.value member,
      json_extract(s.payload,'$.guide.id') guide_id,json_extract(s.payload,'$.guide.number') guide_number,
      json_array_length(s.payload,'$.members') member_count,u.coordinate,r.external_id episode_id,
      COALESCE(d.entries,'[]') durable
    FROM relevant_series rs JOIN scopes s ON s.owner_id=rs.owner_id AND s.series_id=rs.series_id
    JOIN json_each(s.payload,'$.members') m
    JOIN relevant candidate ON candidate.owner_id=s.owner_id AND candidate.series_id=s.series_id
      AND candidate.episode_id=json_extract(CASE WHEN m.type='object' THEN m.value ELSE '{}' END,'$.id')
    JOIN granular_units u ON u.owner_id=s.owner_id AND u.id=json_extract(CASE WHEN m.type='object' THEN m.value ELSE '{}' END,'$.unitId') AND u.retired=0
    JOIN granular_unit_references r ON r.owner_id=s.owner_id AND r.entity_id=u.id AND r.provider='tmdb'
      AND r.parent_namespace='tv' AND r.parent_id=s.series_id AND r.namespace='episode' AND r.external_id=candidate.episode_id
    JOIN granular_groups g ON g.owner_id=s.owner_id AND g.id=u.group_id AND g.kind='season'
    JOIN granular_group_references gr ON gr.owner_id=s.owner_id AND gr.entity_id=g.id AND gr.provider='tmdb'
      AND gr.parent_namespace='tv' AND gr.parent_id=s.series_id AND gr.namespace='season' AND gr.external_id=json_extract(s.payload,'$.guide.id')
    LEFT JOIN granular_guide_indices i ON i.owner_id=s.owner_id AND i.series_id=s.series_id AND i.language=s.language
    LEFT JOIN durable d ON d.owner_id=s.owner_id AND d.series_id=s.series_id
    WHERE json_type(s.payload,'$.members')='array';`,
    JSON.stringify(filters.statuses), interval.from, interval.until);
  type Candidate = { event: ReleaseEvent | null; rank: number; checked: number; language: string; date: unknown };
  const byIdentity = new Map<string, Candidate[]>();
  const scopeValidity = new Map<string, ReleaseEvent["evidence"]["validity"]>();
  for (const row of rows) {
    try {
      const member = JSON.parse(row.member), coordinate = JSON.parse(row.coordinate);
      const issues: unknown = JSON.parse(row.issues);
      if (!metadataObject(member) || !metadataObject(coordinate) || !Array.isArray(issues) ||
          !issues.every(issue => typeof issue === "string") ||
          row.guide_number !== row.season || coordinate.mode !== "season-episode" ||
          coordinate.season !== row.season || coordinate.episode !== member.number ||
          !Number.isInteger(member.number) || Number(member.number) < 0) continue;
      const scopeKey = JSON.stringify([row.owner_id,row.series_id,row.language,row.season]);
      let validity = scopeValidity.get(scopeKey);
      if (!validity) {
        const index: unknown = row.index_payload === null ? [] : JSON.parse(row.index_payload);
        if (!Array.isArray(index)) continue;
        const entries = index.filter((entry): entry is SeasonIndexEntry => metadataObject(entry) &&
          typeof entry.id === "string" && Number.isInteger(entry.number) &&
          (entry.count === null || Number.isInteger(entry.count)));
        const uniqueIndex = entries.length === index.length &&
          new Set(entries.map(entry => entry.id)).size === entries.length &&
          new Set(entries.map(entry => entry.number)).size === entries.length;
        const structure = guideScopeEvidence({
          validOwner: true, season: row.season, status: row.snapshot_status,
          checkedAt: row.checked_at, indexCheckedAt: row.index_at, guideId: row.guide_id, memberCount: row.member_count,
          index: entries, durable: JSON.parse(row.durable), now,
        });
        const snapshotValidity = guideReleaseValidity(row.checked_at, now);
        const indexValidity = guideReleaseValidity(row.index_at, now);
        validity = row.snapshot_status === "stale" || snapshotValidity === "expired" || indexValidity === "expired"
          ? "expired" : uniqueIndex && structure.status !== "stale" && structure.coherent &&
            snapshotValidity === "current" && indexValidity === "current" &&
            (row.snapshot_status !== "accredited" || issues.length === 0) ? "current" : "indeterminate";
        scopeValidity.set(scopeKey, validity);
      }
      const identity = { savedTitleId: row.owner_id, workReference: { provider: "tmdb", resourceNamespace: "tv", externalId: row.series_id },
        kind: "episode-air" as const, unitReference: { provider: "tmdb", parentNamespace: "tv", parentId: row.series_id,
          namespace: "episode", externalId: row.episode_id } };
      const date = civilReleaseDate(member.airDate);
      const event: ReleaseEvent | null = date ? { ...identity, ...date, status: row.status,
        label: `${row.title} · T${row.season} E${member.number}`, evidence: { source: "guide", validity, checkedAt: row.checked_at } } : null;
      const key = releaseEventKey(identity);
      const list = byIdentity.get(key) ?? [];
      list.push({ event, rank: validity === "current" ? 1 : 0,
        checked: metadataTimestamp(row.checked_at) ? row.checked_at : -1, language: row.language, date: date?.originalDate ?? null });
      byIdentity.set(key, list);
    } catch { /* Ignore invalid evidence. */ }
  }
  const events: ReleaseEvent[] = [];
  for (const candidates of byIdentity.values()) {
    candidates.sort((a,b) => b.rank-a.rank || b.checked-a.checked || (a.language < b.language ? -1 : a.language > b.language ? 1 : 0));
    const best = candidates[0];
    if (candidates.some(other => other.rank === best.rank && other.checked === best.checked && other.date !== best.date)) continue;
    if (best.event && releaseEventMatches(best.event, query)) events.push(best.event);
  }
  return events;
}

type KitsuRow = {
  owner_id: string; title: string; status: TitleStatus; anime_id: string; snapshot_status: string;
  checked_at: number; episode: string; observed: number; episode_id: string;
};

async function readKitsuReleases(db: SavedTitleStorageReadDatabase, query: ReleaseCalendarQuery): Promise<ReleaseEvent[]> {
  const { filters, interval, now } = query;
  if (!filters.statuses.length || filters.sources && !filters.sources.includes("kitsu") ||
      filters.kinds && !filters.kinds.includes("episode-air")) return [];
  const rows = await db.getAllAsync<KitsuRow>(`
    SELECT s.owner_id,t.title,t.status,w.external_id anime_id,s.status snapshot_status,s.checked_at,e.value episode,
      r.external_id episode_id, EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.observedIds') o WHERE o.value=r.external_id) observed
    FROM granular_guide_snapshots s JOIN saved_titles t ON t.id=s.owner_id
    JOIN media_provider_references w ON w.saved_title_id=t.id AND w.provider='kitsu'
      AND w.resource_namespace='anime' AND s.series_id='kitsu:anime:'||w.external_id
    JOIN json_each(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.episodes') e
    JOIN granular_unit_references r ON r.owner_id=t.id AND r.provider='kitsu' AND r.parent_namespace='anime'
      AND r.parent_id=w.external_id AND r.namespace='episode' AND r.external_id=json_extract(CASE WHEN e.type='object' THEN e.value ELSE '{}' END,'$.reference.externalId')
    JOIN granular_units u ON u.owner_id=t.id AND u.id=r.entity_id AND u.retired=0
    WHERE t.status IN (SELECT value FROM json_each(?)) AND t.medium='audiovisual' AND t.content_family='anime'
      AND s.language='' AND s.season=0 AND s.status IN ('partial','stale')
      AND json_type(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.episodes')='array'
      AND json_type(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.observedIds')='array'
      AND json_extract(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.kind')='kitsu-episodes'
      AND json_extract(CASE WHEN json_valid(u.coordinate) THEN u.coordinate ELSE '{}' END,'$.kind')='episode'
      AND json_extract(CASE WHEN e.type='object' THEN e.value ELSE '{}' END,'$.reference.provider')='kitsu' AND json_extract(CASE WHEN e.type='object' THEN e.value ELSE '{}' END,'$.reference.parentNamespace')='anime'
      AND json_extract(CASE WHEN e.type='object' THEN e.value ELSE '{}' END,'$.reference.parentId')=w.external_id AND json_extract(CASE WHEN e.type='object' THEN e.value ELSE '{}' END,'$.reference.namespace')='episode'
      AND COALESCE(json_extract(CASE WHEN e.type='object' THEN e.value ELSE '{}' END,'$.airDate.date'),json_extract(CASE WHEN e.type='object' THEN e.value ELSE '{}' END,'$.lastKnownAirDate.date')) >= ?
      AND COALESCE(json_extract(CASE WHEN e.type='object' THEN e.value ELSE '{}' END,'$.airDate.date'),json_extract(CASE WHEN e.type='object' THEN e.value ELSE '{}' END,'$.lastKnownAirDate.date')) < ?;`,
    JSON.stringify(filters.statuses), interval.from, interval.until);
  const events: ReleaseEvent[] = [];
  for (const row of rows) {
    try {
      const episode = JSON.parse(row.episode);
      const evidence = episode.airDate ?? episode.lastKnownAirDate;
      if (!metadataObject(evidence) || evidence.provider !== "kitsu" ||
          evidence.field !== "airdate" && evidence.field !== "airDate") continue;
      const date = civilReleaseDate(evidence.date);
      if (!date) continue;
      const current = row.snapshot_status !== "stale" && guideReleaseValidity(row.checked_at, now) === "current" &&
        !!row.observed && !!episode.airDate && guideReleaseValidity(episode.observedAt, now) === "current";
      const event: ReleaseEvent = {
        ...date, savedTitleId: row.owner_id, workReference: { provider: "kitsu", resourceNamespace: "anime", externalId: row.anime_id },
        kind: "episode-air", unitReference: { provider: "kitsu", parentNamespace: "anime", parentId: row.anime_id,
          namespace: "episode", externalId: row.episode_id }, status: row.status,
        label: `${row.title} · ${typeof episode.number === "number" ? "Episodio " + episode.number : "Episodio"}`,
        evidence: { source: "guide", validity: current ? "current" : "retained",
          checkedAt: metadataTimestamp(episode.observedAt) ? episode.observedAt : null },
      };
      if (releaseEventMatches(event, query)) events.push(event);
    } catch { /* Ignore invalid evidence. */ }
  }
  return events;
}

type MangaDexRow = {
  owner_id: string; title: string; status: TitleStatus; manga_id: string; chapter_id: string;
  publication_id: string; publication: string; coordinate: string; unavailable: number; checked_at: number;
};

async function readMangaDexReleases(db: SavedTitleStorageReadDatabase, query: ReleaseCalendarQuery): Promise<ReleaseEvent[]> {
  const { filters, interval } = query;
  if (!filters.statuses.length || filters.sources && !filters.sources.includes("mangadex") ||
      filters.kinds && !filters.kinds.includes("translation-publication")) return [];
  const rows = await db.getAllAsync<MangaDexRow>(`
    SELECT s.owner_id,t.title,t.status,w.external_id manga_id,u.id chapter_id,r.external_id publication_id,
      p.value publication,u.coordinate,s.checked_at,
      EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.unavailable') j WHERE j.value=u.id) unavailable
    FROM granular_guide_snapshots s JOIN saved_titles t ON t.id=s.owner_id
    JOIN media_provider_references w ON w.saved_title_id=t.id AND w.provider='mangadex' AND w.resource_namespace='manga'
      AND s.series_id='mangadex:manga:'||w.external_id
    JOIN json_each(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.feed.publications') p
    JOIN granular_unit_references r ON r.owner_id=t.id AND r.provider='mangadex' AND r.parent_namespace='manga'
      AND r.parent_id=w.external_id AND r.namespace='chapter' AND r.external_id=json_extract(CASE WHEN p.type='object' THEN p.value ELSE '{}' END,'$.reference.externalId')
    JOIN granular_units u ON u.owner_id=t.id AND u.id=r.entity_id AND u.retired=0
    WHERE t.status IN (SELECT value FROM json_each(?)) AND t.medium='comic' AND s.language='' AND s.season=0
      AND s.status='partial'
      AND json_type(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.feed.publications')='array'
      AND json_type(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.feed.memberUnits')='array'
      AND json_type(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.feed.seen')='array'
      AND json_type(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.known')='array'
      AND json_type(CASE WHEN json_valid(s.issues) THEN s.issues ELSE 'null' END)='array'
      AND json_extract(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.kind')='mangadex-chapters'
      AND json_extract(CASE WHEN json_valid(u.coordinate) THEN u.coordinate ELSE '{}' END,'$.kind')='chapter'
      AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.known') j WHERE j.value=u.id)
      AND NOT EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(s.issues) THEN s.issues ELSE '[]' END) j WHERE j.value=u.id)
      AND json_valid(s.issues)
      AND (SELECT count(*) FROM json_each(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.feed.memberUnits') j WHERE json_extract(CASE WHEN j.type='array' THEN j.value ELSE '{}' END,'$[0]')=r.external_id)=1
      AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.feed.memberUnits') j WHERE json_extract(CASE WHEN j.type='array' THEN j.value ELSE '{}' END,'$[0]')=r.external_id
        AND json_extract(CASE WHEN j.type='array' THEN j.value ELSE '{}' END,'$[1]')=u.id)
      AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END,'$.feed.seen') j WHERE j.value=r.external_id)
      AND unixepoch(json_extract(CASE WHEN p.type='object' THEN p.value ELSE '{}' END,'$.publicationDate'),'subsec') >= ?
      AND unixepoch(json_extract(CASE WHEN p.type='object' THEN p.value ELSE '{}' END,'$.publicationDate'),'subsec') < ?;`,
    JSON.stringify(filters.statuses), interval.fromInstant/1000, interval.untilInstant/1000);
  const events: ReleaseEvent[] = [];
  const seen = new Map<string, ReleaseEvent | null>();
  for (const row of rows) {
    try {
      const publication = JSON.parse(row.publication);
      const reference = publication.reference;
      if (!metadataObject(reference) || !isMangaDexChapterReference(reference as UnitReference) ||
          reference.parentId !== row.manga_id || reference.externalId !== row.publication_id) continue;
      const date = instantReleaseDate(publication.publicationDate);
      if (!date) continue;
      const coordinate = JSON.parse(row.coordinate);
      const event: ReleaseEvent = {
        ...date, savedTitleId: row.owner_id, workReference: { provider: "mangadex", resourceNamespace: "manga", externalId: row.manga_id },
        kind: "translation-publication", unitReference: publication.reference, localChapterId: row.chapter_id,
        language: typeof publication.translatedLanguage === "string" && publication.translatedLanguage.trim()
          ? publication.translatedLanguage : null,
        status: row.status, label: `${row.title} · Capítulo${coordinate.number ? " " + coordinate.number : ""}`,
        unavailable: !!row.unavailable || publication.isUnavailable === true,
        evidence: { source: "guide", validity: "indeterminate", checkedAt: metadataTimestamp(row.checked_at) ? row.checked_at : null },
      };
      const key = releaseEventKey(event);
      if (seen.has(key)) seen.set(key, null);
      else seen.set(key, event);
    } catch { /* Ignore invalid evidence. */ }
  }
  for (const event of seen.values()) if (event && releaseEventMatches(event, query)) events.push(event);
  return events;
}

type CoverageRow = {
  owner_id: string; provider: string; resource_namespace: string; external_id: string;
  document_json: string | null; guide_known: number; snapshot_next: number | null;
  index_next: number | null; observation_next: number | null;
};

// SQLite returns only the next future boundary for each clock, never a complete cache.
function nextBoundary(column: string): string {
  return `CASE WHEN typeof(${column})='integer' AND ${column} BETWEEN 0 AND 9007199254740991
    THEN CASE WHEN ${column}>clock.now THEN ${column}
      WHEN ${column}+${GUIDE_VALIDITY_MS}>clock.now THEN ${column}+${GUIDE_VALIDITY_MS} END END`;
}

async function readReleaseCoverage(db: SavedTitleStorageReadDatabase, query: ReleaseCalendarQuery) {
  const { filters, now } = query;
  const rows = await db.getAllAsync<CoverageRow>(`
    WITH clock(now) AS (VALUES (?)), refs AS MATERIALIZED (
      SELECT r.saved_title_id owner_id,r.provider,r.resource_namespace,r.external_id
      FROM media_provider_references r JOIN saved_titles t ON t.id=r.saved_title_id
      WHERE t.status IN (SELECT value FROM json_each(?)) AND r.provider IN ('tmdb','kitsu','mangadex')
        AND (? IS NULL OR r.provider IN (SELECT value FROM json_each(?)))
    ), snapshots AS NOT MATERIALIZED (
      SELECT r.*,s.status,s.checked_at,i.checked_at index_at,
        CASE WHEN json_valid(s.payload) THEN s.payload ELSE '{}' END payload
      FROM refs r JOIN granular_guide_snapshots s ON s.owner_id=r.owner_id AND
        ((r.provider='tmdb' AND r.resource_namespace='tv' AND s.series_id=r.external_id) OR
         (r.provider='kitsu' AND r.resource_namespace='anime' AND s.series_id='kitsu:anime:'||r.external_id AND s.language='' AND s.season=0) OR
         (r.provider='mangadex' AND r.resource_namespace='manga' AND s.series_id='mangadex:manga:'||r.external_id AND s.language='' AND s.season=0))
      LEFT JOIN granular_guide_indices i ON r.provider='tmdb' AND i.owner_id=s.owner_id AND i.series_id=s.series_id AND i.language=s.language
      WHERE (r.provider='mangadex' AND ?=1) OR (r.provider IN ('tmdb','kitsu') AND ?=1)
    ), known AS NOT MATERIALIZED (
      SELECT * FROM snapshots WHERE
        (provider='tmdb' AND json_type(payload,'$.guide')='object' AND json_type(payload,'$.members')='array') OR
        (provider='kitsu' AND json_extract(payload,'$.kind')='kitsu-episodes' AND json_type(payload,'$.episodes')='array'
          AND json_type(payload,'$.observedIds')='array') OR
        (provider='mangadex' AND json_extract(payload,'$.kind')='mangadex-chapters' AND json_type(payload,'$.known')='array')
    ), observation_clocks AS NOT MATERIALIZED (
      SELECT s.owner_id,s.provider,s.resource_namespace,s.external_id,
        json_extract(CASE WHEN e.type='object' THEN e.value ELSE '{}' END,'$.observedAt') observed_at
      FROM known s JOIN json_each(s.payload,'$.episodes') e
      WHERE s.provider='kitsu' AND s.status<>'stale' AND EXISTS(
        SELECT 1 FROM json_each(s.payload,'$.observedIds') o
        WHERE o.type='text' AND o.value=json_extract(CASE WHEN e.type='object' THEN e.value ELSE '{}' END,'$.reference.externalId'))
    ), guide_summary AS (
      SELECT owner_id,provider,resource_namespace,external_id,1 guide_known,
        min(CASE WHEN provider='tmdb' OR (provider='kitsu' AND status<>'stale') THEN ${nextBoundary("checked_at")} END) snapshot_next,
        min(CASE WHEN provider='tmdb' THEN ${nextBoundary("index_at")} END) index_next
      FROM known CROSS JOIN clock GROUP BY owner_id,provider,resource_namespace,external_id
    ), observation_summary AS (
      SELECT owner_id,provider,resource_namespace,external_id,min(${nextBoundary("observed_at")}) observation_next
      FROM observation_clocks CROSS JOIN clock GROUP BY owner_id,provider,resource_namespace,external_id
    )
    SELECT r.*,m.document_json,COALESCE(g.guide_known,0) guide_known,g.snapshot_next,g.index_next,o.observation_next
    FROM refs r
    LEFT JOIN media_metadata m ON ?=1 AND m.saved_title_id=r.owner_id AND m.provider=r.provider AND m.resource_namespace=r.resource_namespace AND m.external_id=r.external_id
    LEFT JOIN guide_summary g USING(owner_id,provider,resource_namespace,external_id)
    LEFT JOIN observation_summary o USING(owner_id,provider,resource_namespace,external_id)
    ORDER BY r.owner_id,r.provider,r.resource_namespace,r.external_id;`,
    now, JSON.stringify(filters.statuses), filters.sources ? JSON.stringify(filters.sources) : null, JSON.stringify(filters.sources ?? []),
    Number(!filters.kinds || filters.kinds.includes("translation-publication")),
    Number(!filters.kinds || filters.kinds.includes("episode-air")),
    Number(!filters.kinds || filters.kinds.includes("work-release")));
  let next = Infinity;
  const coverage: ReleaseCoverage[] = [];
  for (const row of rows) {
    const workReference = { provider: row.provider, resourceNamespace: row.resource_namespace, externalId: row.external_id };
    if ((row.provider === "tmdb" || row.provider === "kitsu") && (!filters.kinds || filters.kinds.includes("work-release"))) {
      let value: ReleaseCoverage["coverage"] = "unknown";
      try {
        const stored = JSON.parse(row.document_json ?? "null");
        const metadata = parsePortableMetadata(stored?.metadata ?? stored);
        if (providerReferencesEqual(metadata.provenance.reference, workReference) &&
            civilReleaseDate(metadata.fields.startDate)) value = "partial";
      } catch { /* Unknown local metadata. */ }
      coverage.push({ savedTitleId: row.owner_id, workReference, kind: "work-release", coverage: value });
    }
    const kind = row.provider === "mangadex" ? "translation-publication" : "episode-air";
    if (row.provider === "tmdb" && row.resource_namespace !== "tv" ||
        row.provider === "kitsu" && row.resource_namespace !== "anime" ||
        row.provider === "mangadex" && row.resource_namespace !== "manga" ||
        filters.kinds && !filters.kinds.includes(kind)) continue;
    // A season can be accredited; the global library never implies exhaustiveness.
    coverage.push({ savedTitleId: row.owner_id, workReference, kind, coverage: row.guide_known ? "partial" : "unknown" });
    for (const boundary of [row.snapshot_next, row.index_next, row.observation_next]) {
      if (boundary !== null && boundary > now) next = Math.min(next, boundary);
    }
  }
  return { coverage, nextEvidenceChange: Number.isFinite(next) ? next : null };
}
