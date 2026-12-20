const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { DatabaseSync } = require("node:sqlite");
process.env.TZ="America/New_York";
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,filename);
const {readReleaseCalendar} = require("../../../src/storage/releaseCalendarRepo.ts");
const {releaseCalendarInterval,groupReleaseCalendarEvents,releaseEventKey} = require("../../../src/core/releaseCalendar.ts");
const db = new DatabaseSync(":memory:");
const id=n=>"00000000-0000-0000-0000-"+String(n).padStart(12,"0");
const manga=id(1), chapter=id(2), other=id(3), publications=[id(11),id(12),id(13),id(14),id(15)];
db.exec(`CREATE TABLE saved_titles(id TEXT PRIMARY KEY,title TEXT,status TEXT,medium TEXT,primary_format TEXT,content_family TEXT);
CREATE TABLE media_provider_references(saved_title_id TEXT,provider TEXT,resource_namespace TEXT,external_id TEXT);
CREATE TABLE media_metadata(saved_title_id TEXT,provider TEXT,resource_namespace TEXT,external_id TEXT,document_json TEXT,metadata_changed_at INTEGER);
INSERT INTO saved_titles VALUES('local','Manga','watching','comic','manga','manga');`);
db.prepare("INSERT INTO media_provider_references VALUES('local','mangadex','manga',?)").run(manga);
db.exec(require("../../../src/storage/granularSchema.ts").GRANULAR_SCHEMA_SQL);
for(const unit of [chapter,other]) db.prepare("INSERT INTO granular_units VALUES(?,'local',NULL,?,'Capítulo',2,0,1,'000000',0)").run(unit,JSON.stringify({kind:"chapter",number:"1",volume:null}));
const mappings=publications.map((pub,i)=>[pub,i===3?other:chapter]);
for(const [pub,unit] of mappings) db.prepare("INSERT INTO granular_unit_references VALUES('local',?,'mangadex','manga',?,'chapter',?)").run(unit,manga,pub);
const now=Date.UTC(2024,2,10);
const query={interval:releaseCalendarInterval("2024-03-09","2024-03-12"),filters:{statuses:["watching"]},now};
const database={async getAllAsync(sql,...params){return db.prepare(sql).all(...params)}};
const dates=["2024-03-10T05:00:00Z","2024-03-10T06:00:00Z","2024-03-10T04:59:59Z","2024-03-10T07:00:00Z","2024-03-11T04:00:00Z"];
const payload={kind:"mangadex-chapters",known:[chapter,other],unavailable:[other],feed:{memberUnits:mappings,seen:publications,
  publications:publications.map((externalId,i)=>({reference:{provider:"mangadex",parentNamespace:"manga",parentId:manga,namespace:"chapter",externalId},
    publicationDate:dates[i],translatedLanguage:["es","en","es","es",null][i]}))}};
function snapshot(value=payload,issues=[]) {
  db.prepare("INSERT OR REPLACE INTO granular_guide_snapshots VALUES('local',?,'',0,1,?,'partial',?,?)").run("mangadex:manga:"+manga,now,JSON.stringify(value),JSON.stringify(issues));
}
(async()=>{
  snapshot();
  const events=await readReleaseCalendar(query,database);
  assert.equal(events.length,5); assert.ok(events.every(e=>e.kind==="translation-publication"&&e.evidence.validity==="indeterminate"));
  assert.equal(new Set(events.map(releaseEventKey)).size,5);
  assert.equal(events[0].localDay,"2024-03-09"); assert.equal(events[4].localDay,"2024-03-11");
  const rows=groupReleaseCalendarEvents(events,query);
  assert.equal(rows.length,4); assert.equal(rows[1].members.length,2); assert.equal(rows[2].event.unavailable,true);
  const spanish={...query,filters:{...query.filters,languages:["es"]}};
  assert.equal(groupReleaseCalendarEvents(events,spanish).length,3);
  assert.equal(groupReleaseCalendarEvents(events,spanish)[1].members.length,1);
  assert.equal(groupReleaseCalendarEvents(events,{...query,filters:{...query.filters,languages:[null]}}).length,1);
  snapshot(payload,[chapter]); assert.equal((await readReleaseCalendar(query,database)).length,1);
  snapshot({...payload,feed:{...payload.feed,memberUnits:[...mappings,[publications[0],other]]}});
  assert.equal((await readReleaseCalendar(query,database)).length,4);
  // R02: malformed publications and member tuples are isolated from valid siblings.
  snapshot({...payload,feed:{...payload.feed,
    publications:[...payload.feed.publications,null,17,"{broken",[],{}, {reference:{externalId:publications[0]}}],
    memberUnits:[...mappings,null,7,"[not JSON",{},[]]}});
  assert.equal((await readReleaseCalendar(query,database)).length,5);
  snapshot({...payload,feed:{...payload.feed,memberUnits:"not an array"}});
  assert.equal((await readReleaseCalendar(query,database)).length,0);
  db.close(); console.log("PASS 1.5: individual MangaDex publications, qualified membership, local days, language filtering, groups and ambiguity.");
})().catch(e=>{console.error(e);process.exitCode=1});
