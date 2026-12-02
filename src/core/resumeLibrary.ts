import type { PersonalProgress } from "./personalProgress";
import type { SavedTitleWithProviderReferences } from "./savedTitle";

export function selectResumeTitles(
  visibleTitles: readonly SavedTitleWithProviderReferences[],
  progress: Readonly<Record<string, PersonalProgress>>,
  granularUpdatedAt: Readonly<Record<string, number>>,
) {
  return visibleTitles.filter(item => item.status === "watching").map(item => {
    const manual = progress[item.id]?.updatedAt;
    const granular = Object.prototype.hasOwnProperty.call(granularUpdatedAt, item.id)
      ? granularUpdatedAt[item.id] : undefined;
    const recency = manual === undefined ? granular : granular === undefined ? manual : Math.max(manual, granular);
    return { item, recency: recency ?? item.updatedAt };
  }).sort((a, b) => b.recency - a.recency || (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0))
    .map(({ item }) => item);
}
