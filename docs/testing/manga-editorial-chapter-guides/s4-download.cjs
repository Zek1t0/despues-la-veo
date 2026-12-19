const assert=require("node:assert/strict");
const test=require("node:test");
const { fixture,createV6 }=require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema }=require("../../../src/storage/databaseSchema.ts");
const { createMangaDexClient,mangaDexDevelopmentClient,probeMangaDexAndroid }=require("../../../src/providers/mangadex/client.ts");
const { mangaDexAvailability }=require("../../../src/providers/mangadex/availability.ts");
const { downloadMangaDexInventory }=require("../../../src/storage/mangaDexDownload.ts");
const { readMangaDexSummary }=require("../../../src/storage/mangaDexLocalProjection.ts");
const { readLocalUnitPage }=require("../../../src/storage/granularLocalNavigation.ts");
const { touch }=require("../../../src/storage/granularRepo.ts");
const { mangaDexTestId,createMangaDexFixtureClient }=require("../../../src/dev/mediaReview/mangaDexGranularFixture.ts");
const scope={ownerId:"mu",mangaId:mangaDexTestId,source:"mangadex"};

let network=0;
global.fetch=()=>{network++;throw Error("Red externa en TEST");};
require("../../../src/storage/db.ts").initDb=async()=>{throw Error("Usar una base descartable");};
test.after(()=>assert.equal(network,0));

async function setup(t){
  const f=fixture();
  t.after(()=>f.close());
  createV6(f);
  await evolveDatabaseSchema(f.db,6);
  await f.db.runAsync("INSERT INTO media_provider_references VALUES('mangadex','manga',?,'mu')",mangaDexTestId);
  let now=100_000;
  const calls=[];
  const base=createMangaDexFixtureClient();
  const timing={now:()=>now,wait:async ms=>{now+=ms;}};
  const clientFor=hook=>({
    cooldownUntil:()=>0,
    async getAggregate(...args){calls.push("aggregate");return hook?.("aggregate",args,base)??base.getAggregate(...args);},
    async getFeedPage(...args){calls.push(args[1]);return hook?.(args[1],args,base)??base.getFeedPage(...args);},
  });
  const options=(client)=>({db:f.db,fixtureClient:client,timing});
  const run=(client,intent="refresh",signal=new AbortController().signal)=>downloadMangaDexInventory(scope,"web",intent,signal,options(client));
  const summary=()=>readMangaDexSummary(scope,f.db);
  const label=async()=>((await readLocalUnitPage(scope,{query:"2.5"},1,1,f.db)).rows[0])?.label;
  return {...f,clientFor,run,summary,label,timing,calls};
}

test("Aggregate atómico, enriquecimiento autorizado y reanudación acotada sin volver a pedir Aggregate",async t=>{
  const f=await setup(t), client=f.clientFor();
  assert.deepEqual(await f.run(client),{canContinue:true});
  assert.deepEqual(f.calls,["aggregate",0,20,40,60]);
  assert.equal((await f.summary()).known,44);
  assert.equal((await f.summary()).feedOffset,80);
  assert.equal(await f.label(),"Publicación TEST 2");
  assert.deepEqual(await f.run(client,"continue"),{canContinue:false});
  assert.equal((await f.summary()).feedOffset,null);
  assert.equal((await f.summary()).known,44); // El Feed contiene 100 filas.
  assert.deepEqual(f.calls,["aggregate",0,20,40,60,80]);
});

test("POWBlock deja confirmado Aggregate y nunca se reintenta automáticamente",async t=>{
  const f=await setup(t);
  const blocked=createMangaDexFixtureClient(true);
  const client=f.clientFor((offset,args)=>offset==="aggregate"?undefined:blocked.getFeedPage(...args));
  await assert.rejects(f.run(client),{code:"transport",status:200});
  assert.deepEqual(f.calls,["aggregate",0]);
  assert.equal((await f.summary()).known,44);
  assert.equal((await f.summary()).feedOffset,0);
  assert.equal(await f.label(),null);
});

test("HTTP 429 respeta Retry-After y el reintento consume presupuesto",async t=>{
  const f=await setup(t);
  let limited=false,retryAt=0;
  const throttled=createMangaDexClient({now:f.timing.now,access:{mode:"test",fixtureFetch:async()=>new Response("{}",{status:429,
    headers:{"Retry-After":"2.5","Content-Type":"application/json"}})}});
  const client=f.clientFor((offset,args,base)=>{
    if(offset!==20)return;
    if(!limited){
      limited=true;
      retryAt=f.timing.now()+2500;
      return throttled.getFeedPage(...args);
    }
    assert.ok(f.timing.now()>=retryAt);
    return base.getFeedPage(...args);
  });
  client.cooldownUntil=throttled.cooldownUntil;
  assert.deepEqual(await f.run(client),{canContinue:true});
  assert.deepEqual(f.calls,["aggregate",0,20,20,40]);
  assert.equal((await f.summary()).feedOffset,60);
});

test("S4-R01: HTTP 429 HTML conserva cooldown entre descarga y vínculo sin reintento",async t=>{
  const f=await setup(t);
  const calls=[];
  let block=true;
  const client=createMangaDexClient({now:f.timing.now,access:{mode:"test",fixtureFetch:async url=>{
    calls.push(new URL(url).pathname);
    if(block)return new Response(calls.length===1?"<html>POWBlock</html>":"POWBlock",{status:429,
      headers:{"Retry-After":"7","Content-Type":calls.length===1?"text/html":"text/plain"}});
    return Response.json({result:"ok",data:{id:mangaDexTestId,type:"manga",
      attributes:{title:{es:"TEST"},links:{mu:"6z1uqw7"}}}});
  }}});
  const saved={ownerId:"mu",reference:{provider:"mangaupdates",resourceNamespace:"series",externalId:"15180124327"}};
  const verify=()=>client.prepareLink(mangaDexTestId,saved);
  await assert.rejects(f.run(client),{code:"transport",status:429});
  assert.equal(calls.length,1);
  assert.equal((await f.summary()).known,0);
  await assert.rejects(f.run(client),{code:"cooldown",status:429});
  await f.timing.wait(6999);
  await assert.rejects(verify(),{code:"cooldown",status:429});
  assert.equal(calls.length,1);
  await f.timing.wait(1);
  await assert.rejects(verify(),{code:"transport",status:429});
  await assert.rejects(f.run(client),{code:"cooldown",status:429});
  assert.equal(calls.length,2);
  block=false;
  await f.timing.wait(7000);
  assert.equal((await verify()).title,"TEST");
  assert.equal(calls.length,3);
});

test("Cancelar, repetir una página o cambiar revisión preserva el último bloque",async t=>{
  const f=await setup(t);
  const caller=new AbortController();
  const cancelled=f.clientFor((offset,args,base)=>{
    if(offset!==20)return;
    return base.getFeedPage(...args).then(page=>{caller.abort();return page;});
  });
  await assert.rejects(f.run(cancelled,"refresh",caller.signal),{code:"cancelled"});
  assert.equal((await f.summary()).feedOffset,20);
  assert.equal(await f.label(),"Publicación TEST 2");
  const repeated=f.clientFor((offset,args,base)=>base.getFeedPage(args[0],0,args[2]).then(page=>({...page,nextOffset:40})));
  await assert.rejects(f.run(repeated,"continue"),{code:"invalid-response"});
  const invalidOffset=f.clientFor((offset,args,base)=>base.getFeedPage(...args).then(page=>({...page,nextOffset:80})));
  await assert.rejects(f.run(invalidOffset,"continue"),{code:"invalid-response"});
  const foreignRevision=f.clientFor((offset,args,base)=>base.getFeedPage(...args).then(async page=>{await touch(f.db,"mu");return page;}));
  await assert.rejects(f.run(foreignRevision,"continue"),/revisión/);
  assert.equal((await f.summary()).feedOffset,20);
});

test("Concurrencia de descarga, plazo y gates de producto permanecen cerrados",async t=>{
  const f=await setup(t);
  let release,entered;
  const ready=new Promise(resolve=>{entered=resolve;});
  const locked=f.clientFor((phase,args,base)=>phase==="aggregate"?new Promise(resolve=>{
    release=()=>resolve(base.getAggregate(...args));entered();
  }):undefined);
  const inFlight=f.run(locked);
  await ready;
  await assert.rejects(f.run(f.clientFor()),/curso/);
  release();
  await inFlight;
  for(const platform of ["web","android"]){
    assert.equal(mangaDexAvailability(platform).productionEnabled,false);
    assert.equal(mangaDexAvailability(platform).developmentEnabled,false);
    await assert.rejects(mangaDexDevelopmentClient(platform).getAggregate(scope.mangaId),{code:"unavailable"});
  }
  global.__DEV__=false;
  try{
    await assert.rejects(f.run(f.clientFor()),{code:"unavailable"});
    await assert.rejects(createMangaDexClient({access:{mode:"production"}}).getAggregate(scope.mangaId),{code:"unavailable"});
  }finally{delete global.__DEV__;}
  const before=await f.summary();
  let clock=0;
  const slow=f.clientFor((phase,args,base)=>phase==="aggregate"?base.getAggregate(...args).then(value=>{clock=45_001;return value;}):undefined);
  await assert.rejects(downloadMangaDexInventory(scope,"web","refresh",new AbortController().signal,
    {db:f.db,fixtureClient:slow,timing:{now:()=>clock,wait:async()=>{}}}),{code:"timeout"});
  assert.deepEqual(await f.summary(),before);
});

test("Sonda Android exige opt-in, configura User-Agent y se detiene en el primer bloqueo",async t=>{
  const env=process.env;
  const fetch=global.fetch;
  t.after(()=>{process.env=env;global.fetch=fetch;delete global.__DEV__;});
  process.env={...env,EXPO_PUBLIC_MEDIA_REVIEW:"1",EXPO_PUBLIC_MANGADEX_ANDROID_PROBE:"1"};
  const signal=new AbortController().signal;
  global.__DEV__=false;
  await assert.rejects(probeMangaDexAndroid("android",signal),{code:"unavailable"});
  global.__DEV__=true;
  await assert.rejects(probeMangaDexAndroid("web",signal),{code:"unavailable"});
  const paths=[];
  global.fetch=async (url,options)=>{
    assert.equal(options.headers["User-Agent"],"DespuesLaVeo-Android-DEV/1");
    assert.equal(options.redirect,"error");
    paths.push(new URL(url).pathname);
    return new Response("<html>POWBlock</html>",{status:429,headers:{"Content-Type":"text/html","Retry-After":"30"}});
  };
  const report=await probeMangaDexAndroid("android",signal);
  assert.deepEqual(paths,["/manga/32d76d19-8a05-4db0-9fc2-e0b0648fe9d0"]);
  assert.deepEqual(report.results,[{path:paths[0],status:429,contentType:"text/html",result:"transport"}]);
  await assert.rejects(probeMangaDexAndroid("android",signal),{code:"unavailable"});
  await assert.rejects(mangaDexDevelopmentClient("android").getAggregate(scope.mangaId),{code:"unavailable"});
  assert.equal(paths.length,1);
});
