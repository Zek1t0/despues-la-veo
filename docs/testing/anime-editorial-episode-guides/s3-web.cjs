const assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {spawn,execFileSync}=require('node:child_process');
const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out=path.resolve(process.env.EDITORIAL_EVIDENCE_DIR||'.expo/anime-editorial-s3-evidence');
const liveTest=process.env.S4_LIVE_TEST==='1';
const mangaProbe=process.env.EDITORIAL_MANGA_PROBE==="1";
const workerTrace=process.env.EDITORIAL_PERF_TEST&&process.env.EDITORIAL_WORKER_TRACE==='1'?require("./c-worker-trace.cjs"):null;
const productionWeb=process.env.S4_WEB_EXPORT;
const mangaLinkRoute=process.env.EDITORIAL_MANGA_LINK_ROUTE==="1";
const mixedV13=!!productionWeb&&process.env.EDITORIAL_MANGA_PRODUCTION==="1";
const routerTest=!!productionWeb||liveTest||mangaLinkRoute||process.env.S3_ROUTER_TEST==='1';
const port=Number(process.env.S3_METRO_PORT||(routerTest?8237:8236));
const children=[], logs=[];
let ws;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function wait(fn,label){
 const until=Date.now()+90000;
 while(Date.now()<until){try{const value=await fn();if(value)return value;}catch{}await sleep(350);}
 throw Error('Timeout TEST: '+label+' '+logs.join('').slice(-500));
}
function start(file,args,env){
 const child=spawn(file,args,{env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 children.push(child);child.on('error',error=>logs.push(error.message));child.stdout.on('data',v=>logs.push(String(v)));child.stderr.on('data',v=>logs.push(String(v)));
 return child;
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 if(productionWeb){
  const script=String.raw`
    const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
    const root=path.resolve(process.argv[1]);
    const types={".html":"text/html",".js":"application/javascript",".css":"text/css",".wasm":"application/wasm",".json":"application/json",".png":"image/png",".ttf":"font/ttf"};
    http.createServer((req,res)=>{
      const file=path.resolve(root,"."+new URL(req.url,"http://localhost").pathname);
      if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(404);res.end();return;}
      const target=fs.existsSync(file)&&fs.statSync(file).isFile()?file:path.join(root,"index.html");
      res.writeHead(200,{"Content-Type":types[path.extname(target)]||"application/octet-stream",
        "Cross-Origin-Opener-Policy":"same-origin","Cross-Origin-Embedder-Policy":"require-corp"});
      fs.createReadStream(target).pipe(res);
    }).listen(Number(process.argv[2]));
  `;
  start(process.execPath,["-e",script,productionWeb,String(port)],process.env);
 }else
 start(process.execPath,[require.resolve('expo/bin/cli'),'start','--web','--localhost','--port',String(port),
  ...(process.env.EDITORIAL_METRO_CLEAR?['--clear']:[])],{
  ...process.env,EXPO_PUBLIC_MEDIA_REVIEW:routerTest?'0':'1',EXPO_PUBLIC_MANGADEX_LINK_TEST:mangaLinkRoute?'1':'0',
  EXPO_NO_DOTENV:'1',EXPO_OFFLINE:'1',CI:'1'});
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'TEST-S3-chrome-'));
 start(chrome,['--headless=new','--no-first-run','--disable-gpu','--disable-background-networking','--disable-breakpad','--disable-crash-reporter',
  ...(routerTest||process.env.EDITORIAL_PERF_TEST?['--disable-back-forward-cache']:[]),
  ...(liveTest||mangaProbe?[]:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']),
  '--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'about:blank'],process.env);
 const debug=await wait(()=>fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').match(/^\d+/)[0],'puerto Chrome');
 const page=await wait(async()=> (await (await fetch('http://127.0.0.1:'+debug+'/json/list',{signal:AbortSignal.timeout(2500)})).json()).find(p=>p.type==='page'),'Chrome CDP');
 await wait(async()=> (await fetch('http://localhost:'+port+'/status',{signal:AbortSignal.timeout(2500)})).ok,'Metro');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
 let serial=0;
 const pending=new Map();
 const duplicateKeys=[], external=[], thumbnailRequests=[], liveRequests=[];
 const liveNetwork=new Map();
 let importConfirmation, fileChooser;
 const importDialogs=[];
 const productionDiagnostics=[];
 ws.addEventListener('message',event=>{
  const response=JSON.parse(event.data),done=pending.get(response.id);
  if(done){pending.delete(response.id);done(response);}
  if(routerTest&&response.method==="Page.javascriptDialogOpening"){
   const {type,message}=response.params;
   importDialogs.push({type,message});
   const accept=type==="confirm"&&message.includes("¿Continuar?");
   if(accept)importConfirmation=message;
   void cdp("Page.handleJavaScriptDialog",{accept});
  }
  if(routerTest&&response.method==="Page.fileChooserOpened")fileChooser=response.params;
  if(productionWeb&&response.method==="Runtime.exceptionThrown")
    productionDiagnostics.push(response.params.exceptionDetails.exception?.description??response.params.exceptionDetails.text);
  if(productionWeb&&response.method==="Network.responseReceived"){
    const {url,status,mimeType}=response.params.response;
    if(url.startsWith("http://localhost:"))productionDiagnostics.push({url,status,mimeType});
  }
  if(response.method==="Network.requestWillBeSent" && /\/(estacion|test)\.png(?:[?#]|$)/.test(response.params.request.url))
    thumbnailRequests.push(response.params.request.url);
  if(response.method==="Network.requestWillBeSent" && /^https?:/.test(response.params.request.url) &&
     !/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//.test(response.params.request.url)) external.push(response.params.request.url);
  if(liveTest&&response.method==="Fetch.requestPaused"){
   const {requestId,request}=response.params;
   const allowed=request.method==="GET" && /^https:\/\/kitsu\.io\/api\/edge\/anime\/1(?:\/episodes)?(?:\?|$)/.test(request.url);
   if(allowed){
    liveRequests.push(request.url);
    fs.writeFileSync(path.join(out,"web-live-requests.json"),JSON.stringify(liveRequests,null,2));
   }
   void cdp(allowed?"Fetch.continueRequest":"Fetch.failRequest",allowed?{requestId}:{requestId,errorReason:"BlockedByClient"});
  }
  if(workerTrace&&response.method==="Fetch.requestPaused"){
   const {requestId,responseStatusCode,responseHeaders}=response.params;
   void (async()=>{
    const data=await cdp("Fetch.getResponseBody",{requestId});
    const raw=data.base64Encoded?Buffer.from(data.body,"base64"):Buffer.from(data.body);
    const body=Buffer.concat([Buffer.from(workerTrace.workerTrace),raw]).toString("base64");
    await cdp("Fetch.fulfillRequest",{requestId,responseCode:responseStatusCode,
      responseHeaders:responseHeaders.filter(h=>!["content-encoding","content-length"].includes(h.name.toLowerCase())),body});
   })().catch(error=>{logs.push(String(error));void cdp("Fetch.continueRequest",{requestId});});
  }
  if(liveTest){
   const event=response.params??{};
   if(response.method==="Network.requestWillBeSent"&&event.request.url.startsWith("https://kitsu.io/")){
    liveNetwork.set(event.requestId,{method:event.request.method,url:event.request.url});
   }
   const entry=liveNetwork.get(event.requestId);
   if(entry&&response.method==="Network.responseReceived")entry.status=event.response.status;
   if(entry&&response.method==="Network.loadingFailed"){entry.error=event.errorText;entry.cors=event.corsErrorStatus;}
   if(entry)fs.writeFileSync(path.join(out,"web-live-network.json"),JSON.stringify([...liveNetwork.values()],null,2));
  }
  if(response.method==='Runtime.consoleAPICalled'){
   const message=response.params.args.map(arg=>arg.value??'').join(' ');
   if(productionWeb&&response.params.type==="error")productionDiagnostics.push(message);
   if(/same key|unique .?key.? prop/i.test(message))duplicateKeys.push(message);
  }
 });
 async function cdp(method,params={}){
  const id=++serial;
  const result=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method,params}));});
  if(result.error)throw Error(result.error.message);return result.result;
 }
 const evaluate=async expression=>{
  const response=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(response.exceptionDetails)throw Error('Evaluación fallida: '+(response.exceptionDetails.exception?.description||response.exceptionDetails.text));
  return response.result.value;
 };
 const body=()=>evaluate('document.body?.innerText||""');
 const has=value=>wait(async()=> (await body()).includes(value),value).catch(async error=>{throw Error(error.message+' | '+(await body()).slice(0,900));});
 const click=async (label,prefix=false)=>{
  await wait(()=>evaluate(`(()=>{
    const dialogs = document.querySelectorAll('[aria-modal="true"]');
    const scope = dialogs[dialogs.length - 1] || document;
    const target = [...scope.querySelectorAll('[role=button],[role=checkbox],[role=tab],[role=menuitem],[role=switch],button')]
      .find(e => e.getClientRects().length && (${prefix}?(e.getAttribute('aria-label') || e.textContent.trim()).startsWith(${JSON.stringify(label)}):(e.getAttribute('aria-label') || e.textContent.trim())===${JSON.stringify(label)}));
    if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') return false;
    target.scrollIntoView({block:'nearest'});
    target.focus();
    target.click();
    return true;
  })()`),label).catch(async error=>{throw Error(error.message+" | "+(await body()).slice(0,1500));});
 };
 const stat=async(label,value)=>wait(()=>evaluate(`[...document.querySelectorAll("[data-testid^=granular-summary-]")].some(e=>e.getAttribute("aria-label")===${JSON.stringify(label+": "+value)})`),label+": "+value);
 const accredited=()=>evaluate(`document.querySelector('[aria-label="Cobertura acreditada de episodios estrenados"]')?.getAttribute("aria-valuenow")??null`);
 const assertOnlyPreviewSource=async label=>{
   await has(label);
   const compact=await evaluate(`[...document.querySelectorAll('[data-testid="granular-summary-vistos"]')].length`);
   assert.equal(compact,1);
 };
 const selectSource=async name=>{
   await click("Fuente de seguimiento");
   await click(name);
 };
 const expandSummary=async()=>{
   const expanded=await evaluate(`Boolean(document.querySelector('[aria-label="Ocultar detalles"]'))`);
   if(!expanded)await click("Ver detalles");
 };
 const size=(width,height)=>cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
 const capture=async name=>fs.writeFileSync(path.join(out,name+'.png'),Buffer.from((await cdp('Page.captureScreenshot',{format:'png'})).data,'base64'));
 await cdp("Page.enable");
 await cdp("Network.enable");
 if(workerTrace){
  await cdp("Page.addScriptToEvaluateOnNewDocument",{source:workerTrace.mainTrace});
  await cdp("Fetch.enable",{patterns:[{urlPattern:"*expo-sqlite*worker.bundle*",requestStage:"Response"}]});
 }
 if(productionWeb){
  await cdp("Runtime.enable");
  await cdp("Page.addScriptToEvaluateOnNewDocument",{source:`(()=>{
    const NativeWorker=window.Worker;
    window.Worker=class extends NativeWorker {
      constructor(...args){
        super(...args);
        this.addEventListener("message",event=>{
          if(event.data?.error)console.error("SQLite worker",String(event.data.error));
        });
        this.addEventListener("error",event=>console.error("Worker",event.message));
      }
    };
  })()`});
 }
 if(liveTest)await cdp("Fetch.enable",{patterns:[{urlPattern:"https://*"}]});
 const base = "http://localhost:"+port;
 const open = async scenario => {
   // Let the prior document release its OPFS access handles before opening another fixture.
   await cdp("Page.navigate",{url:"about:blank"});
   await wait(()=>evaluate('location.href==="about:blank"'),"cierre de la sesión anterior");
   // The failure fixture uses its own loopback origin so the preceding stress
   // fixture's SQLite worker cannot retain an OPFS handle for the same database.
   const origin=scenario==="interval"?`http://127.0.0.1:${port}`:base;
   await cdp("Page.navigate",{url:origin+"/dev/granular-review?kitsu="+scenario});
   if(scenario==="12" && process.env.EDITORIAL_V4_EVIDENCE){
     await has("Ver episodios");
     await capture("a-resumen-compacto");
   }
   await click("Abrir guía Kitsu TEST");
 };
 const fill = async (label,value) => {
   const selector=JSON.stringify('[aria-label="'+label+'"]');
   await wait(()=>evaluate(`document.querySelector(${selector})?.matches(":enabled:not([readonly])") === true`),label);
   await evaluate("document.querySelector("+selector+").focus()");
   await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"a",code:"KeyA",modifiers:2,windowsVirtualKeyCode:65});
   await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"a",code:"KeyA",modifiers:2,windowsVirtualKeyCode:65});
   await cdp("Input.insertText",{text:value});
   await wait(()=>evaluate(`document.querySelector(${selector})?.value === ${JSON.stringify(value)}`),`${label}: valor editado`);
 };
 await size(390,1000);
 if(mangaProbe){
  await cdp("Page.navigate",{url:base+"/status"});
  await wait(()=>evaluate(`location.origin===${JSON.stringify(base)}`),"origen real de desarrollo");
  const report=await evaluate(`(async()=>{
    const results=[];
    const urls=["", "/aggregate?includeUnavailable=1", "/feed?limit=20&offset=0&includeUnavailable=1&order%5BcreatedAt%5D=asc"];
    for(const path of urls){
      try {
        const response=await fetch("https://api.mangadex.org/manga/32d76d19-8a05-4db0-9fc2-e0b0648fe9d0"+path,{
          headers:{Accept:"application/json"},credentials:"omit",redirect:"error",signal:AbortSignal.timeout(10000)
        });
        const text=await response.text();
        const html=text.trimStart().startsWith("<")||/html/i.test(response.headers.get("content-type")??"");
        let json=false; try{json=JSON.parse(text)?.result==="ok";}catch{}
        results.push({path:path||"detalle",status:response.status,html,json});
        if(!response.ok||html||!json)break;
        await new Promise(resolve=>setTimeout(resolve,1000));
      }catch(error){results.push({path:path||"detalle",error:String(error)});break;}
    }
    return {origin:location.origin,userAgent:navigator.userAgent,results};
  })()`);
  console.log(JSON.stringify(report));
  fs.writeFileSync(path.join(out,"mangadex-web-probe.json"),JSON.stringify(report,null,2));
  return;
 }
 if(process.env.EDITORIAL_MANGA_DOWNLOAD==="1"){
  await cdp("Page.navigate",{url:base+"/dev/granular-review?kind=mangadex-download"});
  await click("Vincular guía MangaDex");
  await fill("Identificador de obra MangaDex","12000000-0000-4000-8000-000000000001");
  await click("Verificar vínculo");
  await has("Referencia de MangaUpdates verificada");
  await click("Confirmar vínculo MangaDex");
  await click("Ver capítulos");
  await selectSource("Guía MangaDex");
  await click("Descargar guía");
  await has("Descarga parcial");
  await has("Publicación TEST 1");
  await click("Continuar descarga");
  await has("Consulta terminada");
  await stat("Agrupaciones conocidas",44);
  assert.deepEqual(external,[]);
  assert.deepEqual(thumbnailRequests,[]);
  console.log("PASS vínculo, Aggregate, continuación Feed y cero red externa en MediaReview.");
  return;
 }
 if(process.env.EDITORIAL_MANGA_S3==="1"){
  await cdp("Page.navigate",{url:base+"/dev/granular-review?kind=mangadex"});
  await has("44 publicaciones identificadas · Cobertura sin acreditar");
  await stat("Leídos",0);
  await click("Ver capítulos");
  await has("Consulta en línea deshabilitada");
  await has("Posición de lectura");
  await has("Volumen 1");
  await fill("Buscar capítulos","2,5");
  await has("Publicaciones no disponibles");
  await click("Marcar Cap. 2,5");
  await has("Confirmar marcado");
  await wait(()=>evaluate('document.activeElement?.getAttribute("aria-label")==="Confirmar"'),"foco de confirmación");
  await click("Fecha elegida");
  await fill("Fecha de lectura (AAAA-MM-DD)","2025-01-02");
  await click("Confirmar");
  await stat("Leídos",1);
  await has("Lectura:");
  await click("Mosaico");
  await has("✓ Leído");
  for(const width of [320,768,1280]){
    await size(width,1000);
    await wait(()=>evaluate("document.documentElement.scrollWidth<=innerWidth+1"),"Mosaico sin desborde");
  }
  await size(390,1000);
  await evaluate("document.body.style.zoom='2'");
  await wait(()=>evaluate("document.documentElement.scrollWidth<=innerWidth+1"),"Mosaico con texto ampliado");
  await evaluate("document.body.style.zoom='1'");
  await click("Lista");
  await fill("Buscar capítulos","");
  await has("44 unidades locales");
  const scroll = id=>`document.querySelector('[data-testid="${id}"]')`;
  const outer=scroll("granular-general-scroll"), inner=scroll("granular-inventory-scroll");
  await evaluate(`${outer}.scrollTop=${outer}.scrollHeight`);
  const offset=await evaluate(`${outer}.scrollTop`);
  await evaluate(`${inner}.scrollTop=160`);
  await wait(()=>evaluate(`${inner}.scrollTop>0&&${outer}.scrollTop===${offset}`),"desplazamiento independiente de inventario");
  await click("Siguiente");
  await has("Página 2 de 2");
  await click("Volver a la obra");
  await stat("Leídos",1);
  await click("Ver capítulos");
  await has("Página 2 de 2");
  await selectSource("Tu lista");
  await click("Volver a la obra");
  await has("Tu lista");
  await stat("Leídos",0);
  assert.deepEqual(external,[]);
  assert.deepEqual(thumbnailRequests,[]);
  console.log("PASS MangaDex V4: resumen, posición, fracción, marcas, Lista/Mosaico, paginación, respaldo de fuente y cero red externa.");
  return;
 }
 if(routerTest){
  const navigateFresh=async url=>{
   await cdp("Page.navigate",{url:"about:blank"});
   await wait(()=>evaluate('location.href==="about:blank"'),"cierre del documento SQLite anterior");
   await sleep(350);
   await cdp("Page.navigate",{url});
  };
  const backupFile=path.join(out,liveTest?"live-disposable-backup.json":mixedV13||mangaLinkRoute?"disposable-v13.json":"sensitive-disposable-backup.json");
  if(mixedV13||mangaLinkRoute)execFileSync(process.execPath,
    [path.join(__dirname,"../manga-editorial-chapter-guides/s4-web-backup.cjs"),backupFile,mangaLinkRoute?"link":"mixed"]);
  else if(!liveTest||!fs.existsSync(backupFile))execFileSync(process.execPath,[path.join(__dirname,"s3-repositories.cjs"),backupFile]);
  let backup=fs.readFileSync(backupFile,"utf8");
  if(liveTest){
   const fixture=JSON.parse(backup.replaceAll('"5678"','"1"'));
   fixture.granular={enabled:[],groups:[],units:[],decisions:[]};
   fixture.activity=[];
   backup=JSON.stringify(fixture);
  }else if(!mangaLinkRoute&&!mixedV13){
  await cdp("Page.navigate",{url:base+"/settings/sensitive-content"});
  await click("Ocultar contenido marcado como sensible");
  await wait(()=>evaluate("document.querySelector('[role=switch]')?.checked === true && !document.querySelector('[role=switch]').disabled"),"preferencia sensible guardada");
  }
  await navigateFresh(base+"/ajustes");
  await has("Importar biblioteca");
  const browserBackup=path.join(out,liveTest?"browser-import-live-v12.json":mangaLinkRoute||mixedV13?"browser-import-v13.json":"browser-import-v12.json");
  fs.writeFileSync(browserBackup,backup);
  await cdp("Page.setInterceptFileChooserDialog",{enabled:true});
  const button=await wait(()=>evaluate(`(()=>{
      const target=document.querySelector('[aria-label="Importar biblioteca"]')||
        [...document.querySelectorAll('button,[role="button"]')].find(node=>node.innerText.trim()==="Importar biblioteca");
      if(!target||target.disabled)return null;
      target.scrollIntoView({block:"center"});
      const bounds=target.getBoundingClientRect();
      return {x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2};
    })()`),"control de importación");
  for(const type of ["mousePressed","mouseReleased"])await cdp("Input.dispatchMouseEvent",{type,...button,button:"left",clickCount:1});
  const {backendNodeId}=await wait(()=>fileChooser,"selector de archivo disparado por entrada de usuario");
  await cdp("DOM.setFileInputFiles",{backendNodeId,files:[browserBackup]});
  try{
   const message=await wait(async()=>{
    const output=await body();
    return output.includes(`Insertados: ${mixedV13?3:1}`)?"ok":output.match(/Error importando:[^\n]*/)?.[0];
   },"resultado de importación");
   assert.equal(message,"ok");
  }
  finally{
   fs.writeFileSync(path.join(out,liveTest?"import-dialogs-live.json":"import-dialogs.json"),JSON.stringify(importDialogs,null,2));
   if(productionWeb)fs.writeFileSync(path.join(out,"production-diagnostics.json"),JSON.stringify(productionDiagnostics,null,2));
  }
  assert.ok(importConfirmation,"se aceptó el diálogo de importación");
  if(mangaLinkRoute){
   await navigateFresh(base+"/title/TEST-S4-LINK");
   await has("Tu lista");
   await click("Vincular guía MangaDex");
   await fill("Identificador de obra MangaDex","12000000-0000-4000-8000-000000000001");
   await click("Verificar vínculo");
   await has("Referencia de MangaUpdates verificada");
   await click("Confirmar vínculo MangaDex");
   await has("Cobertura sin acreditar");
   assert.ok(!(await body()).includes("Vincular guía MangaDex"));
   assert.match(await evaluate("location.pathname"), /\/title\/TEST-S4-LINK$/);
   await click("Ver capítulos");
   await has("Guía MangaDex");
   assert.match(await evaluate("decodeURIComponent(location.search)"), /source=mangadex:12000000/);
   assert.deepEqual(external,[]);
   console.log("PASS ficha real: confirmación, resumen actualizado en la misma ruta y fuente MangaDex abierta sin MediaReview.");
   return;
  }
  if(mixedV13){
   await navigateFresh(base+"/title/TEST-S4-CHAPTER/units?source=mangadex:12000000-0000-4000-8000-000000000001");
   await has("Consulta en línea deshabilitada");
   await has("Cap. 2,5");
   await has("Identidad por verificar");
   await stat("Leídos",1);
   assert.doesNotMatch(await body(),/Descargar guía|Actualizar guía|Continuar descarga|Vincular guía MangaDex/);
   await capture("mangadex-produccion-v13");
   await navigateFresh(base+"/title/kitsu/units?source=kitsu:1");
   await has("Consulta en línea deshabilitada");
   await has("Ep. 2");
   await stat("Vistos",1);
   await capture("kitsu-produccion-v13");
   await navigateFresh(base+"/dev/media-review");
   await has("Revisión de desarrollo no habilitada.");
   assert.deepEqual(external,[]);
   assert.deepEqual(thumbnailRequests,[]);
   console.log("PASS producción Web: importación v13 mixta, rutas directas offline, marcas, gates y cero red externa.");
   return;
  }
  if(liveTest){
   const route=base+"/title/TEST-S3/units?source=kitsu:1";
   await cdp("Page.navigate",{url:route});
   await has("Cobertura desconocida");
   assert.equal(liveRequests.length,0);
   const results={modality:"Chrome Web headless, Kitsu HTTPS",viewport:[390,1000]};
   await evaluate(`(()=>{
     window.confirmedBlocks=[];
     new MutationObserver(()=>{
       const match=document.body.innerText.match(/(\\d+)(?: de \\d+)? registros obtenidos/);
       const count=match&&Number(match[1]);
       if(count&&!window.confirmedBlocks.includes(count))window.confirmedBlocks.push(count);
     }).observe(document.body,{subtree:true,childList:true,characterData:true});
   })()`);
   const start=performance.now();
   await click("Descargar guía");
   const reason=await wait(async()=>{
     const output=await body();
     return ["Descarga finalizada","Descarga parcial","Se alcanzó el límite de la sesión","No se pudo completar la consulta",
       "La guía requiere reiniciar la descarga"].find(text=>output.includes(text));
   },"resultado de la acción explícita Kitsu").catch(async error=>{
     await capture("kitsu-real-web-estado");
     throw Error(error.message+" | "+(await body()).slice(0,850));
   });
   results.reason=reason;
   results.ms=Math.round(performance.now()-start);
   results.requests=liveRequests;
   assert.ok(liveRequests.length>0&&liveRequests.length<=25);
   await expandSummary();
   const persisted=await wait(async()=>{
    const output=await body();
    const observed=Number(output.match(/(\d+) obtenidos/)?.[1]??0);
    const known=await evaluate(`document.querySelector('[data-testid="granular-summary-conocidos"]')?.innerText`);
    const durable=Number(known?.match(/\d[\d.]*/)?.[0].replaceAll(".","")??0);
    return observed>0&&durable>0?{observed,durable}:null;
   },"lectura confirmada después de reconciliar la sesión");
   Object.assign(results,persisted);
   results.confirmedBlocks=await evaluate("window.confirmedBlocks");
   if(results.observed&&!results.confirmedBlocks.includes(results.observed))results.confirmedBlocks.push(results.observed);
   fs.writeFileSync(path.join(out,"web-live.json"),JSON.stringify(results,null,2));
   await capture("kitsu-real-web");
   assert.ok(results.observed>0&&results.durable>0, "Kitsu no entregó un bloque materializable");
   const networkCount=liveRequests.length;
   await fill("Buscar unidades","4");
   await has("Ep. 4");
   assert.equal(liveRequests.length,networkCount);
   console.log("PASS Web live: acción explícita Kitsu y búsqueda sin red.");
   return;
  }
  await navigateFresh(base+"/title/TEST-S3/units?source=kitsu:5678");
  await has("Contenido oculto");
  assert.ok(!(await body()).includes("Guía Kitsu"));
  await capture("kitsu-ruta-sensible");
  await click("Ver contenido");
  await has("Guía Kitsu");
  await has("Cobertura desconocida");
  if(productionWeb){
   await stat("Conocidos","9");
   await has("Consulta en línea deshabilitada");
   assert.doesNotMatch(await body(),/Descargar guía|Actualizar guía|Continuar descarga|Reintentar/);
   await capture("kitsu-produccion-web");
   await navigateFresh(base+"/dev/media-review");
   await has("Revisión de desarrollo no habilitada.");
   assert.doesNotMatch(await body(),/Abrir guía Kitsu TEST|Abrir lista TEST|Corpus TEST/);
  }
  assert.deepEqual(external,[]);
  console.log("PASS ruta real de Episodios: preferencia sensible y revelación deliberada, restauración v12, cero red externa.");
  return;
 }
 if(process.env.EDITORIAL_RETRY_UI_TEST){
  await open("partial&retrycheck=1");
  await click("Descargar guía");
  await stat("Conocidos","320");
  await click("Actualizar guía");
  await has("No se pudo completar la consulta");
  await stat("Conocidos","320");
  await click("Reintentar");
  await has("Se alcanzó el límite de la sesión. 320 registros observados");
  await stat("Conocidos","320");
  await click("Continuar descarga");
  await has("Descarga finalizada");
  await stat("Conocidos","380");
  assert.deepEqual(external,[]);
  console.log("PASS Reintentar conserva Actualizar ante una continuación durable previa.");
  return;
 }
 if(process.env.EDITORIAL_SESSION_UI_TEST){
  await size(390,900);
  await open("12&rangecheck=1");
  await click("Descargar guía");
  await has("Descarga finalizada");
  await stat("Conocidos","12");
  await click("Actualizar guía");
  await click("Cambiar revisión TEST");
  await has("No se pudo completar la consulta");
  await stat("Conocidos","12");
  await click("Reintentar");
  await has("Descarga finalizada");
  await stat("Conocidos","12");
  assert.deepEqual(external,[]);
  await capture("kitsu-reconciliacion-revision");
  console.log("PASS invalidación externa y reconciliación de la sesión en Web TEST.");
  return;
 }
 if(process.env.EDITORIAL_PERF_TEST){
  await size(390,900);
  const results=[];
  const row=label=>`Boolean(document.querySelector('[aria-label="'+${JSON.stringify(label)}+'"]'))`;
  const text=value=>`document.body.innerText.includes(${JSON.stringify(value)})`;
  const measure=async(name,action,ready)=>{
   await evaluate(`(()=>{
    window.granularRenderSamples=[];
    window.granularDomEvents=[];
    window.granularWorkerSamples=[];
    window.granularTraceStart?.(${JSON.stringify(name)}+"-"+performance.now());
    if(!window.granularEventObserver){
      window.granularEventObserver=true;
      for(const type of ["click","input","keydown"])document.addEventListener(type, event=>{
        window.granularDomEvents.push({type,time:performance.now(),trusted:event.isTrusted});
      },true);
    }
    window.granularInputAt=performance.now();
   })()`);
   await action();
   const result=await evaluate(`new Promise((resolve,reject)=>{
    let matches=0;
    const step=()=>{
     if(${ready})matches++;else matches=0;
     if(matches>=2)return resolve({ms:performance.now()-window.granularInputAt,start:window.granularInputAt,
       events:window.granularDomEvents,phases:window.granularPhases,worker:window.granularWorkerSamples,react:window.granularRenderSamples});
     if(performance.now()-window.granularInputAt>80000)return reject(new Error("No se estabilizó "+${JSON.stringify(name)}+" | "+document.body.innerText.slice(0,600)));
     requestAnimationFrame(step);
    };
    step();
   })`);
   return {name,...result};
  };
  const sizes=[12,500,5000].filter(units=>!process.env.EDITORIAL_PERF_SIZE||String(units)===process.env.EDITORIAL_PERF_SIZE);
  assert.ok(sizes.length,"tamaño del corpus de medición");
  for(const units of sizes){
    for(let sample=1;sample<=3;sample++){
      await cdp("Page.navigate",{url:"about:blank"});
      await wait(()=>evaluate('location.href==="about:blank"'),"fixture anterior cerrado");
      await cdp("Page.navigate",{url:base+`/dev/granular-review?profile=1&kitsu=long&size=${units}`});
      await click("Abrir guía Kitsu TEST");
      await has(`${units.toLocaleString("es-AR")} unidades locales`);
      const trace=[];
      await wait(()=>evaluate(`!!document.querySelector('[aria-label="Seleccionar Ep. 1"]:not([aria-disabled="true"])')`),
        "primera fila habilitada");
      trace.push(await measure("select",()=>click("Seleccionar Ep. 1"),row("Deseleccionar Ep. 1")));
      await click("Limpiar selección");
      await click("Marcar Ep. 1");
      trace.push(await measure("markAndCount",()=>click("Confirmar"),`${row("Desmarcar Ep. 1")}&&
        document.querySelector('[data-testid="granular-summary-vistos"]')?.innerText.includes("1")`));
      await click("Desmarcar Ep. 1");
      trace.push(await measure("unmarkAndCount",()=>click("Confirmar"),`${row("Marcar Ep. 1")}&&
        document.querySelector('[data-testid="granular-summary-vistos"]')?.innerText.includes("0")`));
      trace.push(await measure("search",()=>fill("Buscar unidades","5"),`${row("Seleccionar Ep. 5")}&&!${row("Seleccionar Ep. 1")}`));
      await fill("Buscar unidades"," ");
      await has(`${units.toLocaleString("es-AR")} unidades locales`);
      await has("Ep. 1");
      const pages=Math.ceil(units/40);
      if(pages>1)trace.push(await measure("jump",()=>click("Siguiente"),text(`Página 2 de ${pages}`)));
      await click("Volver a ficha TEST");
      trace.push(await measure("restore",()=>click("Abrir guía Kitsu TEST"),pages>1?text(`Página 2 de ${pages}`):row("Seleccionar Ep. 1")));
      const composition=grid=>`(()=>{const rows=document.querySelectorAll('[data-testid="granular-unit-row"]');if(rows.length<2)return false;
        return (rows[0].getBoundingClientRect().top===rows[1].getBoundingClientRect().top)===${grid};})()`;
      trace.push(await measure("list",()=>click("Lista"),composition(false)));
      trace.push(await measure("grid",()=>click("Cuadrícula"),composition(true)));
      results.push({units,sample,trace});
      fs.writeFileSync(path.join(out,`performance-web-${process.env.EDITORIAL_PERF_TEST}.json`),JSON.stringify(results,null,2));
    }
  }
  assert.deepEqual(external,[]);
  if(workerTrace)assert.ok(results.some(run=>run.trace.some(op=>op.worker.length)),"mensajes instrumentados del worker SQLite");
  console.log(`PASS rendimiento Chrome: ${sizes.join("/")}, tres muestras por tamaño.`);
  return;
 }
 if(process.env.EDITORIAL_B_CONTINUOUS_TEST){
  await size(1280,900);
  await open("long");
  await stat("Conocidos","5.000");
  await has("Última posición: T3 · E10");
  const outer='document.querySelector("[data-testid=granular-general-scroll]")';
  const inner='document.querySelector("[data-testid=granular-inventory-scroll]")';
  const measureHeight=()=>evaluate(`${inner}.getBoundingClientRect().top+${outer}.scrollTop`);
  await wait(()=>evaluate(`${outer}.scrollHeight>${outer}.clientHeight&&${inner}.scrollHeight>${inner}.clientHeight&&!!${inner}.querySelector('[data-testid=granular-unit-row]')`),"página e inventario montados antes de capturar");
  await evaluate(`${outer}.scrollTop=0`);
  await capture("b-r07-01-inicio");
  const wheelAt=async(element,deltaY)=>{
    const point=await evaluate(`(()=>{
      const box=${element}.getBoundingClientRect();
      return {x:box.left+Math.min(box.width/2,24),y:(Math.max(0,box.top)+Math.min(innerHeight,box.bottom))/2};
    })()`);
    await cdp("Input.dispatchMouseEvent",{type:"mouseWheel",...point,deltaX:0,deltaY});
  };
  await wheelAt(outer,320);
  await wait(()=>evaluate(`${outer}.scrollTop>0`),"página desplazada hasta seguimiento");
  await capture("b-r07-02-seguimiento");
  const pageOffset=await evaluate(`${outer}.scrollTop`);
  await wheelAt(inner,150);
  await wait(()=>evaluate(`${inner}.scrollTop>0&&${outer}.scrollTop===${pageOffset}`),"lista interna independiente de la página continua");
  await capture("b-r07-03-inventario");
  await evaluate(`${outer}.scrollTop=${outer}.scrollHeight`);
  await capture("b-r07-04-paginador");
  const before=await measureHeight();
  await click("Seleccionar página");
  await has("40 seleccionadas");
  const after=await measureHeight();
  assert.ok(Math.abs(before-after)<=3,"seleccionar no recorta el encabezado");
  await capture("b-r07-05-seleccion");
  await click("Marcar selección");
  await capture("b-r07-06-confirmacion");
  await click("Cancelar");
  await click("Limpiar selección");
  for(const width of [320,390,768,1280]){
    await size(width,900);
    for(const view of ["Lista","Cuadrícula"]){
      await click(view);
      await wait(()=>evaluate(`innerWidth===${width}&&document.documentElement.scrollWidth<=innerWidth+1`),"ancho sin desborde");
      await evaluate(`${outer}.scrollTop=${outer}.scrollHeight`);
      if(width===390||width===1280){
        await evaluate(`${inner}.scrollTop=0`);
        const hitbox=await evaluate(`(()=>{
          const region=${inner}, box=region.getBoundingClientRect();
          const y=(Math.max(0,box.top)+Math.min(innerHeight,box.bottom))/2;
          const xOutside=box.left/2, xInside=box.left+box.width/2;
          return {y,xInside,xOutside,bounded:box.left>0&&box.right<innerWidth&&
            region.contains(document.elementFromPoint(xInside,y))&&
            !region.contains(document.elementFromPoint(xOutside,y))&&
            ${outer}.contains(document.elementFromPoint(xOutside,y))};
        })()`);
        assert.ok(hitbox.bounded,`hitbox acotada de ${view} a ${width} px`);
        const wheel=async(x,deltaY)=>cdp("Input.dispatchMouseEvent",{type:"mouseWheel",x,y:hitbox.y,deltaX:0,deltaY});
        const original=await evaluate(`${outer}.scrollTop`);
        await wheel(hitbox.xInside,110);
        await wait(()=>evaluate(`${inner}.scrollTop>0&&${outer}.scrollTop===${original}`),"rueda dentro del inventario");
        const internalOffset=await evaluate(`${inner}.scrollTop`);
        await wheel(hitbox.xOutside,-70);
        await wait(()=>evaluate(`${outer}.scrollTop<${original}&&${inner}.scrollTop===${internalOffset}`),"rueda en el margen de la página");
        await evaluate(`${outer}.scrollTop=${outer}.scrollHeight;${inner}.scrollTop=0`);
        await wheel(hitbox.xInside,-85);
        await wait(()=>evaluate(`${outer}.scrollTop<${original}&&${inner}.scrollTop===0`),"rueda encadenada a la página en el extremo superior");
        await evaluate(`${outer}.scrollTop=${outer}.scrollHeight`);
      }
      await capture(`b-r07-${width}-${view==="Lista"?"lista":"mosaico"}`);
    }
  }
  await click("Volver a ficha TEST");
  await assertOnlyPreviewSource("Guía Kitsu");
  assert.ok(!(await body()).includes("Tu lista"));
  await capture("b-r07-07-ficha-kitsu");
  await click("Ver episodios");
  await selectSource("Tu lista");
  await stat("Conocidos","12");
  await click("Volver a ficha TEST");
  await assertOnlyPreviewSource("Tu lista");
  await click("Tema claro TEST");
  await capture("b-r05-ficha-manual-clara");
  await click("Ver episodios");
  await selectSource("Guía TMDB");
  await has("Guía aún no descargada");
  await click("Volver a ficha TEST");
  await has("TMDB · Especiales");
  await assertOnlyPreviewSource("TMDB · Especiales");
  await click("Ver episodios");
  await has("Guía aún no descargada");
  assert.deepEqual(external,[]);
  console.log("PASS página continua, geometría de selección y ficha por fuente");
  return;
 }
 if(process.env.EDITORIAL_B_SCROLL_TEST){
  await cdp("Page.navigate",{url:base+"/dev/granular-review?size=500"});
  await click("Abrir lista TEST");
  await has("Página 1 de 13");
  await has("500 unidades locales");
  const region=id=>`document.querySelector('[data-testid="${id}"]')`;
  const general=region("granular-general-scroll"), inventory=region("granular-inventory-scroll");
  const reachPageEnd=()=>wait(()=>evaluate(`(()=>{
    const list=${inventory};
    if(list.querySelector('[aria-label="Seleccionar Ep. 42"]'))return true;
    list.scrollTop=list.scrollHeight;
    return false;
  })()`),"extremo 42 montado en la página natural 1");
  const layout=grid=>evaluate(`(()=>{
    const [a,b]=document.querySelectorAll('[data-testid="granular-unit-row"]');
    return !!b&&(${grid}?a.getBoundingClientRect().top===b.getBoundingClientRect().top&&a.getBoundingClientRect().left!==b.getBoundingClientRect().left:a.getBoundingClientRect().top<b.getBoundingClientRect().top&&a.getBoundingClientRect().left===b.getBoundingClientRect().left);
  })()`);
  const anchor=()=>evaluate(`(()=>{
    const viewport=${inventory}.getBoundingClientRect();
    const rows=[...${inventory}.querySelectorAll('[data-testid="granular-unit-row"]')];
    const item=rows.find(row=>{
      const bounds=row.getBoundingClientRect();
      return Math.min(bounds.bottom,viewport.bottom)-Math.max(bounds.top,viewport.top)>=bounds.height*0.2;
    });
    const label=item?.querySelector('[role="checkbox"]')?.getAttribute('aria-label');
    return label?{label,relative:item.getBoundingClientRect().top-viewport.top}:null;
  })()`);
  await click("Lista");
  await wait(()=>layout(false),"composición real Lista");
  await wait(()=>evaluate(`${inventory}.scrollHeight>${inventory}.clientHeight`),"inventario acotado");
  await evaluate(`${general}.scrollTop=80; ${inventory}.scrollTop=200`);
  await wait(()=>evaluate(`${general}.scrollTop>0&&${inventory}.scrollTop>0`),"scroll en regiones independientes");
  await capture("b-lista-390");
  const before=await anchor();
  assert.ok(before);
  await click("Cuadrícula");
  await wait(()=>layout(true),"composición real Mosaico");
  await wait(()=>evaluate(`(()=>{
    const viewport=${inventory}.getBoundingClientRect();
    const row=[...${inventory}.querySelectorAll('[data-testid="granular-unit-row"]')].find(e=>e.querySelector('[role="checkbox"]')?.getAttribute("aria-label")===${JSON.stringify(before.label)});
    return row&&Math.abs(row.getBoundingClientRect().top-viewport.top-(${before.relative}))<=8;
  })()`),"ancla conservada al cambiar de composición "+JSON.stringify(before));
  await capture("b-mosaico-390");
  await capture("b-ancla-restaurada");
  await click("Lista");
  await wait(()=>layout(false),"regreso a Lista");
  await reachPageEnd();
  await click("Seleccionar Ep. 42");
  await click("Siguiente");
  await has("Página 2 de 13");
  await click("Seleccionar Ep. 46");
  await click("Seleccionar rango");
  await has("5 seleccionadas");
  assert.equal(await evaluate(`Boolean(document.querySelector('[data-testid="granular-confirmation-bar"]'))`),false);
  await capture("b-rango-entre-paginas");
  await click("Marcar selección");
  await capture("b-confirmacion-390");
  for(const width of [320,768,1280]){
    await size(width,1000);
    await wait(()=>evaluate(`innerWidth===${width}&&document.documentElement.scrollWidth<=innerWidth+1`),"barra contextual sin desborde");
    await evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))");
    await capture("b-confirmacion-"+width);
  }
  await size(320,1000);
  await evaluate("document.body.style.zoom='2'");
  await wait(()=>evaluate("document.documentElement.scrollWidth<=innerWidth+1"),"confirmación con texto ampliado");
  const controlsInViewport=()=>evaluate(`["Confirmar","Cancelar"].every(label=>{
    const button=document.querySelector('[data-testid="granular-confirmation-bar"] [aria-label="'+label+'"]');
    const rect=button?.getBoundingClientRect();
    return rect&&rect.top>=0&&rect.bottom<=innerHeight+1&&document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)?.closest("button")===button;
  })`);
  await wait(controlsInViewport,"Confirmar y Cancelar visibles y alcanzables al 200 %");
  await wait(()=>evaluate(`(()=>{
    const details=${region("granular-confirmation-details")};
    if(!details||details.scrollHeight<=details.clientHeight)return false;
    details.scrollTop=details.scrollHeight;
    return details.scrollTop>0;
  })()`),"opciones de fecha desplazables al 200 %");
  await wait(controlsInViewport,"acciones visibles después de desplazar las opciones de fecha");
  await capture("b-confirmacion-320-200");
  await evaluate(`document.querySelector('[data-testid="granular-confirmation-bar"] [aria-label="Confirmar"]').focus()`);
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
  await wait(()=>evaluate('document.activeElement?.getAttribute("aria-label")==="Cancelar"'),"Tab alcanza Cancelar al 200 %");
  const cancel=await evaluate(`(()=>{
    const bounds=document.activeElement.getBoundingClientRect();
    return {x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2};
  })()`);
  for(const type of ["mousePressed","mouseReleased"])
    await cdp("Input.dispatchMouseEvent",{type,...cancel,button:"left",clickCount:1});
  await wait(()=>evaluate(`!document.querySelector('[data-testid="granular-confirmation-bar"]')`),"Cancelación al 200 %");
  await wait(()=>evaluate('document.activeElement?.getAttribute("aria-label")==="Marcar selección"'),"retorno de foco al cerrar");
  await evaluate("document.body.style.zoom='1'");
  await stat("Vistos","0");
  await click("Marcar selección");
  await wait(()=>evaluate('document.activeElement?.getAttribute("aria-label")==="Confirmar"'),"foco inicial en Confirmar");
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
  await wait(()=>evaluate(`!document.querySelector('[data-testid="granular-confirmation-bar"]')`),"Escape cierra la confirmación");
  await stat("Vistos","0");
  const beforeMark=await evaluate(`${inventory}.scrollTop`);
  await click("Marcar selección");
  await evaluate("document.body.style.zoom='2'");
  await wait(controlsInViewport,"Confirmar alcanzable al 200 % antes de marcar");
  const confirmAtZoom=await evaluate(`(()=>{
    const bounds=document.querySelector('[data-testid="granular-confirmation-bar"] [aria-label="Confirmar"]').getBoundingClientRect();
    return {x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2};
  })()`);
  for(const type of ["mousePressed","mouseReleased"])
    await cdp("Input.dispatchMouseEvent",{type,...confirmAtZoom,button:"left",clickCount:1});
  await stat("Vistos","5");
  await evaluate("document.body.style.zoom='1'");
  await has("Página 2 de 13");
  assert.ok(Math.abs(await evaluate(`${inventory}.scrollTop`)-beforeMark)<=8);
  await click("Desmarcar Ep. 46");
  await click("Confirmar");
  await stat("Vistos","4");
  await click("Seleccionar Ep. 46");
  await click("Anterior");
  await has("Página 1 de 13");
  await reachPageEnd();
  await click("Seleccionar Ep. 42");
  await click("Seleccionar rango");
  await has("5 seleccionadas");
  await stat("Vistos","4");
  await click("Marcar selección");
  await has("1 unidades afectadas");
  await click("Confirmar");
  await stat("Vistos","5");
  await click("Siguiente");
  await has("Página 2 de 13");
  await click("Seleccionar Ep. 46");
  await click("Anterior");
  await has("Página 1 de 13");
  await reachPageEnd();
  await click("Seleccionar Ep. 42");
  await click("Seleccionar rango");
  await has("5 seleccionadas");
  await stat("Vistos","5");
  await click("Editar fechas de la selección");
  await click("Hoy");
  await click("Confirmar");
  await stat("Vistos","5");
  await reachPageEnd();
  await click("Seleccionar Ep. 42");
  await click("Siguiente");
  await has("Página 2 de 13");
  await click("Seleccionar Ep. 46");
  await click("Seleccionar rango");
  await has("5 seleccionadas");
  await click("Desmarcar selección");
  await click("Confirmar");
  await stat("Vistos","0");
  await cdp("Page.navigate",{url:`http://127.0.0.1:${port}/dev/granular-review?size=12&rangecheck=1`});
  await click("Abrir lista TEST");
  await click("Seleccionar Ep. 1");
  await click("Seleccionar Ep. 5");
  await has("2 seleccionadas");
  assert.ok(!(await body()).includes("Seleccionar rango"));
  await click("Cambiar revisión TEST");
  await wait(async()=>!(await body()).includes("2 seleccionadas"),"invalidación de selección por revisión externa");
  await click("Seleccionar Ep. 1");
  await selectSource("Guía TMDB");
  await has("Guía aún no descargada");
  assert.ok(!(await body()).includes("1 seleccionada"));
  assert.deepEqual(external,[]);
  console.log("PASS regiones independientes, ventana de 500, selección entre páginas y cancelación");
  return;
 }
 if(process.env.EDITORIAL_V4_PREVIEW_TEST){
  await open("12");
  await selectSource("Tu lista");
  await click("Volver a ficha TEST");
  await assertOnlyPreviewSource("Tu lista");
  await click("Abrir guía Kitsu TEST");
  await has("Cobertura desconocida");
  await click("Descargar guía");
  await stat("Próximos","4");
  await fill("Buscar unidades","8");
  await click("Seleccionar Ep. 8");
  await click("Marcar hasta aquí");
  await click("Confirmar");
  await stat("Vistos","7");
  await fill("Buscar unidades","105");
  await click("Marcar Episodio sin número");
  await click("Confirmar");
  await stat("Vistos","8");
  await click("Volver a ficha TEST");
  await stat("Vistos","8");
  await stat("Conocidos","12");
  await stat("Próximos","4");
  await has("Próxima emisión prevista");
  await assertOnlyPreviewSource("Guía Kitsu");
  assert.equal(await evaluate(`document.querySelector('[aria-label="Avance sobre unidades conocidas"]')?.getAttribute("aria-valuenow")`),"67");
  await capture("a-r04-ficha-390");
  await click("Tema claro TEST");
  await has("Tema TEST: claro");
  await size(320,1000);
  await wait(()=>evaluate("innerWidth===320&&document.documentElement.scrollWidth<=321"),"ficha compacta sin desborde");
  await capture("a-r04-ficha-clara-320");
  await click("Ver episodios");
  await stat("Vistos","8");
  await selectSource("Guía TMDB");
  await has("Guía aún no descargada");
  await open("partial");
  await click("Descargar guía");
  await stat("Conocidos","320");
  await click("Volver a ficha TEST");
  await has("Cobertura parcial");
  await capture("a-r04-ficha-parcial");
  await open("expired");
  await click("Volver a ficha TEST");
  await has("Información vencida");
  assert.ok(!(await body()).includes("Próxima emisión prevista"));
  await capture("a-r04-ficha-vencida");
  await cdp("Page.navigate",{url:`http://127.0.0.1:${port}/dev/granular-review?kind=manga&size=12`});
  await stat("Leídos","0");
  await stat("Conocidos","12");
  await has("Ver capítulos");
  assert.ok(!(await body()).includes("Guía Kitsu ·"));
  await capture("a-r04-ficha-capitulos");
  assert.deepEqual(external,[]);
  console.log("PASS ficha compacta Kitsu, Tu lista, TMDB, parcial, vencida y Capítulos");
  return;
 }
 await open("12");
 await has("Cobertura desconocida");
 await stat("Conocidos","0");
 await has("Guía aún no descargada");
 if(process.env.EDITORIAL_V4_EVIDENCE){
   await click("Descargar guía");
   await click("Cancelar descarga");
   await has("Descarga cancelada");
   await stat("Conocidos","0");
   await capture("a-r03-cancelada");
 }
 await click("Descargar guía");
 await has("Descargando guía…");
 if(process.env.EDITORIAL_V4_EVIDENCE)await capture("a-descarga-activa");
 await has("Próxima fecha prevista según Kitsu");
 await stat("Vistos","0");
 await stat("Conocidos","12");
 await stat("Próximos","4");
 await has("Descarga finalizada");
 await click("Actualizar guía");
 await click("Cancelar descarga");
 await has("Actualización cancelada");
 await has("La sesión terminó sin confirmar cambios en la guía guardada.");
 await stat("Conocidos","12");
 if(process.env.EDITORIAL_V4_EVIDENCE){
   for(const width of [320,390,768,1280]){
     await size(width,1000);
     await wait(()=>evaluate(`innerWidth===${width}&&document.documentElement.scrollWidth<=innerWidth+1`),"resumen sin desborde");
     await evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))");
     await capture("a-r01-resumen-"+width);
   }
   await size(390,1000);
   await wait(()=>evaluate(`(()=>{
     const rows=[...document.querySelectorAll('[data-testid="granular-unit-row"]')].slice(0,3);
     return rows.length===3&&rows[0].offsetTop===rows[1].offsetTop&&rows[2].getBoundingClientRect().top>rows[1].getBoundingClientRect().top;
   })()`),"mosaico móvil estabilizado antes de expandir");
 }
 await expandSummary();
 await has("8 con fecha pasada");
 if(process.env.EDITORIAL_V4_EVIDENCE)await capture("a-detalles-expandidos");
 await has("4 previstos");
 await has("Próxima fecha prevista según Kitsu");
 const hasEpisodeImage=()=>evaluate("Boolean(document.querySelector('img[alt=\"Imagen de Ep. 1\"]'))");
 assert.equal(await hasEpisodeImage(),false);
 assert.equal(thumbnailRequests.length,0);
 await click("Lista");
 await fill("Buscar unidades","2,5");
 await has("2 unidades locales");
 await fill("Buscar unidades","9");
 await click("Opciones de Ep. 9");
 await click("Marcar");
 await has("también autorizás marcar Ep. 9");
 await click("Fecha elegida");
 await fill("Fecha de consumo (AAAA-MM-DD)","2024-02-29");
 await click("Confirmar");
 await has("1 unidad confirmada.");
 await click("Seleccionar Ep. 9");
 await has("1 seleccionada");
 await click("Actualizar guía");
 await has("Actualizando guía…");
 await wait(async()=>!(await body()).includes("1 seleccionada"),"selección invalidada al actualizar");
 await selectSource("Tu lista");
 await has("12 unidades locales");
 await stat("Vistos","0");
 await stat("Conocidos","12");
 if(process.env.EDITORIAL_V4_EVIDENCE)await capture("a-r01-manual");
 await selectSource("Guía TMDB");
 await has("Guía aún no descargada");
 await click("Gestionar inventario");
 await click("Actualizar temporada");
 await has("TEST Unidad 1");
 await stat("Conocidos","1");
 await has("1 marca fuera del conteo mostrado");
 assert.equal(await accredited(),null);
 if(process.env.EDITORIAL_V4_EVIDENCE){
   await capture("a-r02-tmdb-sin-denominador");
   await click("Consultar temporadas");
   await click("Elegir temporada");
   await click("T1");
   await click("Actualizar temporada");
   await stat("Conocidos","12");
   await has("0 de 11 episodios estrenados");
   assert.equal(await accredited(),"0");
   await has("1 marca fuera del conteo mostrado");
   await capture("a-r02-tmdb-acreditada");
 }
 await selectSource("Guía Kitsu");
 await has("Próxima fecha prevista según Kitsu");
 await stat("Vistos","1");
 await has("Última posición: T3 · E10");
 await fill("Buscar unidades","9");
 await has("Consumo: 29/02/2024");
 await click("Opciones de Ep. 9");
 await click("Editar fecha");
 await click("Cancelar");
 await fill("Buscar unidades"," ");
 await has("Seleccionar página");
 await wait(()=>evaluate('Boolean(document.querySelector("[data-testid=granular-unit-row]"))'),"lista móvil cargada");
 await capture("kitsu-12-390");
 if(process.env.EDITORIAL_V4_EVIDENCE){
   await evaluate('document.querySelector("[data-testid=granular-unit-row]").scrollIntoView({block:"center"})');
   await capture("a-lista-movil");
 }
 await click("Cuadrícula");
 await size(1280,1000);
 await has("Un título editorial largo");
 const mosaicHeights=await evaluate(`[...document.querySelectorAll('[data-testid="granular-unit-row"]')].map(node=>node.firstElementChild.getBoundingClientRect().height)`);
 assert.ok(mosaicHeights.length>=4);
 assert.equal(new Set(mosaicHeights).size,1);
 await capture("kitsu-mosaico-metadata");
 if(process.env.EDITORIAL_V4_EVIDENCE){
   await size(768,1024);
   await wait(()=>evaluate('document.querySelectorAll("[data-testid=granular-unit-row]").length>=3'),"filas del mosaico tablet");
   await capture("a-mosaico-tablet");
   await size(390,1000);
   await wait(()=>evaluate(`(()=>{
     const tops=[...document.querySelectorAll('[data-testid="granular-unit-row"]')].slice(0,3).map(node=>node.getBoundingClientRect().top);
     return tops.length===3&&tops[0]===tops[1]&&tops[2]>tops[1];
   })()`),"dos columnas en el mosaico móvil");
   await capture("a-movil-completo");
   await evaluate('document.querySelector("[data-testid=granular-unit-row]").scrollIntoView({block:"center"})');
   await capture("a-mosaico-movil");
   await click("Seleccionar página");
   await has("12 seleccionadas");
   await capture("a-barra-contextual");
   await click("Limpiar selección");
   await size(1280,1000);
   await wait(()=>evaluate(`(()=>{
     const tops=[...document.querySelectorAll('[data-testid="granular-unit-row"]')].slice(0,3).map(node=>node.getBoundingClientRect().top);
     return tops.length===3&&tops.every(top=>top===tops[0]);
   })()`),"mosaico de escritorio");
 }
 await click("Información de Ep. 4");
 await has("Un título editorial largo");
 assert.equal(thumbnailRequests.length,0);
 await click("Cerrar Ep. 4");
 await size(390,1000);
 await click("Lista");
 await click("Opciones de Ep. 1");
 await click("Mostrar sinopsis e imagen");
 await has("TEST · Sinopsis revelada");
 await wait(hasEpisodeImage,"arte local después de revelar");
 await wait(()=>thumbnailRequests.some(url=>url.includes("/estacion.png")),"solicitud de arte local después de revelar");
 await fill("Buscar unidades","105");
 await has("1 unidades locales");
 await has("Episodio sin número");
 await size(320,1000);
 await capture("kitsu-sin-numero-320");
 await evaluate("document.body.style.zoom='2'");
 await wait(()=>evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"),"sin desborde al 200 %");
 await capture("kitsu-texto-200-320");
 await evaluate("document.body.style.zoom='1'");
 await click("Seleccionar Episodio sin número");
 await has("1 seleccionada");
 assert.ok(!(await body()).includes("Marcar hasta aquí"));
 await click("Marcar selección");
 await click("Confirmar");
 await has("1 unidad confirmada.");
 await open("partial");
 await click("Descargar guía");
 await has("Cobertura parcial");
 await has("Descarga parcial");
 await stat("Conocidos","320");
 if(process.env.EDITORIAL_V4_EVIDENCE)await capture("a-r03-parcial");
 await expandSummary();
 await has("320 obtenidos");
 await fill("Buscar unidades","sin-coincidencias-TEST");
 await has("Sin coincidencias en el inventario local.");
 await has("Cobertura parcial");
 await fill("Buscar unidades"," ");
 await click("Continuar descarga");
 await has("380 obtenidos");
 await open("retained");
 await has("Consulta sin episodios");
 await expandSummary();
 await has("Fechas pendientes de revalidar: 12");
 assert.equal(await evaluate(`document.querySelector('[data-testid="granular-summary-próximos"]')`+"!==null"),false);
 if(process.env.EDITORIAL_V4_EVIDENCE)await capture("a-r01-conservadas");
 assert.ok(!(await body()).includes("Próxima fecha prevista"));
 await fill("Buscar unidades","9");
 await click("Opciones de Ep. 9");
 await click("Marcar");
 await has("también autorizás marcar Ep. 9");
 await click("Cancelar");
 await open("expired");
 await has("Información vencida");
 assert.equal(await evaluate(`document.querySelector('[data-testid="granular-summary-próximos"]')`+"!==null"),false);
 assert.ok(!(await body()).includes("Guía descargada"));
 if(process.env.EDITORIAL_V4_EVIDENCE)await capture("a-r03-vencida");
 await open("conflict");
 await click("Descargar guía");
 await expandSummary();
 await has("3 referencias pendientes de reconciliación");
 await selectSource("Unidades históricas");
 await has("Histórica");
 await fill("Buscar unidades","Histórica con grupo A");
 await click("Seleccionar T2 · E04");
 await has("1 seleccionada");
 assert.ok(!(await body()).includes("Marcar hasta aquí"));
 await click("Marcar selección");
 await has("también autorizás marcar T2 · E04");
 await click("Cancelar");
 const requestsBeforeClosedGate=thumbnailRequests.length;
 await open("12&art=closed");
 await click("Descargar guía");
 await expandSummary();
 await has("12 obtenidos");
 await expandSummary();
 await has("8 con fecha pasada");
 assert.equal(await hasEpisodeImage(),false);
 await click("Opciones de Ep. 1");
 await click("Mostrar sinopsis e imagen");
 await has("TEST · Sinopsis revelada");
 assert.equal(await hasEpisodeImage(),false);
 assert.equal(thumbnailRequests.length,requestsBeforeClosedGate);
 await capture("kitsu-arte-cerrado");
 await size(1280,1000);
 await open("long&stress=1");
 if(process.env.EDITORIAL_V4_EVIDENCE){
   await click("Volver a ficha TEST");
   await click("Tema oscuro TEST");
   await has("Tema TEST: oscuro");
   await click("Abrir guía Kitsu TEST");
   await has("Página 1 de 125");
   await has("TEST · Episodio 1");
   await capture("a-escritorio-oscuro");
   await click("Volver a ficha TEST");
   await click("Tema claro TEST");
   await has("Tema TEST: claro");
   await click("Abrir guía Kitsu TEST");
   await has("Página 1 de 125");
   await has("TEST · Episodio 1");
   await capture("a-escritorio-claro");
 }
 await has("Página 1 de 125");
 await has("TEST · Episodio 1");
 await capture("kitsu-barra-escritorio");
 await size(390,1000);
 await capture("kitsu-barra-movil");
 await size(320,1000);
 await evaluate("document.body.style.zoom='2'");
 await wait(()=>evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"),"barra sin desborde").catch(async error=>{
   await capture("a-desborde-diagnostico");
   const overflow=await evaluate(`[...document.querySelectorAll("body *")].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,12)
     .map(e=>[e.tagName,e.getAttribute("aria-label"),e.getBoundingClientRect().right])`);
   throw Error(error.message+" | "+JSON.stringify(overflow));
 });
 await evaluate("document.body.style.zoom='1'");
 await size(1280,1000);
 await click("Página 1 de 125");
 await capture("kitsu-editar-pagina");
 await fill("Página local","999");
 await click("Ir");
 await has("Ingresá una página válida.");
 await fill("Página local","125");
 assert.ok(!(await body()).includes("TEST · Episodio 4961"));
 await wait(()=>evaluate("document.activeElement?.getAttribute('aria-label')==='Página local'"),"foco de página local");
 await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",code:"Enter",windowsVirtualKeyCode:13});
 await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",code:"Enter",windowsVirtualKeyCode:13});
 await has("Cargando página…");
 await has("TEST · Episodio 4961");
 await click("Volver a ficha TEST");
 await click("Abrir guía Kitsu TEST");
 await has("TEST · Episodio 4961");
 await expandSummary();
 await has("2000 con fecha pasada");
 await has("3000 previstos");
 await click("Ocultar detalles");
 await click("Filtros");
 await click("Sin marcar");
 await fill("Buscar unidades","Episodio 49");
 await has("Página 1 de 3");
 await has("TEST · Episodio 4901");
 await evaluate("document.activeElement?.blur()");
 await click("Siguiente");
 await has("TEST · Episodio 4929");
 await click("Volver a ficha TEST");
 await click("Abrir guía Kitsu TEST");
 await has("Página 124 de 125");
 await click("Lista");
 await wait(()=>evaluate(`(()=>{
   const inventory=document.querySelector('[data-testid="granular-inventory-scroll"]');
   if(inventory?.innerText.includes("TEST · Episodio 4929"))return true;
   if(inventory)inventory.scrollTop+=160;
   return false;
 })()`),"episodio 4929 en la página restaurada");
 await capture("kitsu-5000-1280");
 await fill("Buscar unidades","3200");
 await click("Seleccionar Ep. 3200");
 await fill("Buscar unidades","3198");
 await click("Seleccionar Ep. 3198");
 await click("Seleccionar rango");
 await has("3 seleccionadas");
 await stat("Vistos","0");
 assert.equal(await evaluate(`Boolean(document.querySelector('[data-testid="granular-confirmation-bar"]'))`),false);
 await capture("b-seleccion-rango");
 await click("Marcar selección");
 await has("3 episodios anunciados");
 await click("Confirmar");
 await has("3 unidades confirmadas.");
 await click("Gestionar inventario");
 await click("Desmarcar todos");
 await has("3 marcas a quitar");
 await click("Confirmar");
 await has("3 unidades desmarcadas.");
 await fill("Buscar unidades","3200");
 await click("Seleccionar Ep. 3200");
 await click("Marcar hasta aquí");
 await has("3200 marcas nuevas");
 await has("1200 episodios anunciados");
 await size(390,1000);
 await wait(()=>evaluate(`getComputedStyle(document.querySelector('[data-testid="granular-confirmation-bar"]').firstElementChild).flexDirection==="column"`),
   "confirmación apilada en móvil");
 assert.equal(await evaluate(`document.querySelectorAll('[data-testid="granular-confirmation-bar"] [role=button]').length`),2);
 await wait(()=>evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"),"confirmación compacta sin desborde");
 await capture("kitsu-confirmacion-1200-anunciados");
 await click("Confirmar");
 await has("3200 marcas nuevas confirmadas.");
 await size(1280,1000);
 await open("interval");
 await fill("Buscar unidades","1020");
 await has("TEST · Episodio 1020");
 await click("Seleccionar Ep. 1020");
 await click("Marcar hasta aquí");
 await has("1020 marcas nuevas");
 await capture("kitsu-confirmacion-inferior");
 await click("Confirmar");
 await has("500 confirmadas · 520 pendientes");
 await has("El lote actual quedó pendiente.");
 await has("500 confirmadas · 520 pendientes");
 await capture("kitsu-intervalo-fallo");
 const dismiss=await wait(()=>evaluate(`(()=>{
   const button=document.querySelector('[aria-label="Cerrar confirmación"]');
   if(!button||button.disabled)return false;
   const bounds=button.getBoundingClientRect();
   return {x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2};
 })()`),"posición de Cerrar confirmación");
 for(const type of ["mousePressed","mouseReleased"])
   await cdp("Input.dispatchMouseEvent",{type,...dismiss,button:"left",clickCount:1});
 await wait(()=>evaluate(`!document.querySelector('[data-testid="granular-confirmation-bar"]')`),"confirmación cerrada");
 await click("Gestionar inventario");
 await click("Desmarcar todos");
 await has("500 marcas a quitar");
 await capture("kitsu-desmarcar-todos");
 await click("Cancelar");
 await stat("Vistos","500");
 await click("Gestionar inventario");
 await click("Desmarcar todos");
 await click("Confirmar");
 await has("500 unidades desmarcadas.");
 assert.deepEqual(external,[]);
 assert.deepEqual(duplicateKeys,[]);
 console.log("PASS Chrome y Expo Router TEST: casos Kitsu, ventana local, restauración y segundo lote. Cero solicitudes externas.");
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{ws?.close();for(const child of children) child.kill();});
