const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { DatabaseSync } = require("node:sqlite");
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,filename);
const {readReleaseCalendar} = require("../../../src/storage/releaseCalendarRepo.ts");
const {releaseCalendarInterval,releaseEventKey} = require("../../../src/core/releaseCalendar.ts");
const {GUIDE_VALIDITY_MS} = require("../../../src/core/granularCoverage.ts");
const db = new DatabaseSync(":memory:");
db.exec(`CREATE TABLE saved_titles(id TEXT PRIMARY KEY,title TEXT,status TEXT,medium TEXT,primary_format TEXT,content_family TEXT);
CREATE TABLE media_provider_references(saved_title_id TEXT,provider TEXT,resource_namespace TEXT,external_id TEXT);
CREATE TABLE media_metadata(saved_title_id TEXT,provider TEXT,resource_namespace TEXT,external_id TEXT,document_json TEXT,metadata_changed_at INTEGER);
INSERT INTO saved_titles VALUES('local','Anime','watching','audiovisual','series','anime');
INSERT INTO media_provider_references VALUES('local','kitsu','anime','100'),('local','tmdb','tv','100');`);
db.exec(require("../../../src/storage/granularSchema.ts").GRANULAR_SCHEMA_SQL);
const unit="00000000-0000-0000-0000-000000000002", group="00000000-0000-0000-0000-000000000003", tmdb="00000000-0000-0000-0000-000000000004";
db.prepare("INSERT INTO granular_units VALUES(?,'local',NULL,?,'Episodio',0,0,0,'000000',0)").run(unit,JSON.stringify({kind:"episode",number:1,relativeNumber:null,seasonNumber:null}));
db.prepare("INSERT INTO granular_unit_references VALUES('local',?,'kitsu','anime','100','episode','300')").run(unit);
db.prepare("INSERT INTO granular_groups VALUES(?,'local','season','Temporada 1')").run(group);
db.prepare("INSERT INTO granular_group_references VALUES('local',?,'tmdb','tv','100','season','200')").run(group);
db.prepare("INSERT INTO granular_units VALUES(?,'local',?,?,'Episodio',1,1,1,'000000',0)").run(tmdb,group,JSON.stringify({mode:"season-episode",season:1,episode:1}));
db.prepare("INSERT INTO granular_unit_references VALUES('local',?,'tmdb','tv','100','episode','300')").run(tmdb);
const now=Date.UTC(2024,0,10), date={date:"2024-01-12",provider:"kitsu",field:"airdate"};
const query={interval:releaseCalendarInterval("2024-01-01","2024-02-01"),filters:{statuses:["watching"],kinds:["episode-air"]},now};
const database={async getAllAsync(sql,...params){return db.prepare(sql).all(...params)}};
const episode={reference:{provider:"kitsu",parentNamespace:"anime",parentId:"100",namespace:"episode",externalId:"300"},number:1,airDate:date,observedAt:now};
function snapshot(value=episode,checked=now,observed=["300"],status="partial") {
  db.prepare("INSERT OR REPLACE INTO granular_guide_snapshots VALUES('local','kitsu:anime:100','',0,1,?,?,?,'[]')").run(checked,status,
    JSON.stringify({kind:"kitsu-episodes",episodes:[value],observedIds:observed,conflicts:[],evidence:{traversal:"partial"}}));
}
(async()=>{
  assert.equal((await readReleaseCalendar(query,database)).length,0);
  snapshot(); let events=await readReleaseCalendar(query,database);
  assert.equal(events.length,1); assert.equal(events[0].evidence.validity,"current");
  const key=releaseEventKey(events[0]);
  snapshot(episode,now-GUIDE_VALIDITY_MS); events=await readReleaseCalendar(query,database); assert.equal(events[0].evidence.validity,"retained");
  snapshot({...episode,observedAt:now-GUIDE_VALIDITY_MS}); events=await readReleaseCalendar(query,database); assert.equal(events[0].evidence.validity,"retained");
  snapshot({...episode,airDate:null,lastKnownAirDate:date}); events=await readReleaseCalendar(query,database); assert.equal(events[0].evidence.validity,"retained");
  snapshot(episode,now,[]); events=await readReleaseCalendar(query,database); assert.equal(events[0].evidence.validity,"retained");
  snapshot({...episode,airDate:{...date,date:"2024-01-13"}}); events=await readReleaseCalendar(query,database); assert.equal(releaseEventKey(events[0]),key); assert.equal(events[0].localDay,"2024-01-13");
  // R02: non-object episode entries must not break valid Kitsu evidence.
  snapshot();
  const malformed=JSON.parse(db.prepare("SELECT payload FROM granular_guide_snapshots WHERE series_id='kitsu:anime:100'").get().payload);
  malformed.episodes.push(null,5,"{broken",[],{}, {reference:{externalId:"300"},airDate:{date:"2024-01-12"}});
  malformed.observedIds.push(null,5,{},[]);
  db.prepare("UPDATE granular_guide_snapshots SET payload=? WHERE series_id='kitsu:anime:100'").run(JSON.stringify(malformed));
  events=await readReleaseCalendar(query,database); assert.equal(events.length,1); assert.equal(releaseEventKey(events[0]),key);
  snapshot();
  db.prepare("INSERT INTO granular_guide_indices VALUES('local','100','es',?,?)").run(now,JSON.stringify([{id:"200",number:1,count:1}]));
  db.prepare("INSERT INTO granular_guide_snapshots VALUES('local','100','es',1,1,?,'accredited',?,'[]')").run(now,
    JSON.stringify({guide:{id:"200",number:1},members:[{id:"300",number:1,unitId:tmdb,airDate:date.date}]}));
  events=await readReleaseCalendar(query,database); assert.equal(events.length,2); assert.notEqual(releaseEventKey(events[0]),releaseEventKey(events[1]));
  db.exec("DELETE FROM granular_guide_snapshots WHERE series_id='kitsu:anime:100'"); assert.equal((await readReleaseCalendar(query,database)).length,1);
  db.close(); console.log("PASS 1.4: Kitsu observations, retained dates, expiry, restoration and source identity.");
})().catch(e=>{console.error(e);process.exitCode=1});
