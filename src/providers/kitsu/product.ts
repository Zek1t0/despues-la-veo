import { KITSU_DEVELOPMENT_IMAGE_HOSTS } from "../../core/mediaImagePresentation";
import type { ProviderReference } from "../../core/providerReference";
import type { ProviderSearchCapability } from "../providerContracts";
import { kitsuAvailability } from "./availability";
import { createKitsuClient, type KitsuClient } from "./client";
import { KitsuError } from "./errors";
import { assertKitsuReference, canonicalAnimeId, KITSU_DEVELOPMENT_API_BASE } from "./identity";
import { mapKitsuSearchResult } from "./mapping";
import type { KitsuEpisodeScope } from "./editorialEpisodes";
import type { KitsuEpisodeAction } from "./editorialOperation";
let shared: KitsuClient | undefined;
function enabled(platform: string) {
  if (!kitsuAvailability(platform).enabled) throw new KitsuError("unavailable");
}
function client(platform: string) {
  return shared ??= createKitsuClient({
    fetchImplementation: (input, init) => globalThis.fetch(input, init), apiBase: KITSU_DEVELOPMENT_API_BASE,
    metadataOptions: { imagePolicy: KITSU_DEVELOPMENT_IMAGE_HOSTS }, editorial: { access: { mode: "development", platform } },
  });
}
export function createKitsuSearchCapability(injected: KitsuClient): ProviderSearchCapability {
  return { search: async (query, signal) => (await injected.searchAnime(query, 0, signal)).map(mapKitsuSearchResult) };
}
export function kitsuProductSearch(platform: () => string): ProviderSearchCapability {
  return { search: async (query, signal) => { const current = platform(); enabled(current); return createKitsuSearchCapability(client(current)).search(query, signal); } };
}
export async function loadKitsuProductDetail(id: string, platform: string, signal?: AbortSignal) {
  canonicalAnimeId(id); enabled(platform); return client(platform).getAnime(id, signal);
}
export async function loadKitsuProductEpisodeBlock(scope: KitsuEpisodeScope, platform: string,
  action?: KitsuEpisodeAction, signal?: AbortSignal) {
  enabled(platform);
  return client(platform).getEpisodeBlock(scope, action, signal);
}
export function localKitsuSources(references: readonly ProviderReference[], platform: string) {
  return references.flatMap(reference => {
    if (reference.provider !== "kitsu") return [];
    try {
      const id = assertKitsuReference(reference);
      return [{ label: "Datos: Kitsu", sourceUrl: `${KITSU_DEVELOPMENT_API_BASE}/anime/${id}`, reference,
        destination: kitsuAvailability(platform).enabled ? `/kitsu/anime/${id}` as const : null }];
    } catch { return []; }
  });
}
