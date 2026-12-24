const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { DatabaseSync } = require("node:sqlite");
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);
const { calendarArtworkKey, releaseRowCoverage } = require("../../../src/core/releaseCalendarPresentation.ts");
const { readCalendarArtwork } = require("../../../src/storage/calendarArtworkRepo.ts");
const rows = ["b", "a", "a"].map(savedTitleId => ({ event: { savedTitleId } }));
assert.equal(calendarArtworkKey(rows, true, "android"), '["a","b"]');
assert.equal(calendarArtworkKey(rows, false, "android"), null);
assert.equal(calendarArtworkKey(rows, true, "web"), null);
assert.equal(calendarArtworkKey([], true, "ios"), null);
const workReference = { provider: "tmdb", resourceNamespace: "tv", externalId: "9" };
const event = { savedTitleId: "a", kind: "episode-air", workReference };
const wrong = { ...event, workReference: { ...workReference, resourceNamespace: "movie" }, coverage: "partial" };
const right = { ...event, workReference: { ...workReference }, coverage: "accredited" };
assert.equal(releaseRowCoverage(event, [wrong, right]), right);
assert.equal(releaseRowCoverage(event, [wrong, { ...right, savedTitleId:"b" }, { ...right, kind:"work-release" }]), undefined);

(async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE saved_titles(id TEXT PRIMARY KEY,poster_url TEXT);
    CREATE TABLE media_metadata_selection(saved_title_id TEXT,provider TEXT,resource_namespace TEXT,external_id TEXT);
    CREATE TABLE media_provider_references(saved_title_id TEXT,provider TEXT,resource_namespace TEXT,external_id TEXT);
    CREATE TABLE media_metadata(saved_title_id TEXT,provider TEXT,resource_namespace TEXT,external_id TEXT,document_json TEXT);
    INSERT INTO saved_titles VALUES('a','https://image.tmdb.org/t/p/w500/a.jpg'),('b',NULL),('hidden',NULL),('manual',NULL);
    INSERT INTO media_provider_references VALUES('a','tmdb','movie','9'),('a','tmdb','tv','9'),('b','tmdb','movie','10'),('hidden','kitsu','anime','11'),('manual','tmdb','movie','12');
    INSERT INTO media_metadata_selection VALUES('a','tmdb','tv','9'),('manual',NULL,NULL,NULL);
  `);
  const document = { version:1, provenance:{reference:workReference,normalizerVersion:1,fetchedAt:null,checkedAt:null,sourceUpdatedAt:null},fields:{canonicalTitle:"Omitido",posterImages:null} };
  sqlite.prepare("INSERT INTO media_metadata VALUES('a','tmdb','tv','9',?)").run(JSON.stringify({metadata:document}));
  let reads = 0;
  const db = { async getAllAsync(sql, ids) {
    reads++;
    assert.deepEqual(JSON.parse(ids), ["a","b","manual"]);
    return sqlite.prepare(sql).all(ids);
  }};
  assert.equal((await readCalendarArtwork([], db)).size, 0);
  const artwork = await readCalendarArtwork(["a","b","a","manual"], db);
  assert.equal(reads,1);
  assert.deepEqual([...artwork.keys()].sort(), ["a","b"]);
  assert.deepEqual(artwork.get("a").metadata.fields, {posterImages:null});
  assert.equal(artwork.get("a").metadata.provenance.reference.resourceNamespace,"tv");
  assert.equal(artwork.get("b").imageProvider,"tmdb");
  sqlite.close();
  console.log("PASS S2-R01/R02: grouped artwork projection, read suppression and qualified coverage.");
})().catch(error => { console.error(error); process.exitCode = 1; });
