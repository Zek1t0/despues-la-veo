const assert = require("node:assert/strict");
const { performance } = require("node:perf_hooks");
const { fixture, createV6 } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { commitMangaDexInventory } = require("../../../src/storage/mangaDexInventory.ts");
const { readMangaDexSummary } = require("../../../src/storage/mangaDexLocalProjection.ts");
const { readLocalUnitPage, prepareGranularInterval, saveGranularNavigation } = require("../../../src/storage/granularLocalNavigation.ts");
const { state, setGranularDecisions } = require("../../../src/storage/granularRepo.ts");
const { parseMangaDexAggregate } = require("../../../src/providers/mangadex/editorialChapters.ts");

const scope = { source:"mangadex", ownerId:"mu", mangaId:"14000000-0000-4000-8000-000000000001" };
const sizes = [224,245,560,5000];
const median = values => values.sort((a,b)=>a-b)[1].toFixed(2);
async function measure(action) {
  const samples = [];
  for (let i=0;i<3;i++) {
    const start=performance.now();
    await action();
    samples.push(performance.now()-start);
  }
  return Number(median(samples));
}
async function run(size){
  const { db, sqlite, close }=fixture();
  try {
    createV6({sqlite});
    await evolveDatabaseSchema(db,6);
    await db.runAsync("UPDATE saved_titles SET primary_format='webtoon' WHERE id='mu'");
    await db.runAsync("INSERT INTO media_provider_references VALUES('mangadex','manga',?,'mu')",scope.mangaId);
    const chapters={};
    for(let i=1;i<=size;i++){
      const id=`15000000-0000-4000-8000-${String(i).padStart(12,"0")}`;
      const other=`16000000-0000-4000-8000-${String(i).padStart(12,"0")}`;
      const chapter=i%17===0?`${i}.5`:String(i);
      chapters[chapter]={chapter,id,others:[other],count:2};
    }
    const aggregate=parseMangaDexAggregate({result:"ok",volumes:{none:{volume:"none",chapters}}},scope.mangaId);
    const first=await commitMangaDexInventory(scope,aggregate,0,db);
    assert.equal(first.known.length,size);
    await db.runAsync(`INSERT INTO granular_decisions SELECT owner_id,id,1,'2025-01-02',1,1 FROM granular_units
      WHERE owner_id='mu' AND sort_whole%2=0`);
    const samples=new Map();
    let calls=0,maxWindow=0;
    const traced={...db};
    for(const method of ["getFirstAsync","getAllAsync","runAsync"]){
      traced[method]=async(sql,...args)=>{
        calls++;
        if(/ORDER BY.+ LIMIT \? OFFSET \?|count\(CASE WHEN|row_number\(\)|FROM granular_unit_references r\s+JOIN granular_units|AS rangeEligible/.test(sql.replace(/\n/g," "))){
          if(!samples.has(sql))samples.set(sql,sqlite.prepare("EXPLAIN QUERY PLAN "+sql).all(...args).map(row=>row.detail));
        }
        const result=await db[method](sql,...args);
        if(sql.includes("LIMIT ? OFFSET ?")) maxWindow=Math.max(maxWindow,result.length);
        return result;
      };
    }
    const lastPage=Math.ceil(size/40);
    const last=(await readLocalUnitPage(scope,{},40,lastPage,db)).rows.at(-1);
    await saveGranularNavigation(scope,last.id,lastPage,db);
    const identity=await measure(async()=>{assert.equal((await commitMangaDexInventory(scope,aggregate,first.revision,traced)).known.length,size);});
    const identityCalls=calls/3;
    const summary=await measure(async()=>{assert.equal((await readMangaDexSummary(scope,traced)).marked,Math.floor(size/2));});
    const window=await measure(async()=>{assert.equal((await readLocalUnitPage(scope,{},40,1,traced)).rows.length,40);});
    const anchor=await measure(async()=>{assert.equal((await readLocalUnitPage(scope,{},40,"restore",traced)).page,lastPage);});
    const range=await measure(async()=>{assert.equal((await prepareGranularInterval(scope,[last.id],[],traced)).ids.length,Math.ceil(size/2));});
    const markStart=performance.now();
    const current=(await readLocalUnitPage(scope,{status:"pending"},40,1,traced));
    await setGranularDecisions(scope.ownerId,(await state(db,scope.ownerId)).revision,
      current.rows.map(row=>({unitId:row.id,expectedRevision:row.revision??null,marked:true,consumedOn:null})),traced);
    assert.equal((await readMangaDexSummary(scope,db)).marked,Math.floor(size/2)+40);
    assert.equal(maxWindow,40);
    console.log(JSON.stringify({size,identity,identityCalls,summary,window,anchor,range,mark40:Number((performance.now()-markStart).toFixed(2)),maxWindow,
      ...(size===5000?{plans:[...samples.values()]}:{})}));
  }finally{close();}
}
(async()=>{for(const size of sizes)await run(size);})().catch(error=>{console.error(error);process.exitCode=1;});
