const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { DatabaseSync } = require("node:sqlite");
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText, filename);
const { readReleaseCalendar } = require("../../../src/storage/releaseCalendarRepo.ts");
const { releaseCalendarInterval, DEFAULT_RELEASE_CALENDAR_FILTERS } = require("../../../src/core/releaseCalendar.ts");
const db = new DatabaseSync(":memory:");
db.exec(`CREATE TABLE saved_titles(id TEXT PRIMARY KEY,title TEXT,status TEXT,medium TEXT,year INTEGER,primary_format TEXT,content_family TEXT);
CREATE TABLE media_provider_references(saved_title_id TEXT,provider TEXT,resource_namespace TEXT,external_id TEXT);
CREATE TABLE media_metadata(saved_title_id TEXT,provider TEXT,resource_namespace TEXT,external_id TEXT,document_json TEXT,metadata_changed_at INTEGER);`);
db.exec(require("../../../src/storage/granularSchema.ts").GRANULAR_SCHEMA_SQL);
const query = { interval: releaseCalendarInterval("2024-01-01","2025-01-01"), filters: DEFAULT_RELEASE_CALENDAR_FILTERS, now: Date.UTC(2024,0,1) };
let reads = 0;
const database = { async getAllAsync(sql,...params) { assert.match(sql.trim(),/^(SELECT|WITH)/); reads++; return db.prepare(sql).all(...params); } };
function title(id,status="planned") { db.prepare("INSERT INTO saved_titles VALUES (?,?,?,'audiovisual',2024,'series','anime')").run(id,id,status); }
function document(id,provider,date,externalId=id, wrongId=externalId) {
  const resource = provider === "tmdb" ? "tv" : "anime";
  db.prepare("INSERT INTO media_provider_references VALUES (?,?,?,?)").run(id,provider,resource,externalId);
  const metadata = { version:1,provenance:{reference:{provider,resourceNamespace:resource,externalId:wrongId},normalizerVersion:1,fetchedAt:null,checkedAt:query.now,sourceUpdatedAt:null},fields:{startDate:date} };
  db.prepare("INSERT INTO media_metadata VALUES (?,?,?,?,?,?)").run(id,provider,resource,externalId,JSON.stringify({metadata}),query.now);
}
(async () => {
  title("planned"); document("planned","tmdb","2024-01-01"); document("planned","kitsu","2024-02-01");
  title("watching","watching"); document("watching","kitsu","2024-02-29");
  title("done","done"); document("done","tmdb","2024-03-01");
  title("dropped","dropped"); document("dropped","tmdb","2024-04-01");
  title("manual"); title("old"); title("wrong"); document("wrong","tmdb","2024-02-01","wrong","other");
  title("invalid"); document("invalid","tmdb","2024-02-30");
  title("year"); document("year","tmdb","2024");
  title("limit"); document("limit","tmdb","2025-01-01");
  title("orphan"); document("orphan","tmdb","2024-08-01"); db.exec("DELETE FROM media_provider_references WHERE saved_title_id='orphan'");
  title("bad"); document("bad","tmdb","2024-08-01"); db.exec("UPDATE media_metadata SET document_json='{' WHERE saved_title_id='bad'");
  const events = await readReleaseCalendar(query,database);
  assert.equal(reads,5);
  assert.deepEqual(events.map(e=>e.savedTitleId),["planned","planned","watching"]);
  assert.equal(events[0].evidence.validity,"indeterminate");
  const all = await readReleaseCalendar({...query,filters:{statuses:["planned","watching","done","dropped"]}},database);
  assert.deepEqual(all.map(e=>e.savedTitleId),["planned","planned","watching","done","dropped"]);
  assert.equal((await readReleaseCalendar({...query,filters:{...query.filters,sources:["kitsu"]}},database)).length,2);
  db.exec("DELETE FROM saved_titles WHERE id='planned'");
  assert.deepEqual((await readReleaseCalendar(query,database)).map(e=>e.savedTitleId),["watching"]);
  db.close();
  console.log("PASS 1.2: metadata, qualified references, status/source/interval, invalid data and deletion.");
})().catch(error=>{console.error(error);process.exitCode=1;});
