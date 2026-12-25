const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {fixture,createV6}=require("../enriched-media-metadata/sqlite-fixtures.cjs");
const {evolveDatabaseSchema}=require("../../../src/storage/databaseSchema.ts");
const {updateMediaMetadata}=require("../../../src/storage/mediaMetadataRepo.ts");
const {getLibraryBackupExportData}=require("../../../src/storage/libraryBackupExport.ts");
const {mergeLibraryBackup}=require("../../../src/storage/savedTitlesRepo.ts");
const {createLibraryBackupV13}=require("../../../src/core/libraryBackupV13.ts");
const {parseLibraryBackup}=require("../../../src/core/libraryBackup.ts");
const {readReleaseCalendarProjection,readUpcomingReleases}=require("../../../src/storage/releaseCalendarRepo.ts");
const {upcomingReleaseQuery}=require("../../../src/core/releaseCalendar.ts");

global.fetch=()=>{throw Error("Red fuera del fixture");};

(async()=>{
 const source=fixture(), target=fixture();
 try {
  createV6(source);await evolveDatabaseSchema(source.db,6);
  await evolveDatabaseSchema(target.db,0);
  const now=Date.UTC(2025,0,15,12),date="2025-01-15";
  const reference={provider:"kitsu",resourceNamespace:"anime",externalId:"1"};
  await updateMediaMetadata("kitsu",{version:1,provenance:{reference,normalizerVersion:1,fetchedAt:now,checkedAt:now,sourceUpdatedAt:null},fields:{startDate:date}},now,undefined,source.db);
  const unit=randomUUID(),episode={reference:{provider:"kitsu",parentNamespace:"anime",parentId:"1",namespace:"episode",externalId:"101"},number:1,observedAt:now,airDate:{date,provider:"kitsu",field:"airdate"}};
  await source.db.runAsync("INSERT INTO granular_units VALUES(?,'kitsu',NULL,?,NULL,1,0,1,'000000',0)",unit,JSON.stringify({kind:"episode",number:1,relativeNumber:null,seasonNumber:null}));
  await source.db.runAsync("INSERT INTO granular_unit_references VALUES('kitsu',?,'kitsu','anime','1','episode','101')",unit);
  await source.db.runAsync("INSERT INTO granular_decisions VALUES('kitsu',?,1,?,?,1)",unit,date,now);
  await source.db.runAsync("INSERT INTO personal_title_progress VALUES('kitsu',1,'episode',NULL,2,NULL,NULL,?)",now);
  await source.db.runAsync("INSERT INTO granular_guide_snapshots VALUES('kitsu','kitsu:anime:1','',0,1,?,'partial',?,'[]')",now,JSON.stringify({kind:"kitsu-episodes",episodes:[episode],observedIds:["101"]}));
  assert.equal((await readUpcomingReleases(now,source.db)).events.length,2);
  const appearance={status:"unavailable",reason:"pending"};
  const data=await getLibraryBackupExportData(appearance,source.db);
  const raw=createLibraryBackupV13(data.items,data.pins,appearance,new Date(now).toISOString(),data);
  assert.equal(raw.version,13);
  const parsed=parseLibraryBackup(JSON.stringify(raw));
  assert.equal(parsed.ok,true);
  assert.deepEqual(parsed.payload.invalid,[]);
  await mergeLibraryBackup(parsed.payload,randomUUID,target.db);
  assert.equal(target.sqlite.prepare("PRAGMA user_version").get().user_version,10);
  assert.equal(target.sqlite.prepare("SELECT count(*) n FROM granular_guide_snapshots").get().n,0);
  const restored=await readReleaseCalendarProjection(upcomingReleaseQuery(now),target.db);
  assert.deepEqual(restored.rows.map(row=>row.event.kind),["work-release"]);
  assert.ok(restored.coverage.some(row=>row.kind==="episode-air"&&row.workReference.provider==="kitsu"&&row.coverage==="unknown"));
  assert.equal(target.sqlite.prepare("SELECT marked FROM granular_decisions WHERE unit_id=?").get(unit).marked,1);
  assert.equal(target.sqlite.prepare("SELECT episode FROM personal_title_progress WHERE saved_title_id='kitsu'").get().episode,2);
  assert.deepEqual(target.sqlite.prepare("SELECT status,personal_rating,notes FROM saved_titles WHERE id='kitsu'").get(),source.sqlite.prepare("SELECT status,personal_rating,notes FROM saved_titles WHERE id='kitsu'").get());
  console.log("PASS SQLite V6 → V10, Backup V13 restore, durable decision/progress and reduced coverage.");
 } finally {source.close();target.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
