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
INSERT INTO saved_titles VALUES('local','Serie','watching','audiovisual','series','anime');
INSERT INTO media_provider_references VALUES('local','tmdb','tv','100');`);
db.exec(require("../../../src/storage/granularSchema.ts").GRANULAR_SCHEMA_SQL);
const group="00000000-0000-0000-0000-000000000001", unit="00000000-0000-0000-0000-000000000002";
db.prepare("INSERT INTO granular_groups VALUES(?,'local','season','Especiales')").run(group);
db.prepare("INSERT INTO granular_group_references VALUES('local',?,'tmdb','tv','100','season','200')").run(group);
db.prepare("INSERT INTO granular_units VALUES(?,'local',?,?,'Especial',1,0,0,'000000',0)").run(unit,group,JSON.stringify({mode:"season-episode",season:0,episode:0}));
db.prepare("INSERT INTO granular_unit_references VALUES('local',?,'tmdb','tv','100','episode','300')").run(unit);
const now=Date.UTC(2024,0,10);
const query={interval:releaseCalendarInterval("2024-01-01","2024-02-01"),filters:{statuses:["watching"],kinds:["episode-air"]},now};
const database={async getAllAsync(sql,...params){return db.prepare(sql).all(...params)}};
function guide(language,date,checked=now,status="accredited",issues=[],id="200",indexChecked=checked) {
  db.prepare("INSERT OR REPLACE INTO granular_guide_indices VALUES('local','100',?,?,?)").run(language,indexChecked,JSON.stringify([{id,number:0,count:1}]));
  db.prepare("INSERT OR REPLACE INTO granular_guide_snapshots VALUES('local','100',?,0,1,?,?,?,?)").run(language,checked,status,
    JSON.stringify({guide:{id:"200",number:0},members:[{id:"300",number:0,unitId:unit,airDate:date}]}),JSON.stringify(issues));
}
(async()=>{
  guide("es","2024-01-12",now-1); guide("en","2024-01-13");
  let events=await readReleaseCalendar(query,database);
  assert.equal(events.length,1); assert.equal(events[0].localDay,"2024-01-13"); assert.equal(events[0].evidence.validity,"current");
  const key=releaseEventKey(events[0]);
  guide("en","2024-02-03"); assert.equal((await readReleaseCalendar(query,database)).length,0);
  guide("en","2024-01-14",now,"partial",["contador pendiente"]); events=await readReleaseCalendar(query,database);
  assert.equal(releaseEventKey(events[0]),key); assert.equal(events[0].evidence.validity,"current");
  guide("es","2024-01-12",now); assert.equal((await readReleaseCalendar(query,database)).length,0);
  db.exec("DELETE FROM granular_guide_snapshots WHERE language='es'");
  guide("en","2024-01-14",now-GUIDE_VALIDITY_MS); events=await readReleaseCalendar(query,database); assert.equal(events[0].evidence.validity,"expired");
  guide("en","2024-01-14",now,"partial",["incompatible"],"999"); events=await readReleaseCalendar(query,database); assert.equal(events[0].evidence.validity,"indeterminate");
  // R01: text is diagnostic only. Structural disagreement remains significant even with innocuous diagnostics.
  guide("en","2024-01-14",now,"partial",["incompatible"]);
  assert.equal((await readReleaseCalendar(query,database))[0].evidence.validity,"current");
  guide("en","2024-01-14",now,"partial",["contador pendiente"],"999");
  assert.equal((await readReleaseCalendar(query,database))[0].evidence.validity,"indeterminate");
  guide("en","2024-01-14",now,"accredited",[],"200",now-GUIDE_VALIDITY_MS);
  assert.equal((await readReleaseCalendar(query,database))[0].evidence.validity,"expired");
  guide("en","2024-01-14",now,"accredited");
  db.prepare("UPDATE granular_guide_indices SET payload=?").run(JSON.stringify([{id:"200",number:0,count:2}]));
  assert.equal((await readReleaseCalendar(query,database))[0].evidence.validity,"indeterminate");
  guide("en","2024-01-14",now,"partial");
  const conflictGroup="00000000-0000-0000-0000-000000000003", conflictUnit="00000000-0000-0000-0000-000000000004";
  db.prepare("INSERT INTO granular_groups VALUES(?,'local','season','Especiales alternativos')").run(conflictGroup);
  db.prepare("INSERT INTO granular_group_references VALUES('local',?,'tmdb','tv','100','season','201')").run(conflictGroup);
  db.prepare("INSERT INTO granular_units VALUES(?,'local',?,?,'Otro',1,0,1,'000000',0)").run(conflictUnit,conflictGroup,JSON.stringify({mode:"season-episode",season:0,episode:1}));
  db.prepare("INSERT INTO granular_unit_references VALUES('local',?,'tmdb','tv','100','episode','301')").run(conflictUnit);
  assert.equal((await readReleaseCalendar(query,database))[0].evidence.validity,"indeterminate");
  db.prepare("DELETE FROM granular_units WHERE id=?").run(conflictUnit);
  db.prepare("DELETE FROM granular_groups WHERE id=?").run(conflictGroup);
  // R02: valid JSON containing malformed members must preserve the valid episode.
  guide("en","2024-01-14",now,"partial");
  const malformed=JSON.parse(db.prepare("SELECT payload FROM granular_guide_snapshots").get().payload);
  malformed.members.push(null,17,"{not JSON",[],{}, {id:"300",unitId:"wrong",number:0,airDate:"2024-01-14"});
  db.prepare("UPDATE granular_guide_snapshots SET payload=?").run(JSON.stringify(malformed));
  events=await readReleaseCalendar(query,database);
  assert.equal(events.length,1); assert.equal(releaseEventKey(events[0]),key);
  guide("en",null); assert.equal((await readReleaseCalendar(query,database)).length,0);
  guide("en","2024-01-14"); db.exec("UPDATE granular_units SET retired=1"); assert.equal((await readReleaseCalendar(query,database)).length,0);
  db.close(); console.log("PASS 1.3: TMDB identity, correction, languages, validity, conflicts, specials and retired units.");
})().catch(e=>{console.error(e);process.exitCode=1});
