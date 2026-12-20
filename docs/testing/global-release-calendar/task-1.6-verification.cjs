const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { DatabaseSync } = require("node:sqlite");
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,filename);
const {readReleaseCalendarProjection,readUpcomingReleases} = require("../../../src/storage/releaseCalendarRepo.ts");
const {upcomingReleaseQuery} = require("../../../src/core/releaseCalendar.ts");
const {GUIDE_VALIDITY_MS} = require("../../../src/core/granularCoverage.ts");
process.env.TZ="America/New_York";
const now=new Date(2024,2,9,12).valueOf();
const db = new DatabaseSync(":memory:");
db.exec(`CREATE TABLE saved_titles(id TEXT PRIMARY KEY,title TEXT,status TEXT,medium TEXT,primary_format TEXT,content_family TEXT);
CREATE TABLE media_provider_references(saved_title_id TEXT,provider TEXT,resource_namespace TEXT,external_id TEXT);
CREATE TABLE media_metadata(saved_title_id TEXT,provider TEXT,resource_namespace TEXT,external_id TEXT,document_json TEXT,metadata_changed_at INTEGER);`);
db.exec(require("../../../src/storage/granularSchema.ts").GRANULAR_SCHEMA_SQL);
for(let i=1;i<=4;i++){
  const id=String(i);
  db.prepare("INSERT INTO saved_titles VALUES(?,?,'planned','audiovisual','series','anime')").run(id,id);
  db.prepare("INSERT INTO media_provider_references VALUES(?,'kitsu','anime',?)").run(id,id);
  const metadata={version:1,provenance:{reference:{provider:"kitsu",resourceNamespace:"anime",externalId:id},normalizerVersion:1,fetchedAt:null,checkedAt:now,sourceUpdatedAt:null},
    fields:{startDate:"2024-03-"+String(8+i).padStart(2,"0")}};
  db.prepare("INSERT INTO media_metadata VALUES(?,'kitsu','anime',?,?,?)").run(id,id,JSON.stringify({metadata}),now);
}
let reads=0, fail=false;
const database={async getAllAsync(sql,...params){assert.match(sql.trim(),/^(SELECT|WITH)/); reads++; if(fail)throw Error("read failed"); return db.prepare(sql).all(...params)}};
const query=upcomingReleaseQuery(now);
assert.equal(query.interval.from,"2024-03-09"); assert.equal(query.interval.until,"2024-04-08");
(async()=>{
  const initial=await readReleaseCalendarProjection(query,database);
  assert.equal(initial.events.length,4); assert.equal(initial.rows.length,4); assert.equal(initial.nextEvidenceChange,null);
  assert.equal(initial.coverage.filter(c=>c.kind==="episode-air"&&c.coverage==="unknown").length,4);
  assert.equal(initial.coverage.filter(c=>c.kind==="work-release"&&c.coverage==="partial").length,4);
  assert.ok(initial.events.every(e=>e.evidence.validity==="indeterminate"));
  assert.equal(reads,5);
  const summary=await readUpcomingReleases(now,database); assert.deepEqual(summary.rows,initial.rows.slice(0,3));
  const unit="00000000-0000-0000-0000-000000000001", externalId="2";
  db.prepare("INSERT INTO granular_units VALUES(?,'1',NULL,?,'Episodio',0,0,0,'000000',0)").run(unit,JSON.stringify({kind:"episode",number:1}));
  db.prepare("INSERT INTO granular_unit_references VALUES('1',?,'kitsu','anime','1','episode',?)").run(unit,externalId);
  const observedAt=now-GUIDE_VALIDITY_MS+100;
  const episode={reference:{provider:"kitsu",parentNamespace:"anime",parentId:"1",namespace:"episode",externalId},number:1,airDate:{date:"2024-03-10",provider:"kitsu",field:"airdate"},observedAt};
  db.prepare("INSERT INTO granular_guide_snapshots VALUES('1','kitsu:anime:1','',0,1,?,'partial',?,'[]')").run(now,JSON.stringify({kind:"kitsu-episodes",episodes:[episode],observedIds:[externalId]}));
  const current=await readReleaseCalendarProjection(query,database);
  assert.equal(current.nextEvidenceChange,now+100);
  assert.equal(current.events.find(e=>e.kind==="episode-air").evidence.validity,"current");
  const retained=await readReleaseCalendarProjection({...query,now:now+100},database);
  assert.equal(retained.events.find(e=>e.kind==="episode-air").evidence.validity,"retained");
  assert.equal(retained.nextEvidenceChange,now+GUIDE_VALIDITY_MS);
  // R02/R03: coverage keeps the next transition even with out-of-range and malformed observations.
  const outOfRange={...episode,reference:{...episode.reference,externalId:"3"},airDate:{...episode.airDate,date:"2024-06-01"},observedAt:now-GUIDE_VALIDITY_MS+50};
  const mixed={kind:"kitsu-episodes",episodes:[episode,outOfRange,"{broken",null,[],{observedAt:"invalid"}],observedIds:[externalId,"3",null,{}]};
  db.prepare("UPDATE granular_guide_snapshots SET payload=?").run(JSON.stringify(mixed));
  const mixedProjection=await readReleaseCalendarProjection(query,database);
  assert.equal(mixedProjection.nextEvidenceChange,now+50);
  assert.equal(mixedProjection.events.filter(e=>e.kind==="episode-air").length,1);
  db.exec("UPDATE granular_guide_snapshots SET payload='{'");
  const corrupt=await readReleaseCalendarProjection(query,database);
  assert.equal(corrupt.events.length,4); assert.equal(corrupt.coverage.filter(c=>c.kind==="episode-air"&&c.coverage==="unknown").length,4);
  fail=true; await assert.rejects(readReleaseCalendarProjection(query,database),/read failed/);
  fail=false; assert.equal((await readReleaseCalendarProjection(query,database)).events.length,4);
  db.close(); console.log("PASS 1.6: shared projection, coverage, summary limit, freshness boundary, corrupt snapshot and retry.");
})().catch(e=>{console.error(e);process.exitCode=1});
