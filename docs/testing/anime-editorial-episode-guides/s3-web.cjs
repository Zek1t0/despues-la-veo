const assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {spawn,execFileSync}=require('node:child_process');
const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out=path.resolve(process.env.EDITORIAL_EVIDENCE_DIR||'.expo/anime-editorial-s3-evidence');
const liveTest=process.env.S4_LIVE_TEST==='1';
const productionWeb=process.env.S4_WEB_EXPORT;
const routerTest=!!productionWeb||liveTest||process.env.S3_ROUTER_TEST==='1';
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
 start(process.execPath,[require.resolve('expo/bin/cli'),'start','--web','--localhost','--port',String(port)],{
  ...process.env,EXPO_PUBLIC_MEDIA_REVIEW:routerTest?'0':'1',EXPO_NO_DOTENV:'1',EXPO_OFFLINE:'1',CI:'1'});
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'TEST-S3-chrome-'));
 start(chrome,['--headless=new','--no-first-run','--disable-gpu','--disable-background-networking','--disable-breakpad','--disable-crash-reporter',
  ...(liveTest?[]:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']),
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
 ws.addEventListener('message',event=>{
  const response=JSON.parse(event.data),done=pending.get(response.id);
  if(done){pending.delete(response.id);done(response);}
  if(response.method==="Network.requestWillBeSent" && /\/(estacion|test)\.png(?:[?#]|$)/.test(response.params.request.url))
    thumbnailRequests.push(response.params.request.url);
  if(response.method==="Network.requestWillBeSent" && /^https?:/.test(response.params.request.url) &&
     !/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//.test(response.params.request.url)) external.push(response.params.request.url);
  if(liveTest&&response.method==="Fetch.requestPaused"){
   const {requestId,request}=response.params;
   const allowed=request.method==="GET" && /^https:\/\/kitsu\.io\/api\/edge\/anime\/11(?:\/episodes)?(?:\?|$)/.test(request.url);
   if(allowed){
    liveRequests.push(request.url);
    fs.writeFileSync(path.join(out,"web-live-requests.json"),JSON.stringify(liveRequests,null,2));
   }
   void cdp(allowed?"Fetch.continueRequest":"Fetch.failRequest",allowed?{requestId}:{requestId,errorReason:"BlockedByClient"});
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
 const has=value=>wait(async()=> (await body()).includes(value),value).catch(async error=>{throw Error(error.message+' | '+(await body()).slice(0,300));});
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
 if(routerTest){
  const backupFile=path.join(out,liveTest?"live-disposable-backup.json":"sensitive-disposable-backup.json");
  if(!liveTest||!fs.existsSync(backupFile))execFileSync(process.execPath,[path.join(__dirname,"s3-repositories.cjs"),backupFile]);
  let backup=fs.readFileSync(backupFile,"utf8");
  if(liveTest){
   const fixture=JSON.parse(backup.replaceAll('"5678"','"11"'));
   fixture.granular={enabled:[],groups:[],units:[],decisions:[]};
   fixture.activity=[];
   backup=JSON.stringify(fixture);
  }else{
  await cdp("Page.navigate",{url:base+"/settings/sensitive-content"});
  await click("Ocultar contenido marcado como sensible");
  await wait(()=>evaluate("document.querySelector('[role=switch]')?.checked === true && !document.querySelector('[role=switch]').disabled"),"preferencia sensible guardada");
  }
  await cdp("Page.navigate",{url:base+"/ajustes"});
  await has("Importar biblioteca");
  await evaluate(`(() => {
    const nativeClick=HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click=function(){
      if(this.type!=="file")return nativeClick.call(this);
      const transfer=new DataTransfer();
      transfer.items.add(new File([${JSON.stringify(backup)}],"TEST-v12.json",{type:"application/json"}));
      this.files=transfer.files;
      return this.dispatchEvent(new Event("change",{bubbles:true}));
    };
    window.confirm=()=>true;
  })()`);
  await click("Importar biblioteca");
  await has("Insertados: 1");
  if(liveTest){
   const route=base+"/title/TEST-S3/units?source=kitsu:11";
   await cdp("Page.navigate",{url:route});
   await has("Cobertura desconocida");
   assert.equal(liveRequests.length,0);
   const results={modality:"Chrome Web headless, Kitsu HTTPS",viewport:[390,1000]};
   async function action(label,finish){
    const before=liveRequests.length,start=performance.now();
    await click(label);
    const observed=await wait(async()=>{
     const output=await body();
     return output.includes(finish)&&!/(Descargando guía|Continuando descarga|Actualizando guía)…/.test(output)?"ok":output.includes("No se pudo conectar con Kitsu")?"network-error":null;
    },finish);
    if(observed!=="ok"){
     await capture("kitsu-web-error");
     throw Error("El navegador no pudo conectar con Kitsu. Ver web-live-network.json.");
    }
    const requests=liveRequests.slice(before);
    assert.ok(requests.length>0&&requests.length<=5);
    return {ms:Math.round(performance.now()-start),requests};
   }
   results.download=await action("Descargar guía","80 obtenidos");
   results.continuation=await action("Continuar descarga","140 obtenidos");
   results.refresh=await action("Actualizar guía","80 obtenidos");
   await has("Página 1 de 4");
   await cdp("Network.emulateNetworkConditions",{offline:false,latency:1500,downloadThroughput:-1,uploadThroughput:-1});
   await click("Actualizar guía");
   await click("Cancelar descarga");
   await cdp("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
   await stat("Conocidos","140");
   await cdp("Network.setBlockedURLs",{urls:["https://kitsu.io/*"]});
   await click("Actualizar guía");
   await has("No se pudo conectar con Kitsu");
   await stat("Conocidos","140");
   await cdp("Network.setBlockedURLs",{urls:[]});
   results.retry=await action("Reintentar","80 obtenidos");
   await wait(async()=>!(await body()).includes("Actualizando guía…"),"reintento finalizado");
   const navigationCount=liveRequests.length;
   let start=performance.now();
   await click("Siguiente");
   await has("Página 2 de 4");
   results.jumpMs=Math.round(performance.now()-start);
   start=performance.now();
   await fill("Buscar unidades","4");
   await wait(async()=>!(await body()).includes("Buscando episodios") && (await body()).includes("Ep. 4"),"resultado de búsqueda local");
   results.searchMs=Math.round(performance.now()-start);
   assert.equal(liveRequests.length,navigationCount);
   await cdp("Network.setBlockedURLs",{urls:["https://kitsu.io/*"]});
   await cdp("Page.navigate",{url:route});
   await stat("Conocidos","140");
   await has("Página 2 de 4");
   assert.equal(liveRequests.length,navigationCount);
   await capture("kitsu-real-web-offline");
   fs.writeFileSync(path.join(out,"web-live.json"),JSON.stringify(results,null,2));
   console.log("PASS Web live: explicit Kitsu download/continue/refresh and offline navigation.");
   return;
  }
  await cdp("Page.navigate",{url:base+"/title/TEST-S3/units?source=kitsu:5678"});
  await has("Contenido oculto");
  assert.ok(!(await body()).includes("Guía Kitsu"));
  await capture("kitsu-ruta-sensible");
  await click("Ver contenido");
  await has("Guía Kitsu");
  await has("Cobertura desconocida");
  if(productionWeb){
   await stat("Conocidos","9");
   if((await body()).includes("Descargar guía"))throw Error("Gate de producción abierto.");
   await capture("kitsu-produccion-web");
  }
  assert.deepEqual(external,[]);
  console.log("PASS ruta real de Episodios: preferencia sensible y revelación deliberada, restauración v12, cero red externa.");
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
  await stat("Conocidos","80");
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
   await has("Guía aún no descargada");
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
 await has("Guía descargada");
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
 await stat("Conocidos","80");
 if(process.env.EDITORIAL_V4_EVIDENCE)await capture("a-r03-parcial");
 await expandSummary();
 await has("80 obtenidos");
 await fill("Buscar unidades","sin-coincidencias-TEST");
 await has("Sin coincidencias en el inventario local.");
 await has("Cobertura parcial");
 await fill("Buscar unidades"," ");
 await click("Continuar descarga");
 await has("120 obtenidos");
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
