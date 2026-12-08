const assert = require("node:assert/strict");
const { fixture } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { prepareGranularInterval, prepareGranularReset, createGranularIntervalConfirmation,
  readLocalUnitPage, saveGranularNavigation } = require("../../../src/storage/granularLocalNavigation.ts");
const { setGranularDecisions, state } = require("../../../src/storage/granularRepo.ts");

const ownerId = "TEST-S4";
const group = "10000000-0000-4000-8000-000000000001";
const id = n => "20000000-0000-4000-8000-" + String(n).padStart(12,"0");
const scope = { source:"tmdb", ownerId, seriesId:"8", season:1, group, language:"es-AR" };
global.fetch = () => { throw Error("Fixture sin red"); };

async function verify() {
  const f=fixture(), counts=[];
  try {
    await evolveDatabaseSchema(f.db,0);
    await f.db.runAsync(`INSERT INTO saved_titles(id,medium,primary_format,title,status,tags_json,created_at,updated_at)
      VALUES(?,'audiovisual','tv','Fixture S4','watching','[]',1,1)`,ownerId);
    await f.db.runAsync("INSERT INTO media_provider_references VALUES('tmdb','tv','8',?)",ownerId);
    await f.db.runAsync("INSERT INTO granular_groups VALUES(?,?,'season','Temporada TEST')",group,ownerId);
    await f.db.withTransactionAsync(async()=>{
      await f.db.runAsync(`WITH RECURSIVE n(v) AS (VALUES(1) UNION ALL SELECT v+1 FROM n WHERE v<5000)
        INSERT INTO granular_units SELECT printf('20000000-0000-4000-8000-%012d',v),?,?,
        json_object('mode','season-episode','season',1,'episode',v),printf('Título editorial %d',v),1,1,v,'000000',0 FROM n`,ownerId,group);
      await f.db.runAsync(`INSERT INTO granular_unit_references SELECT owner_id,id,'tmdb','tv','8','episode',CAST(sort_whole AS TEXT)
        FROM granular_units WHERE owner_id=?`,ownerId);
      await f.db.runAsync("INSERT INTO granular_units VALUES(?,?,NULL,?,'Mi episodio',0,0,1,'000000',0)",id(5001),ownerId,
        JSON.stringify({mode:"episode",episode:1}));
      const members=Array.from({length:5000},(_,i)=>({id:String(i+1),unitId:id(i+1),number:i+1,
        title:"Título editorial "+(i+1),airDate:i>=4000?"2099-07-01":"2020-01-01",overview:"Sinopsis TEST",runtime:24,image:null}));
      await f.db.runAsync("INSERT INTO granular_guide_snapshots VALUES(?,'8','es-AR',1,1,?,'partial',?,'[]')",ownerId,Date.now(),
        JSON.stringify({members}));
    });
    const db={...f.db,getAllAsync:async(sql,...args)=>{
      const rows=await f.db.getAllAsync(sql,...args);
      if(sql.includes("LIMIT ? OFFSET ?"))counts.push(rows.length);
      return rows;
    }};
    const page=await readLocalUnitPage(scope,{},40,125,db);
    assert.equal(page.total,5000);
    assert.equal(page.rows[0].id,id(4961));
    await saveGranularNavigation(scope,page.rows[0].id,page.page,db);
    const reopened=fixture(f.file);
    try {
      assert.equal((await readLocalUnitPage(scope,{},40,"restore",reopened.db)).page,125);
      assert.equal((await readLocalUnitPage(scope,{query:"Título editorial 49"},40,"restore",reopened.db)).page,2);
    } finally { reopened.close(); }
    assert.deepEqual(counts,[40]);
    const range=await prepareGranularInterval(scope,[id(4002),id(4000)],[],db);
    assert.equal(range.partial,true);
    assert.deepEqual(range.ids.map(x=>[x.unitId,x.airDate]),[[id(4000),"2020-01-01"],[id(4001),"2099-07-01"],[id(4002),"2099-07-01"]]);
    const run=createGranularIntervalConfirmation(range,db);
    await assert.rejects(run.execute([]),/futuros/);
    assert.equal(run.status().confirmedUnits,0);
    const rev=(await state(db,ownerId)).revision;
    await setGranularDecisions(ownerId,rev,[{unitId:id(5001),expectedRevision:null,marked:true,consumedOn:"2024-02-29"}],db);
    await assert.rejects(run.execute([id(4001),id(4002)]),/revisión/i);
    const fresh=await prepareGranularInterval(scope,[id(4002),id(4000)],[],db);
    assert.equal((await createGranularIntervalConfirmation(fresh,db).execute([id(4001),id(4002)])).confirmedUnits,3);
    assert.equal((await readLocalUnitPage(scope,{status:"marked"},40,1,db)).total,3);
    const reset=await prepareGranularReset(scope,[],db);
    assert.equal((await createGranularIntervalConfirmation(reset,db).execute([])).confirmedUnits,3);
    assert.equal((await readLocalUnitPage(scope,{status:"marked"},40,1,db)).total,0);
    assert.equal((await readLocalUnitPage({source:"manual",ownerId},{status:"marked"},40,1,db)).rows[0].consumed_on,"2024-02-29");
    console.log("PASS TMDB 5000: ventana de 40, búsqueda, ancla offline, rango inverso, futuros, revisión externa y desmarcado aislado.");
  } finally { f.close(); }
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
