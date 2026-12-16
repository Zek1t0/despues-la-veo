import { metadataObject, metadataText, METADATA_LIMITS } from "../../core/metadataValidation";
import { createProviderReference, type ProviderReference } from "../../core/providerReference";
import { assertMangaUpdatesReference } from "../mangaupdates/identity";
import { mangaDexUuid } from "./editorialChapters";
import { MangaDexError } from "./errors";

export function mangaUpdatesIdFromMangaDexLink(value: unknown): string {
  if (typeof value !== "string" || !/^[1-9a-z][0-9a-z]*$/.test(value) || !/[a-z]/.test(value)) {
    throw new MangaDexError("unverified-link");
  }
  let id = 0n;
  for (const digit of value) id = id * 36n + BigInt(parseInt(digit, 36));
  if (id.toString(36) !== value) throw new MangaDexError("unverified-link");
  return id.toString(10);
}

function savedSeriesId(reference: ProviderReference): string {
  try {
    return assertMangaUpdatesReference(reference);
  } catch {
    throw new MangaDexError("unverified-link");
  }
}

/** Verification prepares a confirmation. The caller must reconfirm the current owner/reference before saving. */
export function prepareMangaDexLink(value: unknown, mangaId: string,
  saved: Readonly<{ ownerId: string; reference: ProviderReference }>) {
  const data = metadataObject(value) && value.result === "ok" ? value.data : null;
  if (!metadataObject(data) || data.type !== "manga" || mangaDexUuid(data.id) !== mangaId ||
      !metadataObject(data.attributes)) throw new MangaDexError("invalid-response");
  const { links, title } = data.attributes;
  const seriesId = savedSeriesId(saved.reference);
  if (!saved.ownerId || !metadataObject(links) || mangaUpdatesIdFromMangaDexLink(links.mu) !== seriesId) {
    throw new MangaDexError("unverified-link");
  }
  const ownerId = saved.ownerId;
  const reference = createProviderReference({ provider: "mangadex", resourceNamespace: "manga", externalId: mangaId });
  const displayTitle = metadataObject(title)
    ? Object.values(title).find(value => metadataText(value, METADATA_LIMITS.title))?.trim() ?? null : null;
  return Object.freeze({
    title: displayTitle,
    confirm(confirmed: boolean, current: typeof saved) {
      if (confirmed !== true || current.ownerId !== ownerId || savedSeriesId(current.reference) !== seriesId) {
        throw new MangaDexError("unverified-link");
      }
      return reference;
    },
  });
}
