const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { DatabaseSync } = require("node:sqlite");
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,filename);
const load = name => require("../../../src/"+name+".ts");
const {evolveDatabaseSchema,DATABASE_SCHEMA_VERSION} = load("storage/databaseSchema");
const {readCalendarArtwork} = load("storage/calendarArtworkRepo");
const {readReleaseCalendarProjection,readUpcomingReleases} = load("storage/releaseCalendarRepo");
const {calendarDayMarkers,calendarMonth,calendarArtworkKey} = load("core/releaseCalendarPresentation");
const {publishLibraryInvalidation,observeLibraryProjection} = load("storage/libraryInvalidation");
const {readActivityPageWithDb} = load("storage/libraryActivityRepo");
const {DEFAULT_RELEASE_CALENDAR_FILTERS} = load("core/releaseCalendar");

process.env.TZ="UTC";
const now=Date.UTC(2025,0,15,12), today="2025-01-15";
const day=n=>new Date(now+n*86400000).toISOString().slice(0,10);
const uuid=n=>"00000000-0000-0000-0000-"+String(n).padStart(12,"0");
const statuses=["planned","watching","done","dropped"];
globalThis.fetch=()=>{throw Error("Unexpected remote request");};

async function fixture(count) {
  const sql=new DatabaseSync(":memory:");
  let trace=[], monitor=false;
  function execute(kind,statement,args=[]) {
    const start=performance.now();
    if(monitor)assert.match(statement.trim(),/^(SELECT|WITH)\b/i,statement);
    const result=kind==="exec"?sql.exec(statement):sql.prepare(statement)[kind](...args);
    if(monitor)trace.push({kind,rows:Array.isArray(result)?result.length:Number(!!result),ms:performance.now()-start,label:
      statement.includes("feed.memberUnits")?"MangaDex":statement.includes("relevant_series")?"TMDB":statement.includes("e.value episode")?"Kitsu":statement.includes("observation_summary")?"coverage":"other"});
    return result;
  }
  const db={
    async getAllAsync(s,...args){return execute("all",s,args.flat());},
    async getFirstAsync(s,...args){return execute("get",s,args.flat())??null;},
    async runAsync(s,...args){return execute("run",s,args.flat());},
    async execAsync(s){execute("exec",s);},
    async withTransactionAsync(work){sql.exec("BEGIN");try{await work();sql.exec("COMMIT");}catch(e){sql.exec("ROLLBACK");throw e;}},
  };
  await evolveDatabaseSchema(db,0);
  assert.equal(sql.prepare("PRAGMA user_version").get().user_version,DATABASE_SCHEMA_VERSION);
  const run=(s,...params)=>sql.prepare(s).run(...params);
  sql.exec("BEGIN");
  let units=0;
  const ref=(owner,unit,provider,ns,externalId,id)=>run("INSERT INTO granular_unit_references VALUES(?,?,?,?,?,?,?)",owner,unit,provider,ns,externalId,provider==="mangadex"?"chapter":"episode",id);
  for(let i=0;i<count;i++){
    const owner="work-"+i, p=i%5;
    const provider=p===4?"mangadex":p===3?"kitsu":"tmdb", ns=["movie","tv","tv","anime","manga"][p];
    const ext=p===4?uuid(i+1):String(1000+i), format=["movie","tv","tv","tv",null][p];
    run("INSERT INTO saved_titles(id,title,medium,content_family,primary_format,status,tags_json,notes,personal_rating,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",owner,owner,p===4?"comic":"audiovisual",p===4?"manga":p===3?"anime":null,format,statuses[Math.floor(i/5)%4],"[]","nota TEST",80,now,now);
    run("INSERT INTO media_provider_references VALUES(?,?,?,?)",provider,ns,ext,owner);
    const reference={provider,resourceNamespace:ns,externalId:ext};
    const provenance={reference,normalizerVersion:1,fetchedAt:now,checkedAt:now,sourceUpdatedAt:null};
    if(p!==4)run("INSERT INTO media_metadata VALUES(?,?,?,?,1,?,?,?,NULL,1)",owner,provider,ns,ext,JSON.stringify({metadata:{version:1,provenance,fields:{startDate:day(i%3-1),posterImages:null}}}),now,now);
    if(p===0 || p===2)continue; // Movie and series without a snapshot.
    const group=uuid(100000+i), guideId=String(2000+i);
    if(p===1){
      run("INSERT INTO granular_groups VALUES(?,?,'season','Temporada 1')",group,owner);
      run("INSERT INTO granular_group_references VALUES(?,?,?,?,?,?,?)",owner,group,provider,ns,ext,"season",guideId);
    }
    const episodes=[], members=[], memberUnits=[], publications=[], known=[];
    for(let j=0;j<100;j++){
      const unit=uuid(200000+i*100+j), externalId=String(100000+i*100+j), date=day(j-30);
      const coordinate=p===1?{mode:"season-episode",season:1,episode:j+1}:p===3?{kind:"episode",number:j+1}:{kind:"chapter",number:String(j+1),volume:null};
      run("INSERT INTO granular_units VALUES(?,?,?,?,?,?,?,?,'000000',0)",unit,owner,p===1?group:null,JSON.stringify(coordinate),null,p===4?2:1,p===1?1:0,j+1);
      units++;
      if(j===0)run("INSERT INTO granular_decisions VALUES(?,?,1,?,?,1)",owner,unit,day(-1),now);
      if(p!==4)ref(owner,unit,provider,ns,ext,externalId);
      if(p===1)members.push({id:externalId,number:j+1,unitId:unit,airDate:date});
      if(p===3)episodes.push({reference:{provider,parentNamespace:ns,parentId:ext,namespace:"episode",externalId},number:j+1,airDate:{date,provider,field:"airdate"},observedAt:now});
      if(p===4){
        known.push(unit);
        for(const [offset,language] of [[0,"es"],[1,"en"]]){
          const publication=uuid(300000+i*200+j*2+offset);
          ref(owner,unit,provider,ns,ext,publication);
          memberUnits.push([publication,unit]);
          publications.push({reference:{provider,parentNamespace:ns,parentId:ext,namespace:"chapter",externalId:publication},translatedLanguage:language,publicationDate:date+"T12:00:00Z"});
        }
      }
    }
    if(p===1){
      for(const language of ["es","en"]){
        run("INSERT INTO granular_guide_indices VALUES(?,?,?,?,?)",owner,ext,language,now,JSON.stringify([{id:guideId,number:1,count:100}]));
        run("INSERT INTO granular_guide_snapshots VALUES(?,?,?,1,1,?,'accredited',?,'[]')",owner,ext,language,now,JSON.stringify({guide:{id:guideId,number:1},members}));
      }
    }else{
      const payload=p===3?{kind:"kitsu-episodes",episodes,observedIds:episodes.map(e=>e.reference.externalId)}:
        {kind:"mangadex-chapters",known,feed:{publications,memberUnits,seen:memberUnits.map(([id])=>id)}};
      run("INSERT INTO granular_guide_snapshots VALUES(?,?,'',0,1,?,'partial',?,'[]')",owner,provider+":"+ns+":"+ext,now,JSON.stringify(payload));
    }
  }
  sql.exec("COMMIT");
  const snapshot=()=>JSON.stringify(sql.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all().map(({name})=>[name,sql.prepare('SELECT * FROM "'+name+'" ORDER BY rowid').all()]));
  const before=snapshot(), changes=sql.prepare("SELECT total_changes() n").get().n;
  monitor=true;
  const query={now,interval:calendarMonth(today).interval,filters:DEFAULT_RELEASE_CALENDAR_FILTERS};
  async function measure(label,work){
    const samples=[];
    for(let i=0;i<4;i++){
      trace=[];
      const start=performance.now(), output=await work();
      samples.push({ms:performance.now()-start, reads:trace.length, rows:trace.reduce((sum,r)=>sum+r.rows,0), output, sqlite:trace.map(({label,ms,rows})=>[label,Number(ms.toFixed(1)),rows])});
    }
    const steady=samples.slice(1).sort((a,b)=>a.ms-b.ms)[1];
    console.log(JSON.stringify({count,units,label,...steady,ms:Number(steady.ms.toFixed(2))}));
    return steady;
  }
  let projection;
  const month=await measure("month",async()=>{projection=await readReleaseCalendarProjection(query,db);return projection.rows.length;});
  assert.deepEqual(new Set(projection.events.map(e=>e.workReference.provider)),new Set(["tmdb","kitsu","mangadex"]));
  assert.ok(projection.events.some(e=>e.localDay<today)&&projection.events.some(e=>e.localDay>today));
  assert.ok(projection.coverage.some(c=>c.savedTitleId==="work-2"&&c.kind==="episode-air"&&c.coverage==="unknown"));
  assert.ok(projection.rows.some(row=>row.event.kind==="translation-publication"&&row.members.length===2));
  assert.ok(projection.events.every(e=>e.localDay>=query.interval.from&&e.localDay<query.interval.until));
  assert.ok(projection.events.every(e=>query.filters.statuses.includes(e.status)));
  const presentation=await measure("agenda+art",async()=>{
    const agenda=projection.rows.filter(row=>row.event.localDay===today);
    const markers=calendarDayMarkers(projection.rows);
    const ids=JSON.parse(calendarArtworkKey(agenda,true,"android"));
    const artwork=await readCalendarArtwork(ids,db);
    assert.equal(artwork.size,ids.length);
    assert.equal(calendarArtworkKey(agenda,true,"web"),null);
    assert.equal(calendarArtworkKey(agenda,false,"android"),null);
    return {agenda:agenda.length,days:markers.size,artwork:artwork.size};
  });
  const next=await measure("next-month",async()=>(await readReleaseCalendarProjection({...query,interval:calendarMonth("2025-02-01").interval},db)).rows.length);
  const summary=await measure("summary+art",async()=>{
    const upcoming=await readUpcomingReleases(now,db);
    assert.equal(upcoming.rows.length,3);
    const art=await readCalendarArtwork(JSON.parse(calendarArtworkKey(upcoming.rows,true,"android")),db);
    return {rows:upcoming.rows.length,artwork:art.size};
  });
  assert.deepEqual([month.reads,presentation.reads,next.reads,summary.reads],[5,1,5,6]);
  if(count===20){
    await readActivityPageWithDb(db,"all",undefined,40,now);
    let applied;
    const stop=observeLibraryProjection(()=>readReleaseCalendarProjection({...query,filters:{statuses,languages:["es"]}},db),value=>{applied=value});
    publishLibraryInvalidation(["work-1"]);
    await stop.refresh();stop();
    assert.ok(applied.events.filter(e=>e.kind==="translation-publication").every(e=>e.language==="es"));
  }
  assert.equal(sql.prepare("SELECT total_changes() n").get().n,changes);
  assert.equal(snapshot(),before);
  sql.close();
}
(async()=>{await fixture(20);await fixture(500);console.log("PASS mixed evidence, read budgets and database invariance");})().catch(error=>{console.error(error);process.exitCode=1;});
