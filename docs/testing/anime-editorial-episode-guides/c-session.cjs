const assert = require("node:assert/strict");
const { fixture } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { downloadKitsuInventory, readKitsuInventory } = require("../../../src/storage/kitsuInventory.ts");
const { createKitsuClient } = require("../../../src/providers/kitsu/client.ts");
const { touch, mutation } = require("../../../src/storage/granularRepo.ts");
const scope = {ownerId:"TEST-C",animeId:"5678"};
const apiBase = "https://kitsu.app/api/edge";
global.fetch = () => { throw Error("TEST sin red"); };
async function setup(count=500, intercept=()=>{}, declared=count, relationshipCount=count) {
  const temp=fixture();
  await evolveDatabaseSchema(temp.db,0);
  await temp.db.runAsync(`INSERT INTO saved_titles(id,medium,content_family,primary_format,title,status,tags_json,created_at,updated_at)
    VALUES(?,'audiovisual','anime','tv','TEST','watching','[]',1,1)`,scope.ownerId);
  await temp.db.runAsync("INSERT INTO media_provider_references VALUES('kitsu','anime',?,?)",scope.animeId,scope.ownerId);
  let now=Date.now(), nextTimer=0;
  const timers=new Map(), calls=[], reports=[];
  const timing={now:()=>now,setTimer:(work,delay)=>{timers.set(++nextTimer,{work,due:now+delay});return nextTimer;},clearTimer:id=>timers.delete(id)};
  const advance=ms=>{
    now+=ms;
    for(const [id,timer] of timers)if(timer.due<=now){timers.delete(id);timer.work();}
  };
  const client=createKitsuClient({apiBase,fetchImplementation:global.fetch,timing:{now:timing.now,wait:async delay=>advance(delay)},
    editorial:{access:{mode:"test",fixtureFetch:async(raw,init)=>{
      const url=new URL(raw), rawOffset=url.searchParams.get("page[offset]");
      const offset=rawOffset===null?null:Number(rawOffset);
      calls.push({offset,now});
      const special=await intercept({offset,calls,advance,signal:init.signal});
      if(special)return special;
      if(offset===null)return Response.json({data:{id:scope.animeId,type:"anime",attributes:{episodeCount:declared}}});
      const path=`/anime/${scope.animeId}/episodes`;
      const data=Array.from({length:Math.min(20,count-offset)},(_,i)=>({id:String(10000+offset+i),type:"episodes",attributes:{number:offset+i+1}}));
      return Response.json({data,meta:relationshipCount===null?{}:{count:relationshipCount},
        links:{next:offset+20<count?`${apiBase}${path}?page%5Blimit%5D=20&page%5Boffset%5D=${offset+20}`:null}});
    }}}});
  const run=(intent="refresh",abort=new AbortController(),after=()=>{})=>downloadKitsuInventory(scope,"web",intent,abort.signal,{
    db:temp.db,load:(...args)=>client.getEpisodeBlock(...args),continuous:true,timing,onProgress:value=>{reports.push(value);after(value);}});
  return {...temp,run,client,calls,reports,advance,read:()=>readKitsuInventory(scope,temp.db,now)};
}
async function check(count,intercept,test,declared,relationshipCount){
  const h=await setup(count,intercept,declared,relationshipCount);
  try{await test(h);}finally{h.close();}
}
(async()=>{
  await check(12,undefined,async h=>{
    assert.deepEqual(await h.run(),{stop:"terminal",committed:{records:12,total:null}});
    assert.equal(h.calls.length,2);
  },null,null);
  await check(500,undefined,async h=>{
    const first=await h.run();
    assert.equal(first.stop,"limit");
    assert.equal(h.calls.length,25);
    assert.deepEqual(h.reports.map(r=>r.records),[80,140,200,260,320]);
    assert.equal((await h.read()).durable,320);
    assert.equal((await h.run("continue")).stop,"terminal");
    assert.equal((await h.read()).durable,500);
    assert.ok(h.calls.every((call,i)=>!i||call.now-h.calls[i-1].now>=1000));
  });
  for(const delay of ["2","60"]){
    await check(500,({calls})=>calls.length===7?new Response(null,{status:429,headers:{"Retry-After":delay}}):undefined,async h=>{
      if(delay==="2"){
        assert.equal((await h.run()).stop,"limit");
        assert.equal(h.calls.length,25);
        assert.equal(h.calls[6].offset,h.calls[7].offset);
      }else{
        await assert.rejects(h.run(),{code:"rate-limited"});
        assert.equal(h.calls.length,7);
        assert.equal((await h.read()).durable,80);
      }
    });
  }
  await check(500,({calls,advance})=>{
    if(calls.length!==7)return;
    advance(34_000);
    return new Response(null,{status:429,headers:{"Retry-After":"10"}});
  },async h=>{
    await assert.rejects(h.run(),{code:"rate-limited",retryAfterMs:10_000});
    await assert.rejects(h.run("continue"),{code:"rate-limited",retryAfterMs:10_000});
    assert.equal(h.calls.length,7,"la autorización nueva no ignora Retry-After");
    assert.equal((await h.read()).durable,80);
    h.advance(10_000);
    assert.equal((await h.run("continue")).stop,"limit");
    assert.equal((await h.read()).durable,380);
  });
  for(const queued of [false,true]){
    await check(500,({calls})=>calls.length===1?{
      ok:true,status:200,text:()=>new Promise(()=>{}),
    }:undefined,async h=>{
      const blocker=new AbortController();
      const occupied=queued?assert.rejects(h.client.getEpisodeBlock({...scope,ownerId:"other"},
        {readDeclaredTotal:true},blocker.signal),{code:"cancelled"}):null;
      if(queued)while(!h.calls.length)await new Promise(resolve=>setImmediate(resolve));
      const pending=h.run();
      while(!h.calls.length)await new Promise(resolve=>setImmediate(resolve));
      await new Promise(resolve=>setImmediate(resolve));
      h.advance(45_000);
      assert.deepEqual(await pending,{stop:"limit",committed:null});
      assert.equal(h.calls.length,1);
      blocker.abort();
      await occupied;
      assert.equal((await h.read()).durable,0);
    });
  }
  await check(500,undefined,async h=>{
    const result=await h.run("refresh",undefined,()=>h.advance(45_000));
    assert.equal(result.stop,"limit");
    assert.equal(result.committed.records,80);
    assert.equal(h.calls.length,5);
    assert.equal((await h.read()).durable,80);
  });
  const updateAbort=new AbortController();
  await check(12,({calls})=>{if(calls.length===3)updateAbort.abort();},async h=>{
    await h.run();
    const before=await h.read();
    assert.deepEqual(await h.run("refresh",updateAbort),{stop:"cancelled",committed:null});
    assert.deepEqual(await h.read(),before);
  });
  await check(500,({calls,advance})=>{if(calls.length===7)advance(45_000);},async h=>{
    const result=await h.run();
    assert.equal(result.stop,"limit");
    assert.equal(result.committed.records,80);
    assert.equal(h.calls.length,7);
    assert.equal((await h.read()).durable,80);
  });
  await check(500,({calls})=>calls.length===1?{ ok:true, status:200, text:()=>new Promise(()=>{}) }:undefined,async h=>{
    // A different editorial scope already owns the client's transport slot.
    const first=new AbortController();
    const blocked=h.client.getEpisodeBlock({...scope, ownerId:"other"}, {readDeclaredTotal:true}, first.signal);
    const ignored=assert.rejects(blocked,{code:"cancelled"});
    while(!h.calls.length)await new Promise(resolve=>setImmediate(resolve));
    const caller=new AbortController();
    const waiting=h.run("refresh",caller);
    await new Promise(resolve=>setImmediate(resolve));
    caller.abort();
    assert.deepEqual(await waiting,{stop:"cancelled",committed:null});
    assert.equal(h.calls.length,1);
    first.abort();
    await ignored;
  });
  await check(500,undefined,async h=>{
    let change;
    await assert.rejects(h.run("refresh",undefined,()=>{
      change=mutation(scope.ownerId,h.db,async db=>{
        await db.runAsync("DELETE FROM media_provider_references WHERE saved_title_id=? AND provider='kitsu'",scope.ownerId);
        return {value:undefined,changed:true};
      });
    }),/no conserva el ámbito/);
    await change;
    assert.equal(h.calls.length,5);
  });
  await check(12,undefined,async h=>{
    const previousDev=global.__DEV__;
    global.__DEV__=false;
    try{
      await assert.rejects(downloadKitsuInventory(scope,"web","refresh",new AbortController().signal,{
        db:h.db,continuous:true,
      }),{code:"unavailable"});
      assert.equal((await h.read()).durable,0);
    }finally{global.__DEV__=previousDev;}
  });
  await check(500,undefined,async h=>{
    const controller=new AbortController();
    const result=await h.run("refresh",controller,()=>controller.abort());
    assert.equal(result.stop,"cancelled");
    assert.equal(result.committed.records,80);
    assert.equal(h.calls.length,5);
    assert.equal((await h.read()).durable,80);
  });
  await check(500,undefined,async h=>{
    const controller=new AbortController();
    const transact=h.db.withTransactionAsync;
    h.db.withTransactionAsync=work=>transact(async()=>{
      await work();
      // The candidate has passed its final guard, but SQLite has yet to commit.
      controller.abort();
    });
    const result=await h.run("refresh",controller);
    h.db.withTransactionAsync=transact;
    assert.equal(result.stop,"cancelled");
    assert.equal(result.committed.records,80);
    assert.equal((await h.read()).durable,80);
  });
  await check(500,({calls})=>calls.length===12?new Response(null,{status:503}):undefined,async h=>{
    await assert.rejects(h.run(),{code:"server"});
    assert.equal((await h.read()).durable,140);
    assert.equal((await h.run("continue")).stop,"limit");
    assert.equal((await h.run("continue")).stop,"terminal");
  });
  await check(500,({calls})=>calls.length===6?Response.json({data:[]}):undefined,async h=>{
    await assert.rejects(h.run(),{code:"invalid-response"});
    const saved=await h.read();
    assert.equal(saved.durable,80);
    assert.equal(saved.continuation,null);
  });
  await check(500,undefined,async h=>{
    let external;
    await assert.rejects(h.run("refresh",undefined,()=>{
      external=mutation(scope.ownerId,h.db,async db=>{await touch(db,scope.ownerId);return {value:undefined,changed:true};});
    }),/revisión editorial cambió/);
    await external;
    assert.equal(h.calls.length,5);
    assert.equal((await h.read()).durable,80);
  });
  console.log("PASS sesiones Kitsu: bloques, 25 GET, reloj, 429, cancelación, fallos, reinicio, reanudación y revisión externa");
})().catch(error=>{console.error(error);process.exitCode=1;});
