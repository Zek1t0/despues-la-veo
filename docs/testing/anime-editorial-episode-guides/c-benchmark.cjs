const { createHash } = require("node:crypto");
const os = require("node:os");
const { fixture } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { prepareKitsuGranularFixture } = require("../../../src/dev/mediaReview/kitsuGranularFixture.ts");
const { readKitsuInventory, readKitsuWindow } = require("../../../src/storage/kitsuInventory.ts");
const { readLocalUnitPage, saveGranularNavigation, resolveGranularRangeSelection } = require("../../../src/storage/granularLocalNavigation.ts");
const { setGranularDecisions } = require("../../../src/storage/granularRepo.ts");
const ownerId = "TEST-S3", animeId = "5678", scope = { ownerId, animeId }, local = { ...scope, source: "kitsu" };
const now = new Date("2026-12-12T12:00:00Z").getTime();
const uid = n => "11111111-1111-4111-8111-" + String(n).padStart(12,"0");
const samples = Number(process.argv[2] ?? 3);
global.fetch = () => { throw Error("TEST sin red"); };

async function measure(size) {
  const { db: connection, sqlite, close } = fixture();
  const results = {}, plans = {}, timings = {}, transactions = {};
  let phase = null, phaseStart = 0;
  const db = { ...connection };
  if(process.env.C_TRACE_TRANSACTIONS==="1")db.withTransactionAsync=async work=>{
    const label=phase;
    const entered=performance.now();
    let began=entered, ended=entered;
    await connection.withTransactionAsync(async()=>{
      began=performance.now();
      await work();
      ended=performance.now();
    });
    if(label)(transactions[label]??=[]).push({
      toTransactionMs:entered-phaseStart, beginMs:began-entered, bodyMs:ended-began, commitMs:performance.now()-ended,
    });
  };
  for (const method of ["getFirstAsync","getAllAsync","runAsync"]) db[method] = async (sql,...args) => {
    const start = performance.now();
    const result = await connection[method](sql,...args);
    const kind = sql.includes("sum(observed)") ? "editorial" :
      sql.includes("row_number()") ? "anchor" : sql.includes("ORDER BY") && sql.includes("LIMIT ? OFFSET ?") ? "window" :
      sql.startsWith("SELECT count(*) AS total") ? "count" : sql.startsWith("SELECT payload,revision") ? "snapshot" : null;
    if (kind) {
      if(phase)(timings[phase] ??= []).push({ kind, ms: performance.now()-start, rows: Array.isArray(result) ? result.length : Number(!!result) });
      if (!plans[kind]) plans[kind] = sqlite.prepare("EXPLAIN QUERY PLAN "+sql).all(...args).map(row=>row.detail);
    }
    return result;
  };
  const timed = async (label, work) => {
    phase = label;
    phaseStart = performance.now();
    try {
      const value = await work();
      (results[label] ??= []).push(performance.now()-phaseStart);
      return value;
    } finally { phase=null; }
  };
  try {
    await evolveDatabaseSchema(connection,0);
    await connection.runAsync(`INSERT INTO saved_titles(id,medium,content_family,primary_format,title,status,tags_json,created_at,updated_at)
      VALUES(?,'audiovisual','anime','tv','TEST','watching','[]',1,1)`,ownerId);
    await connection.runAsync("INSERT INTO media_provider_references VALUES('kitsu','anime',?,?)",animeId,ownerId);
    await prepareKitsuGranularFixture(connection,"long");
    await connection.runAsync("DELETE FROM granular_unit_references WHERE entity_id>?",uid(size));
    await connection.runAsync("DELETE FROM granular_units WHERE id>?",uid(size));
    const { payload } = sqlite.prepare("SELECT payload FROM granular_guide_snapshots").get();
    const cache = JSON.parse(payload);
    const checkedAt = now-60_000;
    cache.episodes = cache.episodes.slice(0,size).map(episode=>({...episode,observedAt:checkedAt}));
    cache.observedIds = cache.observedIds.slice(0,size);
    cache.evidence = {...cache.evidence,checkedAt,declaredTotal:size,relationshipCount:size,observedCount:size};
    await connection.runAsync("UPDATE granular_guide_snapshots SET checked_at=?,payload=?",checkedAt,JSON.stringify(cache));
    const last = Math.ceil(size/40);
    await saveGranularNavigation(local,uid(size),last,connection);
    const digest = createHash("sha256");
    for(let i=0;i<samples;i++){
      const cold = {...db};
      const summary = await timed("coldSummary",()=>readKitsuInventory(scope,cold,now));
      const page = await timed("restore",()=>readLocalUnitPage(local,{},40,"restore",db));
      const jump = await timed("jump",()=>readLocalUnitPage(local,{status:"pending"},40,last,db));
      const search = await timed("search",()=>readLocalUnitPage(local,{query:"Episodio 1"},40,1,db));
      await timed("windowMetadata",()=>readKitsuWindow(scope,jump.rows.map(row=>row.id),db,now));
      const selected = await timed("rangeSelection",()=>resolveGranularRangeSelection(local,[uid(2),uid(5)],page.revision,db));
      await timed("mark",()=>setGranularDecisions(ownerId,page.revision,[{unitId:uid(1),marked:true,consumedOn:null,expectedRevision:null}],db));
      const marked = await timed("markedSummary",()=>readKitsuInventory(scope,cold,now));
      const markedPage = await readLocalUnitPage(local,{status:"marked"},40,1,db);
      const row = markedPage.rows[0];
      await timed("unmark",()=>setGranularDecisions(ownerId,markedPage.revision,[{unitId:row.id,marked:false,consumedOn:null,expectedRevision:row.revision}],db));
      await connection.runAsync("DELETE FROM granular_decisions WHERE unit_id=?", row.id);
      if(process.env.C_TRACE_TRANSACTIONS==="1"){
        // Queue a read of the same scope behind an ordinary guide aggregate
        // and two other window reads, as happens during projection reloads.
        const blockers=[
          readKitsuInventory(scope,{...connection},now),
          readLocalUnitPage(local,{status:"pending"},40,last,connection),
          readLocalUnitPage(local,{query:"Episodio 1"},40,1,connection),
        ];
        await timed("queuedRestore",()=>readLocalUnitPage(local,{},40,"restore",db));
        await Promise.all(blockers);
      }
      digest.update(JSON.stringify([summary.durable,summary.future,marked.marked,selected.map(row=>row.id),
        ...[page,jump,search].map(window=>[window.page,window.total,window.rows.map(row=>row.id)])]));
    }
    const stats = values => {
      const sorted = [...values].sort((a,b)=>a-b), mid = Math.floor(sorted.length/2);
      return { median: sorted.length%2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2, min: sorted[0], max: sorted.at(-1), samples:values };
    };
    return { size, digest:digest.digest("hex"), plans,timings,transactions,
      operations:Object.fromEntries(Object.entries(results).map(([k,v])=>[k,stats(v)])) };
  } finally { close(); }
}
(async()=>{
  const output=[];
  for(const size of [12,500,5000])output.push(await measure(size));
  console.log(JSON.stringify({node:process.version,sqlite:process.versions.sqlite,platform:process.platform,cpu:os.cpus()[0].model,samples,output},null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
