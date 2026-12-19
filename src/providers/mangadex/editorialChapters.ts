import type { UnitReference } from "../../core/libraryBackupV11";
import { metadataDate, metadataObject, metadataText, METADATA_LIMITS } from "../../core/metadataValidation";
import { MangaDexError } from "./errors";

export const MANGADEX_FEED_LIMIT = 20;
export const MANGADEX_FEED_RESULT_LIMIT = 10_000;

export function mangaDexUuid(value: unknown, code: "invalid-request" | "invalid-response" = "invalid-response"): string {
  if (typeof value !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)) {
    throw new MangaDexError(code);
  }
  return value;
}

export type MangaDexPublicationReference = Readonly<UnitReference & {
  provider: "mangadex"; parentNamespace: "manga"; namespace: "chapter";
}>;
export type MangaDexChapterGroup = Readonly<{
  volume: string | null;
  number: string | null;
  representative: MangaDexPublicationReference;
  members: readonly MangaDexPublicationReference[];
  reportedPublicationCount: number;
  isUnavailable: boolean | null;
}>;
export type MangaDexInventory = Readonly<{
  mangaId: string;
  groups: readonly MangaDexChapterGroup[];
  coverage: "unaccredited";
}>;
export type MangaDexPublication = Readonly<{
  reference: MangaDexPublicationReference;
  title: string | null;
  translatedLanguage: string | null;
  publicationDate: string | null;
  isUnavailable: boolean | null;
}>;

function publicationReference(mangaId: string, id: unknown): MangaDexPublicationReference {
  return { provider: "mangadex", parentNamespace: "manga", parentId: mangaId, namespace: "chapter", externalId: mangaDexUuid(id) };
}

function object(value: unknown) {
  if (!metadataObject(value)) throw new MangaDexError("invalid-response");
  return value;
}

function keyedCollection(value: unknown) {
  return Array.isArray(value) && value.length === 0 ? {} : object(value);
}

function descriptor(value: unknown): string | null {
  if (value === null || value === "none") return null;
  if (typeof value !== "string" || !value || value.length > 120 || value.trim() !== value ||
      /[\u0000-\u001f\u007f]/.test(value)) throw new MangaDexError("invalid-response");
  return value;
}

export function parseMangaDexAggregate(value: unknown, mangaId: string): MangaDexInventory {
  mangaDexUuid(mangaId, "invalid-request");
  const envelope = object(value);
  if (envelope.result !== "ok") throw new MangaDexError("invalid-response");
  const groups: MangaDexChapterGroup[] = [];
  const seen = new Set<string>();
  for (const [volumeKey, entry] of Object.entries(keyedCollection(envelope.volumes))) {
    const volume = object(entry);
    const label = descriptor(volume.volume);
    if (descriptor(volumeKey) !== label) throw new MangaDexError("invalid-response");
    const chapters = keyedCollection(volume.chapters);
    for (const row of Object.values(chapters)) {
      const group = object(row);
      if (!Array.isArray(group.others) || typeof group.count !== "number" || !Number.isSafeInteger(group.count) ||
          group.count < 1) throw new MangaDexError("invalid-response");
      const representative = publicationReference(mangaId, group.id);
      const members = [representative, ...group.others.map(id => publicationReference(mangaId, id))];
      if (group.count < members.length) throw new MangaDexError("invalid-response");
      for (const member of members) {
        if (seen.has(member.externalId)) throw new MangaDexError("invalid-response");
        seen.add(member.externalId);
      }
      groups.push({ volume: label, number: descriptor(group.chapter), representative, members,
        reportedPublicationCount: group.count, isUnavailable: typeof group.isUnavailable === "boolean" ? group.isUnavailable : null });
    }
  }
  return { mangaId, groups, coverage: "unaccredited" };
}

export type MangaDexFeedScope = { mangaId: string; groups: readonly Pick<MangaDexChapterGroup, "members">[] };
export function parseMangaDexFeedPage(value: unknown, inventory: MangaDexFeedScope, offset: number) {
  const page = object(value);
  const { data, total, limit } = page;
  if (page.result !== "ok" || page.response !== "collection" || !Array.isArray(data) || page.offset !== offset ||
      limit !== MANGADEX_FEED_LIMIT || data.length > limit || typeof total !== "number" ||
      !Number.isSafeInteger(total) || total < 0 || (data.length > 0 && offset + data.length > total)) {
    throw new MangaDexError("invalid-response");
  }
  const known = new Map(inventory.groups.flatMap(group => group.members.map(ref => [ref.externalId, ref] as const)));
  const seen = new Set<string>();
  const publications: MangaDexPublication[] = [];
  for (const entry of data) {
    const row = object(entry);
    const id = mangaDexUuid(row.id);
    if (row.type !== "chapter" || seen.has(id) || !Array.isArray(row.relationships)) {
      throw new MangaDexError("invalid-response");
    }
    const parents = row.relationships.map(object).filter(ref => ref.type === "manga");
    if (parents.length !== 1 || parents[0].id !== inventory.mangaId) throw new MangaDexError("invalid-response");
    seen.add(id);
    const reference = known.get(id);
    if (!reference) continue;
    const attributes = object(row.attributes);
    const { title, translatedLanguage, publishAt } = attributes;
    publications.push({ reference, title: metadataText(title, METADATA_LIMITS.title) ? title.trim() : null,
      translatedLanguage: metadataText(translatedLanguage, 16) ? translatedLanguage.trim() : null,
      publicationDate: typeof publishAt === "string" && publishAt[10] === "T" &&
        metadataDate(publishAt.slice(0, 10)) && Number.isFinite(Date.parse(publishAt)) ? publishAt : null,
      isUnavailable: typeof attributes.isUnavailable === "boolean" ? attributes.isUnavailable : null });
  }
  const next = offset + limit;
  return { publications, seen: [...seen], nextOffset: data.length === limit && next < total &&
    next + limit <= MANGADEX_FEED_RESULT_LIMIT ? next : null };
}
