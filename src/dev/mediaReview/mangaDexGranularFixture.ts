import { commitMangaDexInventory } from "../../storage/mangaDexInventory";
import { saveGranularSource } from "../../storage/granularLocalNavigation";
import { state } from "../../storage/granularRepo";
import type { ProgressDatabase } from "../../storage/personalProgressRepo";
import { parseMangaDexAggregate } from "../../providers/mangadex/editorialChapters";

export const mangaDexTestId = "12000000-0000-4000-8000-000000000001";
export async function prepareMangaDexGranularFixture(db: ProgressDatabase, ownerId: string) {
  const volume = "1";
  const chapters = Object.fromEntries(Array.from({ length: 44 }, (_, index) => {
    const chapter = index === 1 ? "2.5" : String(index + 1);
    return [chapter, { chapter, id: `13000000-0000-4000-8000-${String(index + 1).padStart(12,"0")}`,
      others: [], count: 1, isUnavailable: index === 1 }];
  }));
  await commitMangaDexInventory({ ownerId, mangaId: mangaDexTestId },
    parseMangaDexAggregate({ result: "ok", volumes: { [volume]: { volume, chapters } } }, mangaDexTestId),
    (await state(db, ownerId)).revision, db);
  await saveGranularSource(ownerId, { source: `mangadex:${mangaDexTestId}`, season: 0 }, db);
}
