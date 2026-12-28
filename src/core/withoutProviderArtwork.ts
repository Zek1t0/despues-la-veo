import type { SavedTitleWithProviderReferences } from "./savedTitle";

/** Redact the portable copy while retaining provenance and leaving the database untouched. */
export function withoutProviderArtwork(item: SavedTitleWithProviderReferences): SavedTitleWithProviderReferences {
  const state = item.metadataState;
  if (!state) return { ...item, posterUrl: null };
  return {
    ...item,
    posterUrl: null,
    metadataState: {
      ...state,
      baseline: { ...state.baseline, snapshot: { ...state.baseline.snapshot, posterUrl: null } },
      documents: state.documents.map(document => {
        const { posterImages, bannerImages, ...fields } = document.metadata.fields;
        return {
          ...document,
          ...(document.snapshot ? { snapshot: { ...document.snapshot, posterUrl: null } } : {}),
          metadata: { ...document.metadata, fields },
        };
      }),
    },
  };
}
