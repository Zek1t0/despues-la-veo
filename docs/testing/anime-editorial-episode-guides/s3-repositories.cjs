const assert = require("node:assert/strict");
const { fixture } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { readKitsuInventory, readKitsuWindow, downloadKitsuInventory } = require("../../../src/storage/kitsuInventory.ts");
const { resolveGranularRangeSelection, readLocalUnitPage, hasPendingGranularInterval, prepareGranularInterval, prepareGranularReset, createGranularIntervalConfirmation, readHistoricalUnitDates, saveGranularNavigation } =
  require("../../../src/storage/granularLocalNavigation.ts");
const { readGranularSource, saveGranularSource } = require("../../../src/storage/granularLocalNavigation.ts");
const { prepareKitsuGranularFixture } = require("../../../src/dev/mediaReview/kitsuGranularFixture.ts");

const ownerId = "TEST-S3", animeId = "5678", scope = {ownerId, animeId};
const local = {...scope, source:"kitsu"};
const history = {ownerId, source:"history"};
const uid = n => "11111111-1111-4111-8111-" + String(n).padStart(12,"0");
global.fetch = () => { throw Error("TEST sin red"); };

async function seed(db) {
  await evolveDatabaseSchema(db,0);
  await db.runAsync(`INSERT INTO saved_titles(id,medium,content_family,primary_format,title,status,tags_json,created_at,updated_at)
    VALUES(?,'audiovisual','anime','tv','TEST','watching','[]',1,1)`, ownerId);
  await db.runAsync("INSERT INTO media_provider_references VALUES('kitsu','anime',?,?),('tmdb','tv','1234',?)",animeId,ownerId,ownerId);
}

async function main() {
  const long = fixture(), historic = fixture();
  try {
    await seed(long.db);
    await prepareKitsuGranularFixture(long.db,"long");
    const actualBytes = long.sqlite.prepare("SELECT length(CAST(payload AS BLOB)) AS bytes FROM granular_guide_snapshots").get().bytes;
    const reads = [];
    const db = {...long.db};
    for (const method of ["getFirstAsync","getAllAsync"]) db[method] = async (sql,...args) => {
      const result = await long.db[method](sql,...args);
      reads.push({sql, rows:Array.isArray(result)?result.length:Number(!!result)});
      return result;
    };
    async function navigate(filter, page, now=Date.now()) {
      const summary = await readKitsuInventory(scope,db,now);
      const window = await readLocalUnitPage(local,filter,40,page,db);
      const metadata = await readKitsuWindow(scope,window.rows.map(row=>row.id),db,now);
      assert.equal(metadata.size,window.rows.length);
      assert.ok(window.rows.length <= 40);
      return {summary,window,metadata};
    }
    const loadStart = performance.now();
    const first = await navigate({},1);
    const initialMs = Math.round(performance.now()-loadStart);
    assert.equal(first.summary.observed,5000);
    assert.equal(first.summary.future,1000);
    assert.equal(first.metadata.get(uid(1)).episode.synopsis,"TEST · Sinopsis del episodio 1");
    const payloadReads = () => reads.filter(entry=>entry.sql.startsWith("SELECT payload,revision,status,checked_at")).length;
    const aggregateReads = () => reads.filter(entry=>entry.sql.includes("COALESCE(sum(observed)")).length;
    assert.equal(payloadReads(),1);
    assert.equal(aggregateReads(),1);
    const initialReads=reads.length;
    reads.length=0;
    const navigationStart=performance.now();
    const last=await navigate({status:"pending"},125);
    assert.equal(last.window.rows[0].id,uid(4961));
    await saveGranularNavigation(local,uid(4961),125,db);
    assert.equal((await navigate({query:"Episodio 49"},"restore")).window.page,2);
    assert.equal((await navigate({query:"Episodio 50"},"restore")).window.page,1);
    assert.equal((await navigate({},"restore")).window.page,125);
    assert.equal(payloadReads(),0);
    assert.equal(aggregateReads(),0);
    assert.equal(Math.max(...reads.map(read=>read.rows)),40);
    console.log(JSON.stringify({episodes:5000,actualBytes,initialReads,navigationReads:reads.length,
      navigationOperations:4,navigationPayloadReads:payloadReads(),navigationAggregateReads:aggregateReads(),maxReturnedRows:40,initialMs,navigationMs:Math.round(performance.now()-navigationStart)}));
    const beforeRange=await readLocalUnitPage(local,{},40,1,long.db);
    const example=await resolveGranularRangeSelection(local,[uid(2),uid(5)],beforeRange.revision,long.db);
    assert.deepEqual(example.map(row=>row.id),[uid(2),uid(3),uid(4),uid(5)]);
    const selection=await resolveGranularRangeSelection(local,[uid(3200),uid(3198)],beforeRange.revision,long.db);
    assert.deepEqual(selection.map(row=>row.id),[uid(3198),uid(3199),uid(3200)]);
    assert.ok(selection.every(row=>row.marked!==1));
    assert.equal((await readLocalUnitPage(local,{},40,1,long.db)).revision,beforeRange.revision);
    const between=await prepareGranularInterval(local,[uid(3200),uid(3198)],[],long.db);
    assert.deepEqual(between.ids.map(unit=>unit.unitId),[uid(3198),uid(3199),uid(3200)]);
    await createGranularIntervalConfirmation(between,long.db).execute([]);
    assert.equal((await prepareGranularInterval(local,[uid(3198),uid(3200)],[],long.db)).ids.length,0);
    const markedRange=await readLocalUnitPage(local,{},40,1,long.db);
    const again=await resolveGranularRangeSelection(local,[uid(3198),uid(3200)],markedRange.revision,long.db);
    assert.ok(again.every(row=>row.marked===1));
    const mixed=await resolveGranularRangeSelection(local,[uid(3197),uid(3200)],markedRange.revision,long.db);
    assert.deepEqual(mixed.map(row=>row.marked===1),[false,true,true,true]);
    await assert.rejects(resolveGranularRangeSelection(local,[uid(3198),uid(3200)],beforeRange.revision,long.db),/Cambió el inventario/);
    assert.equal(await hasPendingGranularInterval(local,[uid(3200)],long.db),true);
    await createGranularIntervalConfirmation(await prepareGranularReset(local,[],long.db),long.db).execute([]);
    const plan=await prepareGranularInterval(local,[uid(5000)],[uid(5000)],long.db);
    assert.equal(plan.ids.length,5000);
    const allowed=plan.ids.filter(unit=>unit.airDate==="2099-12-01").map(unit=>unit.unitId);
    const confirm=createGranularIntervalConfirmation(plan,long.db);
    await assert.rejects(confirm.execute([]),/episodios futuros/);
    const progress=[];
    await confirm.execute(allowed,value=>{progress.push(value.confirmedUnits);});
    assert.deepEqual(progress,Array.from({length:10},(_,i)=>(i+1)*500));
    await assert.rejects(confirm.execute(allowed),/ya fue iniciada/);
    const reset=await prepareGranularReset(local,[uid(5000)],long.db);
    assert.equal(reset.hidden,4999);
    assert.equal((await createGranularIntervalConfirmation(reset,long.db).execute([])).confirmedUnits,5000);
    const { touch } = require("../../../src/storage/granularRepo.ts");
    const concurrentPlan=await prepareGranularInterval(local,[uid(1020)],[],long.db);
    const concurrent=createGranularIntervalConfirmation(concurrentPlan,long.db);
    await assert.rejects(concurrent.execute([],async value=>{
      if(value.confirmedUnits===500)await touch(long.db,ownerId);
    }),/revisi[oó]n/i);
    assert.equal(concurrent.status().confirmedUnits,500);
    assert.equal(concurrent.status().pendingUnits,520);
    const clear=await prepareGranularReset(local,[],long.db);
    await createGranularIntervalConfirmation(clear,long.db).execute([]);
    console.log("PASS 5000 marcas/desmarcas en diez transacciones, autorización de futuros y detención ante una revisión externa.");
    const reopened=fixture(long.file);
    try {
      assert.equal((await readLocalUnitPage(local,{status:"pending",query:"Episodio 49"},40,"restore",reopened.db)).page,2);
      assert.equal((await readLocalUnitPage(local,{},40,"restore",reopened.db)).page,125);
    } finally { reopened.close(); }
    const checked=first.summary.evidence.checkedAt;
    const expired=await navigate({},125,checked+7*86400000);
    assert.equal(expired.summary.future,0);
    assert.equal(expired.summary.retainedDates.future,1000);
    assert.equal(expired.metadata.get(uid(4961)).retained,true);
    assert.equal((await navigate({},125,checked-1)).summary.stale,true);
    assert.equal((await navigate({},125,checked+1)).summary.future,1000);
    await long.db.runAsync("UPDATE granular_guide_snapshots SET payload=json_set(payload,'$.episodes[4960].observedAt',?),revision=revision+1",checked-100);
    const individual=await navigate({},125,checked+7*86400000-50);
    assert.equal(individual.summary.stale,false);
    assert.equal(individual.summary.future,999);
    assert.equal(individual.metadata.get(uid(4961)).retained,true);
    assert.equal(individual.metadata.get(uid(4962)).retained,false);
    await long.db.runAsync("DELETE FROM granular_unit_references WHERE entity_id=?",uid(4961));
    await long.db.runAsync("DELETE FROM granular_units WHERE id=?",uid(4961));
    assert.equal((await navigate({query:"Episodio 49"},"restore")).window.page,3);
    const dated = await navigate({announcedAfter:"2026-12-06"},25);
    assert.equal(dated.window.total,999);
    assert.equal(dated.window.rows.length,39);
    // Import invalidation advances the snapshot header and invalidates the read projection.
    await long.db.runAsync("UPDATE granular_guide_snapshots SET status='stale',revision=revision+1");
    assert.equal((await navigate({},125)).summary.future,0);

    await seed(historic.db);
    const options = await prepareKitsuGranularFixture(historic.db,"conflict");
    await downloadKitsuInventory(scope,"web","refresh",new AbortController().signal,{...options,db:historic.db});
    const rows = await readLocalUnitPage(history,{},40,1,historic.db);
    assert.deepEqual(new Set(rows.rows.map(row=>JSON.parse(row.coordinate).mode)),new Set(["special","season-episode","chapter"]));
    assert.equal(new Set(rows.rows.map(row=>row.group_id)).size,3);
    assert.equal(historic.sqlite.prepare("SELECT count(*) AS n FROM granular_unit_references WHERE entity_id=?").get(uid(8889)).n,2);
    for (const row of rows.rows) await assert.rejects(
      prepareGranularInterval(history,[row.id],rows.rows.map(unit=>unit.id),historic.db),/no está disponible/);
    assert.deepEqual([...await readHistoricalUnitDates(ownerId,[uid(8888),uid(8889),uid(8890)],historic.db)].sort(),
      [[uid(8888),"2099-12-01"],[uid(8889),"2099-12-01"],[uid(8890),"2099-12-01"]]);
    assert.equal((await readKitsuInventory(scope,historic.db)).durable,9);
    await historic.db.runAsync("INSERT INTO granular_guide_snapshots VALUES(?,'1234','es-AR',2,1,?,'partial',?,'[]')",ownerId,Date.now(),
      JSON.stringify({members:[{id:"777",unitId:uid(8889),airDate:"2099-12-31"}]}));
    assert.equal((await readHistoricalUnitDates(ownerId,[uid(8889)],historic.db)).get(uid(8889)),"2099-12-31");
    const groupA=uid(8891), groupB=uid(8892);
    for (const [n,group,season] of [[8901,groupA,null],[8902,groupB,null],[8903,groupA,1],[8904,groupB,2]]) {
      await historic.db.runAsync("INSERT INTO granular_units VALUES(?,?,?,?,?, ?,?,?,?,0)",
        uid(n),ownerId,group,JSON.stringify(season?{mode:"season-episode",season,episode:1}:{mode:"episode",episode:1}),
        null,season?1:0,season??0,1,"000000");
      if(season)await historic.db.runAsync("INSERT INTO granular_unit_references VALUES(?,?,'tmdb','tv','1234','episode',?)",ownerId,uid(n),String(n));
    }
    const {setGranularDecisions,state}=require("../../../src/storage/granularRepo.ts");
    const kit=(await readLocalUnitPage(local,{},40,1,historic.db)).rows[0].id;
    const all=[uid(8901),uid(8902),uid(8903),uid(8904),kit,uid(8889)];
    await historic.db.runAsync("INSERT INTO personal_title_progress VALUES (?,1,'season-episode',3,10,NULL,NULL,42)",ownerId);
    await setGranularDecisions(ownerId,(await state(historic.db,ownerId)).revision,
      all.map(unitId=>({unitId,marked:true,consumedOn:"2024-02-29",expectedRevision:null})),historic.db);
    const personalState=()=>["granular_units","granular_decisions","personal_title_progress"].map(table=>
      historic.sqlite.prepare(`SELECT * FROM ${table}`).all());
    const beforeSource=personalState();
    const beforeRevision=(await state(historic.db,ownerId)).revision;
    for(const source of [{source:"manual",season:0,group:groupA},{source:`kitsu:${animeId}`,season:0},{source:"1234",season:2}]){
      await saveGranularSource(ownerId,source,historic.db);
      const disk=fixture(historic.file);
      try{
        assert.deepEqual(await readGranularSource(ownerId,disk.db),source);
        assert.equal(await readGranularSource("other-title",disk.db),null);
      }finally{disk.close();}
    }
    assert.deepEqual(personalState(),beforeSource);
    assert.equal((await state(historic.db,ownerId)).revision,beforeRevision);
    console.log("PASS fuente por título, temporada y grupo al reabrir SQLite, sin cambios de progreso.");
    const resetScope=async (target, ids)=>{
      const operation=await prepareGranularReset(target,[],historic.db);
      assert.deepEqual(operation.ids.map(unit=>unit.unitId),ids);
      await createGranularIntervalConfirmation(operation,historic.db).execute([]);
    };
    await assert.rejects(prepareGranularReset(history,[],historic.db),/histórico/);
    await assert.rejects(prepareGranularInterval({ownerId,source:"manual"},[uid(8901),uid(8902)],[],historic.db),/mismo grupo/);
    await resetScope({ownerId,source:"manual",group:groupA},[uid(8901)]);
    await resetScope({ownerId,source:"tmdb",seriesId:"1234",season:1,group:groupA},[uid(8903)]);
    await resetScope(local,[kit]);
    assert.equal(historic.sqlite.prepare("SELECT count(*) n FROM granular_decisions WHERE marked=1 AND consumed_on='2024-02-29'").get().n,3);
    await resetScope({ownerId,source:"manual"},[uid(8902)]);
    assert.equal(historic.sqlite.prepare("SELECT count(*) n FROM granular_decisions WHERE marked=1 AND consumed_on='2024-02-29'").get().n,2);
    assert.equal(historic.sqlite.prepare("SELECT count(*) n FROM granular_decisions WHERE marked=0 AND consumed_on IS NULL").get().n,4);
    assert.equal(historic.sqlite.prepare("SELECT count(*) n FROM personal_title_progress WHERE updated_at=42").get().n,1);
    console.log("PASS desmarcado aislado por fuente, temporada y grupo, fechas y cursor.");
    if (process.argv[2]) {
      const { updateMediaMetadataWithDb, selectMetadataSourceWithDb } = require("../../../src/storage/mediaMetadataRepo.ts");
      const { getLibraryBackupExportData } = require("../../../src/storage/libraryBackupExport.ts");
      const { createLibraryBackupV12 } = require("../../../src/core/libraryBackupV12.ts");
      await updateMediaMetadataWithDb(historic.db,ownerId,{version:1,provenance:{
        reference:{provider:"kitsu",resourceNamespace:"anime",externalId:animeId},normalizerVersion:1,
        fetchedAt:null,checkedAt:null,sourceUpdatedAt:null},fields:{sensitive:true}},Date.now());
      await selectMetadataSourceWithDb(historic.db,ownerId,{provider:"kitsu",resourceNamespace:"anime",externalId:animeId},Date.now());
      const appearance={status:"unavailable",reason:"pending"};
      const data=await getLibraryBackupExportData(appearance,historic.db);
      require("node:fs").writeFileSync(process.argv[2],JSON.stringify(createLibraryBackupV12(
        data.items,data.pins,appearance,undefined,data)));
    }
    console.log("PASS R02–R04: historial aislado, fechas de referencias, ancla filtrada, caché y vigencia.");
  } finally { long.close(); historic.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
