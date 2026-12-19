import { commitMangaDexInventory } from "../../storage/mangaDexInventory";
import { saveGranularSource } from "../../storage/granularLocalNavigation";
import { state } from "../../storage/granularRepo";
import type { ProgressDatabase } from "../../storage/personalProgressRepo";
import { parseMangaDexAggregate } from "../../providers/mangadex/editorialChapters";
import { createMangaDexClient } from "../../providers/mangadex/client";

export const mangaDexTestId = "12000000-0000-4000-8000-000000000001";
export const mangaDexTestSeries = "15180124327";
const publicationId = (index:number) => `13000000-0000-4000-8000-${String(index + 1).padStart(12,"0")}`;
function aggregateFixture() {
  const volume = "1";
  const chapters = Object.fromEntries(Array.from({ length: 44 }, (_, index) => {
    const chapter = index === 1 ? "2.5" : String(index + 1);
    return [chapter, { chapter, id: publicationId(index),
      others: [], count: 1, isUnavailable: index === 1 }];
  }));
  return { result: "ok", volumes: { [volume]: { volume, chapters } } };
}

export function createMangaDexFixtureClient(blocked = false) {
  const json = (value:unknown) => new Response(JSON.stringify(value), { headers: { "Content-Type":"application/json" } });
  return createMangaDexClient({access:{mode:"test",fixtureFetch:async input=>{
    const url=new URL(String(input)), path=`/manga/${mangaDexTestId}`;
    if (url.origin !== "https://api.mangadex.org") throw Error("Origen fuera de TEST.");
    if (url.pathname === path) return json({result:"ok",data:{id:mangaDexTestId,type:"manga",
      attributes:{title:{es:"Obra MangaDex TEST"},links:{mu:"6z1uqw7"}}}});
    if (url.pathname === path+"/aggregate") return json(aggregateFixture());
    if (url.pathname === path+"/feed") {
      if (blocked) return new Response("<html>POWBlock TEST</html>",{headers:{"Content-Type":"text/html"}});
      const offset=Number(url.searchParams.get("offset")), total=100;
      return json({result:"ok",response:"collection",limit:20,offset,total,
        data:Array.from({length:Math.min(20,total-offset)},(_,n)=>({id:publicationId(offset+n),type:"chapter",
          relationships:[{id:mangaDexTestId,type:"manga"}],attributes:{title:`Publicación TEST ${offset+n+1}`,
            translatedLanguage:"es",publishAt:"2025-01-02T00:00:00Z",isUnavailable:offset+n===1}}))});
    }
    throw Error("Ruta fuera de TEST.");
  }}});
}

export async function prepareMangaDexGranularFixture(db: ProgressDatabase, ownerId: string) {
  await commitMangaDexInventory({ ownerId, mangaId: mangaDexTestId },
    parseMangaDexAggregate(aggregateFixture(), mangaDexTestId),
    (await state(db, ownerId)).revision, db);
  await saveGranularSource(ownerId, { source: `mangadex:${mangaDexTestId}`, season: 0 }, db);
}
