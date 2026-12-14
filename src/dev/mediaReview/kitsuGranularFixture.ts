import type { SQLiteDatabase } from "expo-sqlite";
import { createKitsuClient } from "../../providers/kitsu/client";
import { KITSU_DEVELOPMENT_API_BASE } from "../../providers/kitsu/identity";
import { KITSU_DEVELOPMENT_IMAGE_HOSTS } from "../../core/mediaImagePresentation";
import { downloadKitsuInventory } from "../../storage/kitsuInventory";

export const kitsuScenarios = ["12","partial","retained","expired","conflict","long","interval"] as const;
export type KitsuScenario = typeof kitsuScenarios[number];
export const kitsuTestAnime = "5678";
export const kitsuTestSource = "kitsu:5678";
export const kitsuFixtureSize = (scenario: KitsuScenario) => scenario === "long" ? 5000 : scenario === "interval" ? 1020 : scenario === "partial" ? 380 : 12;
const ownerId = "TEST-S3";

export async function prepareKitsuGranularFixture(db: SQLiteDatabase, scenario: KitsuScenario, stress = false, profileSize?:number,
  failFirstRefresh=false) {
  const count = profileSize ?? kitsuFixtureSize(scenario);
  let returned = count;
  let now = Date.now() - (scenario === "expired" ? 8 * 86400000 : 0);
  const path = "/anime/5678/episodes";
  let totalRequests=0;
  const client = createKitsuClient({
    apiBase: KITSU_DEVELOPMENT_API_BASE,
    fetchImplementation: async () => { throw Error("TEST solo usa fixtures locales."); },
    timing: { now: () => now, wait: async delay => { now += delay; } },
    metadataOptions: { imagePolicy: KITSU_DEVELOPMENT_IMAGE_HOSTS },
    editorial: { access: { mode: "test", fixtureFetch: async raw => {
      const url = new URL(String(raw));
      if (url.pathname.endsWith(path)) {
        const offset = Number(url.searchParams.get("page[offset]"));
        const data = Array.from({ length: Math.max(0, Math.min(20, returned - offset)) }, (_, step) => {
          const index = offset + step;
          return { id: String(index + 20001), type: "episodes", attributes: {
            number: index === 1 || index === 2 ? 2.5 : index === 4 ? null : index + 1,
            relativeNumber: index + 101, canonicalTitle: index === 4 ? null : index === 3 ? "TEST · Episodio 4: Un título editorial largo para revisar cómo se acomoda en el mosaico y en la lista" : "TEST · Episodio " + (index + 1),
            airdate: index < 8 && scenario !== "conflict" ? "2020-01-01" : "2099-12-01",
            synopsis: index === 4 ? null : "TEST · Sinopsis revelada",
            thumbnail: index === 0 ? { original: "https://media.kitsu.app/test.png" } : null,
            length: index === 4 ? null : 24,
          } };
        });
        const next = offset + data.length;
        const link = KITSU_DEVELOPMENT_API_BASE + path + "?page%5Blimit%5D=20&page%5Boffset%5D=" + next;
        return Response.json({ data, meta: { count: returned }, links: { next: next < returned ? link : null } });
      }
      if (++totalRequests===2&&failFirstRefresh) return new Response(null,{status:503});
      return Response.json({ data: { id: kitsuTestAnime, type: "anime", attributes: { episodeCount: count } } });
    } } },
  });
  const load = async (...args: Parameters<typeof client.getEpisodeBlock>) => {
    if (scenario === "12") await new Promise(resolve => setTimeout(resolve,650));
    return client.getEpisodeBlock(...args);
  };
  if (scenario === "long" || scenario === "interval") {
    await db.withTransactionAsync(async () => {
      await db.runAsync(`WITH RECURSIVE seq(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM seq WHERE n<?)
        INSERT INTO granular_units SELECT printf('11111111-1111-4111-8111-%012d',n),?,NULL,
        json_object('kind','episode','number',n,'relativeNumber',n+100,'seasonNumber',NULL),
        printf('TEST · Episodio %d',n),3,0,0,'000000',0 FROM seq`, count, ownerId);
      await db.runAsync(`WITH RECURSIVE seq(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM seq WHERE n<?)
        INSERT INTO granular_unit_references SELECT ?,printf('11111111-1111-4111-8111-%012d',n),'kitsu','anime',?,'episode',CAST(n+20000 AS TEXT)
        FROM seq`, count, ownerId, kitsuTestAnime);
      if (scenario === "long") {
        const episodes = Array.from({length:count}, (_, index) => {
          const number = index + 1;
          return {
            reference:{provider:"kitsu",parentNamespace:"anime",parentId:kitsuTestAnime,namespace:"episode",externalId:String(20000+number)},
            number,relativeNumber:number+100,seasonNumber:null,title:`TEST · Episodio ${number}`,titles:[],
            synopsis:`TEST · Sinopsis del episodio ${number}`,thumbnail:number%4===1?"https://media.kitsu.app/test.png":null,
            durationMinutes:24,airDate:{date:number<=(stress?2000:4000)?"2020-01-01":"2099-12-01",provider:"kitsu",field:"airdate"},
            observedAt:now,
          };
        });
        await db.runAsync("INSERT INTO granular_guide_snapshots VALUES(?,?,'',0,1,?,'partial',?,'[]')",ownerId,
          `kitsu:anime:${kitsuTestAnime}`,now,JSON.stringify({kind:"kitsu-episodes",
            evidence:{checkedAt:now,declaredTotal:count,relationshipCount:count,observedCount:count,traversal:"terminal"},
            episodes,observedIds:episodes.map(episode=>episode.reference.externalId),conflicts:[],continuation:null}));
      }
      if (scenario === "interval") await db.execAsync(`CREATE TEMP TRIGGER fixture_partition_error BEFORE INSERT ON granular_decisions
        WHEN NEW.unit_id='11111111-1111-4111-8111-000000000510'
        BEGIN SELECT RAISE(ABORT,'Fallo TEST en el segundo lote'); END`);
    });
  }
  if (scenario === "conflict") {
    const id = "11111111-1111-4111-8111-000000008888";
    const second = "11111111-1111-4111-8111-000000008889";
    const third = "11111111-1111-4111-8111-000000008890";
    const groupA = "11111111-1111-4111-8111-000000008891";
    const groupB = "11111111-1111-4111-8111-000000008892";
    await db.runAsync("INSERT INTO granular_groups VALUES(?,?,'manual','TEST A'),(?,?,'manual','TEST B')",groupA,ownerId,groupB,ownerId);
    await db.runAsync(`INSERT INTO granular_units VALUES(?,?,?,?,'Histórica con grupo A',1,2,4,'000000',0),
      (?,?,?,?,'Histórica con grupo B',2,0,2,'500000',0)`,
      second,ownerId,groupA,JSON.stringify({mode:"season-episode",season:2,episode:4}),
      third,ownerId,groupB,JSON.stringify({mode:"chapter",chapter:"2.5"}));
    await db.runAsync(`INSERT INTO granular_unit_references VALUES(?,?,'kitsu','anime',?,'episode','20002'),
      (?,?,'tmdb','tv','1234','episode','777'),(?,?,'kitsu','anime',?,'episode','20003')`,
      ownerId,second,kitsuTestAnime,ownerId,second,ownerId,third,kitsuTestAnime);
    await db.runAsync("INSERT INTO granular_units VALUES(?,?,NULL,?,'TEST · Unidad histórica',3,0,0,'000000',0)",
      id,ownerId,JSON.stringify({mode:"special",label:"Histórica"}));
    await db.runAsync("INSERT INTO granular_unit_references VALUES(?,?,'kitsu','anime',?,'episode','20001')",ownerId,id,kitsuTestAnime);
  }
  if (scenario === "retained" || scenario === "expired") {
    const scope = { ownerId, animeId:kitsuTestAnime };
    await downloadKitsuInventory(scope,"web","refresh",new AbortController().signal,{db,load});
    if (scenario === "retained") {
      returned = 0;
      await downloadKitsuInventory(scope,"web","refresh",new AbortController().signal,{db,load});
    }
  }
  return { load };
}
