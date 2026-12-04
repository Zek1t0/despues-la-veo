import { metadataImageUrl, NO_METADATA_IMAGE_HOSTS, type MetadataImageHostPolicy } from "../../core/metadataImageUrl";
import { METADATA_LIMITS, metadataDate, metadataObject, metadataText } from "../../core/metadataValidation";
import { kitsuSummary } from "./enrichedMetadata";
import { KitsuError } from "./errors";
import { canonicalAnimeId } from "./identity";

export type KitsuEpisodeScope = Readonly<{ ownerId: string; animeId: string }>;
export type KitsuEpisodeReference = Readonly<{
  provider: "kitsu"; parentNamespace: "anime"; parentId: string; namespace: "episode"; externalId: string;
}>;
export type KitsuEpisodeDate = Readonly<{ date: string; provider: "kitsu"; field: "airdate" | "airDate" }>;
export type KitsuEpisode = Readonly<{
  reference: KitsuEpisodeReference;
  number: number | null;
  relativeNumber: number | null;
  seasonNumber: number | null;
  title: string | null;
  titles: readonly Readonly<{ locale: string; title: string }>[];
  synopsis: string | null;
  thumbnail: string | null;
  durationMinutes: number | null;
  airDate: KitsuEpisodeDate | null;
}>;
export type KitsuEpisodePage = Readonly<{
  scope: KitsuEpisodeScope;
  offset: number;
  nextOffset: number | null;
  relationshipCount: number | null;
  episodes: readonly KitsuEpisode[];
}>;

function invalid(): never { throw new KitsuError("invalid-response"); }
const natural = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) &&
  value >= 0 && value <= Number.MAX_SAFE_INTEGER ? value : null;

export function kitsuEpisodeScope(scope: KitsuEpisodeScope): KitsuEpisodeScope {
  if (typeof scope?.ownerId !== "string" || !scope.ownerId.trim()) throw new KitsuError("invalid-request");
  try { return { ownerId: scope.ownerId, animeId: canonicalAnimeId(scope.animeId) }; }
  catch { throw new KitsuError("invalid-request"); }
}

export function kitsuEpisodePath(scope: KitsuEpisodeScope) { return `/anime/${scope.animeId}/episodes`; }

function episodeDate(attributes: Record<string, unknown>): KitsuEpisodeDate | null {
  const observed = metadataDate(attributes.airdate) ? attributes.airdate : null;
  const documented = metadataDate(attributes.airDate) ? attributes.airDate : null;
  if (observed && documented && observed !== documented) return null;
  if (observed) return { date: observed, provider: "kitsu", field: "airdate" };
  return documented ? { date: documented, provider: "kitsu", field: "airDate" } : null;
}

export function kitsuEpisodeAvailability(date: KitsuEpisodeDate | null, today: string) {
  if (!date || !metadataDate(date.date) || !metadataDate(today)) return "unknown";
  return date.date < today ? "past" : date.date > today ? "expected" : "today-time-unknown";
}

function parseEpisode(value: unknown, scope: KitsuEpisodeScope, imagePolicy: MetadataImageHostPolicy): KitsuEpisode {
  if (!metadataObject(value) || value.type !== "episodes" || !metadataObject(value.attributes)) invalid();
  let id: string;
  try { id = canonicalAnimeId(value.id); } catch { invalid(); }
  const relationships = value.relationships;
  if (relationships !== undefined && !metadataObject(relationships)) invalid();
  if (metadataObject(relationships) && "media" in relationships) {
    const media = relationships.media;
    if (!metadataObject(media)) invalid();
    if ("data" in media && (!metadataObject(media.data) || media.data.type !== "anime" ||
      media.data.id !== scope.animeId)) invalid();
  }
  const attributes = value.attributes;
  const titles = metadataObject(attributes.titles) ? Object.entries(attributes.titles).slice(0, METADATA_LIMITS.titles)
    .flatMap(([locale, title]) => /^[a-z]{2,3}(?:[_-][a-zA-Z]{2,8})?$/.test(locale) &&
      metadataText(title, METADATA_LIMITS.title) ? [{ locale, title: title.trim() }] : []) : [];
  const summary = (raw: unknown) => typeof raw === "string" && raw.length <= METADATA_LIMITS.synopsis ? kitsuSummary(raw) : null;
  const duration = number(attributes.length);
  return {
    reference: { provider: "kitsu", parentNamespace: "anime", parentId: scope.animeId, namespace: "episode", externalId: id },
    number: number(attributes.number),
    relativeNumber: number(attributes.relativeNumber),
    seasonNumber: natural(attributes.seasonNumber) ? attributes.seasonNumber : null,
    title: metadataText(attributes.canonicalTitle, METADATA_LIMITS.title) ? attributes.canonicalTitle.trim() : null,
    titles,
    synopsis: summary(attributes.synopsis) ?? summary(attributes.description),
    thumbnail: metadataObject(attributes.thumbnail) ? metadataImageUrl(attributes.thumbnail.original, imagePolicy) : null,
    durationMinutes: duration !== null && duration <= METADATA_LIMITS.durationMinutes ? duration : null,
    airDate: episodeDate(attributes),
  };
}

function linkOffset(value: unknown, scope: KitsuEpisodeScope, apiBase: string, pageSize: number): number {
  if (typeof value !== "string") invalid();
  let url: URL;
  try { url = new URL(value); } catch { invalid(); }
  const base = new URL(apiBase);
  if (url.origin !== base.origin || url.pathname !== base.pathname + kitsuEpisodePath(scope) ||
      url.username || url.password || url.hash) invalid();
  const offsets = url.searchParams.getAll("page[offset]");
  const limits = url.searchParams.getAll("page[limit]");
  let parameters = 0;
  url.searchParams.forEach(() => { parameters++; });
  if (parameters !== 2 || limits.length !== 1 || limits[0] !== String(pageSize) ||
    offsets.length !== 1 || !/^(0|[1-9][0-9]*)$/.test(offsets[0]) || !natural(Number(offsets[0]))) invalid();
  return Number(offsets[0]);
}

export function parseKitsuEpisodePage(value: unknown, scope: KitsuEpisodeScope, apiBase: string,
  offset: number, pageSize: number, imagePolicy = NO_METADATA_IMAGE_HOSTS): KitsuEpisodePage {
  if (!metadataObject(value) || !Array.isArray(value.data) || value.data.length > pageSize ||
      !metadataObject(value.links)) invalid();
  if (value.meta !== undefined && !metadataObject(value.meta)) invalid();
  const count = metadataObject(value.meta) ? value.meta.count : undefined;
  if (count !== undefined && !natural(count)) invalid();
  const episodes = value.data.map(row => parseEpisode(row, scope, imagePolicy));
  if (new Set(episodes.map(episode => episode.reference.externalId)).size !== episodes.length) invalid();
  const end = offset + episodes.length;
  if (!natural(end)) invalid();
  const nextOffset = value.links.next == null ? null : linkOffset(value.links.next, scope, apiBase, pageSize);
  if (nextOffset !== null && (episodes.length !== pageSize || nextOffset !== end)) invalid();
  if (count !== undefined && (nextOffset === null ? end !== count : end >= count)) invalid();
  return { scope, offset, nextOffset, relationshipCount: count ?? null, episodes };
}
