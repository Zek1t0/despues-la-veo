import type { ProviderSearchCapability, ProviderSearchResult } from "../../providers/providerContracts";
import { createTmdbProviderReference } from "../../core/tmdbProviderReference";
import { mangaUpdatesAvailability } from "../../providers/mangaupdates/availability";
import { canonicalSeriesId } from "../../providers/mangaupdates/identity";
import { kitsuAvailability } from "../../providers/kitsu/availability";
import { assertKitsuReference } from "../../providers/kitsu/identity";
import { androidPublicRelease } from "../../core/androidPublicRelease";

export type SearchCategoryId = "movie" | "tv" | "manga" | "manhwa" | "manhua" | "anime";
export type SearchSource = "tmdb" | "mangaupdates" | "kitsu";
export type SearchCategory = Readonly<{
  id: SearchCategoryId;
  label: string;
  source: SearchSource;
  remoteResource: "movie" | "tv" | "Manga" | "Manhwa" | "Manhua" | "anime";
}>;

/** Product categories, not a registry of executable providers. */
export const SEARCH_CATEGORIES: readonly SearchCategory[] = Object.freeze([
  { id: "movie", label: "Películas", source: "tmdb", remoteResource: "movie" },
  { id: "tv", label: "Series", source: "tmdb", remoteResource: "tv" },
  { id: "anime", label: "Anime", source: "kitsu", remoteResource: "anime" },
  { id: "manga", label: "Manga", source: "mangaupdates", remoteResource: "Manga" },
  { id: "manhwa", label: "Manhwa", source: "mangaupdates", remoteResource: "Manhwa" },
  { id: "manhua", label: "Manhua", source: "mangaupdates", remoteResource: "Manhua" },
]);

export function productionSearchCategories(platform: string): readonly SearchCategory[] {
  if (androidPublicRelease) return [];
  if (platform !== "web" && platform !== "android" && platform !== "ios") return [];
  return SEARCH_CATEGORIES.filter(category => {
    switch (category.source) {
      case "tmdb": return true;
      case "mangaupdates": return mangaUpdatesAvailability(platform).productionEnabled;
      case "kitsu": return kitsuAvailability(platform).enabled;
    }
  });
}

/** A known future destination is not permission to activate an adapter or screen. */
export function searchResultDestination(category: SearchCategory, result: ProviderSearchResult):
  `/tmdb/movie/${string}` | `/tmdb/tv/${string}` | `/mangaupdates/series/${string}` | `/kitsu/anime/${string}` | null {
  const { reference } = result;
  if (reference.provider !== category.source) return null;
  if (category.id === "anime" && category.source === "kitsu") {
    try { return `/kitsu/anime/${assertKitsuReference(reference)}`; } catch { return null; }
  }
  if (category.id === "movie" || category.id === "tv") {
    if (category.source !== "tmdb" || reference.resourceNamespace !== category.id) return null;
    try {
      const canonical = createTmdbProviderReference(category.id, reference.externalId);
      if (canonical.externalId !== reference.externalId) return null;
      return category.id === "movie" ? `/tmdb/movie/${canonical.externalId}` : `/tmdb/tv/${canonical.externalId}`;
    } catch { return null; }
  }
  if ((category.id !== "manga" && category.id !== "manhwa" && category.id !== "manhua") ||
      category.source !== "mangaupdates" || reference.resourceNamespace !== "series" ||
      reference.externalId.trim() !== reference.externalId) return null;
  try { return `/mangaupdates/series/${canonicalSeriesId(reference.externalId)}`; }
  catch { return null; }
}

export type ResolvedSearchCategory = Readonly<{
  category: SearchCategory;
  capability: ProviderSearchCapability;
  destination: (result: ProviderSearchResult) => ReturnType<typeof searchResultDestination>;
}>;

export function resolveProductionSearchCategory(
  id: SearchCategoryId,
  platform: string,
  tmdb: Readonly<{ movie: ProviderSearchCapability; tv: ProviderSearchCapability }>,
  mangaUpdates?: Readonly<{ manga: ProviderSearchCapability; manhwa: ProviderSearchCapability; manhua: ProviderSearchCapability }>,
  kitsu?: ProviderSearchCapability,
): ResolvedSearchCategory | null {
  const category = productionSearchCategories(platform).find(candidate => candidate.id === id);
  if (!category) return null;
  const capability = category.id === "movie" || category.id === "tv" ? tmdb[category.id]
    : category.id === "anime" ? kitsu : mangaUpdates?.[category.id];
  if (!capability) return null;
  return { category, capability, destination: result => searchResultDestination(category, result) };
}
