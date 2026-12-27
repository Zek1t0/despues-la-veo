const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{spawn}=require("node:child_process");
const chrome=process.env.CHROME_PATH||"C:/Program Files/Google/Chrome/Application/chrome.exe";
const out=path.resolve(".expo/consumption-history-s2-evidence"),port=Number(process.env.CONSUMPTION_TEST_PORT||8307),children=[],logs=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn,label){const end=Date.now()+120000;while(Date.now()<end){try{const result=await fn();if(result)return result}catch{}await sleep(300)}throw Error("Timeout "+label+" "+logs.join("").slice(-1000))}
function start(file,args,env){const child=spawn(file,args,{env,windowsHide:true,stdio:["ignore","pipe","pipe"]});children.push(child);child.stdout.on("data",v=>logs.push(String(v)));child.stderr.on("data",v=>logs.push(String(v)));return child}
let ws;
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 start(process.execPath,[require.resolve("expo/bin/cli"),"start","--web","--localhost","--port",String(port)],{...process.env,EXPO_PUBLIC_CONSUMPTION_TEST:"1",EXPO_PUBLIC_MEDIA_REVIEW:"0",EXPO_NO_DOTENV:"1",EXPO_OFFLINE:"1",CI:"1"});
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"TEST-consumption-chrome-"));
 start(chrome,["--headless=new","--no-first-run","--disable-gpu","--disable-background-networking","--disable-breakpad","--disable-crash-reporter","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1","--remote-debugging-port=0","--remote-debugging-address=127.0.0.1","--user-data-dir="+profile,"about:blank"],process.env);
 const debug=await wait(()=>fs.readFileSync(path.join(profile,"DevToolsActivePort"),"utf8").match(/^\d+/)[0],"Chrome port");
 const page=await wait(async()=> (await (await fetch("http://127.0.0.1:"+debug+"/json/list")).json()).find(p=>p.type==="page"),"Chrome");
 await wait(async()=> (await fetch("http://localhost:"+port+"/status")).ok,"Metro");
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true})});
 let serial=0;const pending=new Map();
 ws.addEventListener("message",event=>{const response=JSON.parse(event.data),done=pending.get(response.id);if(done){pending.delete(response.id);done(response)}});
 async function cdp(method,params={}){const id=++serial,result=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method,params}))});if(result.error)throw Error(result.error.message);return result.result}
 async function evaluate(expression){const result=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.text);return result.result.value}
 const has=value=>wait(async()=>String(await evaluate("document.body?.innerText||''")).includes(value),value);
 async function click(label){await wait(()=>evaluate(`(()=>{const el=[...document.querySelectorAll('[aria-label]')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(label)})||[...document.querySelectorAll('div,button')].find(e=>e.textContent===${JSON.stringify(label)}&&e.children.length===0);if(!el)return false;el.click();return true})()`),"click "+label)}
 const screenshot=async name=>{await sleep(350);const {data}=await cdp("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});fs.writeFileSync(path.join(out,name+".png"),Buffer.from(data,"base64"))};

 await cdp("Page.enable"); await cdp("Runtime.enable"); await cdp("Network.enable");
 const providerRequests=[];
 ws.addEventListener("message",event=>{
   const message=JSON.parse(event.data);
   if(message.method==="Network.requestWillBeSent" &&
      /themoviedb\.org|tmdb\.org|kitsu\.io|mangadex\.org/.test(message.params.request.url)) providerRequests.push(message.params.request.url);
 });
 const origin="http://localhost:"+port;
 const body=()=>evaluate("document.body?.innerText||''");
 const viewport=(width,height)=>cdp("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
 async function startView(theme) {
   await cdp("Page.navigate",{url:origin+"/dev/consumption-review"});
   await click("Preparar consumo TEST "+theme);
   await has("Actividad"); await click("Historial y estadísticas"); await has("Horizonte de cristal");
 }
 async function openFilm() {
   const label=await wait(()=>evaluate("([...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label')).find(s=>s.startsWith('Abrir Horizonte de cristal,')))"),"ficha de película");
   await click(label);
   await has("Horizonte de cristal");
   await click("Editar fecha de finalización");
   await has("Fecha de finalización");
 }
 async function fill(label,value) {
   await wait(()=>evaluate(`(()=>{const el=document.querySelector('input[aria-label='+JSON.stringify(${JSON.stringify(label)})+']');if(!el)return false;el.focus();return true})()`),"campo "+label);
   await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"a",code:"KeyA",modifiers:2,windowsVirtualKeyCode:65});
   await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"a",code:"KeyA",modifiers:2,windowsVirtualKeyCode:65});
   await cdp("Input.insertText",{text:value});
 }
 await viewport(960,1000);
 await startView("oscuro");
 if (process.env.CONSUMPTION_S3 === "1") {
   await click("Totalidad");
   const film = "Abrir Horizonte de cristal, Obra finalizada, Fecha personal";
   const visible = label => wait(()=>evaluate(`(()=>{const el=[...document.querySelectorAll('[aria-label]')].find(node=>node.getAttribute('aria-label')===${JSON.stringify(label)});const rect=el?.getBoundingClientRect();return !!rect&&rect.top>=-1&&rect.bottom<=innerHeight+1})()`),"visible: "+label);
   await click(film); await has("Finalización:"); await click("Volver");
   await visible(film);
   await cdp("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
   await evaluate("document.body.style.zoom='1.25'");
   await evaluate(`document.querySelector('[aria-label="${film}"]').focus()`);
   await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
   await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
   await wait(()=>evaluate("document.activeElement?.getAttribute('aria-label')?.startsWith('Abrir Estación lunar')"),"foco siguiente con Tab");
   await click(film);
   await click("Editar fecha de finalización"); await click("Fecha manual");
   await fill("Fecha manual (AAAA-MM-DD)","2024-02-29"); await click("Guardar fecha"); await has("29/02/2024");
   await click("Volver"); await visible(film);
   await has("Ir al inicio del historial"); // The film now lies after the initial 30 rows.
   await click(film); await click("Editar fecha de finalización"); await click("Quitar fecha");
   await wait(async()=>!(await body()).includes("29/02/2024"),"retiro confirmado");
   await click("Volver");
   await visible("Abrir Estación lunar, Episodio 34, Tu lista");
   assert.ok(!(await body()).includes("Horizonte de cristal"));
   await click("Ir al inicio del historial"); await has("Jardín nocturno");
   await click("Volver"); await has("Actividad");
   assert.deepEqual(providerRequests,[]);
   console.log("PASS Chrome TEST S3: offline, teclado, ampliación, reubicación fuera de página y vecino tras retirar.");
   return;
 }
 if (process.env.CONSUMPTION_R01 === "1") {
   await click("Volver"); await click("Biblioteca");
   if (await evaluate("!!document.querySelector('[aria-label=\"Mostrar Biblioteca en detalle\"]')")) {
     await click("Mostrar Biblioteca en detalle");
   }
   const planned = "Marcar Horizonte de cristal como planeado";
   const done = "Marcar Horizonte de cristal como terminado";
   await click(planned); await has("se quitará la fecha de finalización"); await screenshot("r01-biblioteca-retiro");
   await click("Cancelar");
   await click(planned); await click("Confirmar cambio");
   await click(done); await screenshot("r01-biblioteca-completar"); await click("Cancelar");
   await click(done); await click("Omitir fecha");
   await click(planned); // The undated title returns to planned without a panel.
   await click(done); await click("Hoy");
   await wait(()=>evaluate(`!!document.querySelector('[aria-label="${planned}"]') && !document.querySelector('[role="dialog"]')`),"estado confirmado en Biblioteca");
   await cdp("Page.navigate",{url:origin+"/actividad"});
   await click("Historial y estadísticas"); await has("Horizonte de cristal");
   await click("Estadísticas"); await has("1 finalización"); await click("Historial");
   await click("Cargar más");
   const anchor = "Abrir Estación lunar, Episodio 33, Tu lista";
   await wait(async()=>evaluate(`(()=>{for(const el of document.querySelectorAll('*'))if(el.scrollHeight>el.clientHeight+50&&getComputedStyle(el).overflowY==='auto')el.scrollTop=el.scrollHeight;return !!document.querySelector('[aria-label="${anchor}"]')})()`),"ancla de la segunda página");
   await click(anchor);
   await wait(()=>evaluate("location.pathname === '/title/series'"),"ficha de la segunda página");
   await click("Cambiar estado: Viendo"); await click("Terminado"); await click("Hoy");
   await has("Finalización:"); await click("Volver");
   await wait(()=>evaluate(`(()=>{const el=document.querySelector('[aria-label="${anchor}"]');const rect=el?.getBoundingClientRect();return !!rect&&rect.top>=0&&rect.bottom<=innerHeight})()`),"ancla visible después de editar y volver");
   await screenshot("r01-historial-ancla");
   await evaluate("(()=>{for(const el of document.querySelectorAll('*'))if(el.scrollTop>0)el.scrollTop=0;return true})()");
   await click("Estadísticas"); await has("Finalizaciones\n2");
   console.log("PASS Chrome TEST S2-R01: Biblioteca, proyecciones y retorno invalidado a página avanzada.");
   return;
 }
 assert.ok(!(await body()).includes("Archivo reservado"));
 await screenshot("historial-oscuro");
 const scroll = end => evaluate(`(()=>{for(const el of document.querySelectorAll('*'))if(el.scrollHeight>el.clientHeight+50&&getComputedStyle(el).overflowY==='auto')el.scrollTop=${end ? "el.scrollHeight" : "0"};return true})()`);
 await click("Cargar más");
 await wait(async()=>{await scroll(true);return (await body()).includes("Episodio 34");},"último episodio de la segunda página");
 await scroll(false);
 await click("Estadísticas"); await has("Distribución por categoría"); await has("Marcas de capítulos");
 assert.ok(!(await body()).includes("Anime"));
 await screenshot("estadisticas-oscuro");
 await click("Año"); await has("Distribución por categoría");
 await click("Totalidad"); await has("Sin fecha: 1");
 await click("Filtros"); await click("Manga"); await has("Distribución por categoría");
 await click("Historial"); await has("Jardín nocturno");
 assert.ok(!(await body()).includes("Horizonte de cristal"));
 await click("Todas las categorías"); await click("Tu lista"); await has("Estación lunar");
 assert.ok(!(await body()).includes("Horizonte de cristal"));
 await click("Todas las fuentes"); await click("Filtrar por obra"); await has("Ruta de niebla"); await click("Ruta de niebla");
 await click("Sin fecha"); await has("Obra finalizada");
 await click("Filtrar por obra"); await click("Todas las obras"); await click("Todas las fuentes"); await click("Ocultar filtros");
 await click("Con fecha"); await click("Mes"); await has("Horizonte de cristal");
 await openFilm(); await click("Fecha manual"); await screenshot("editor-oscuro");
 await fill("Fecha manual (AAAA-MM-DD)","2025-02-30");
 await click("Guardar fecha"); await has("inválida");
 await fill("Fecha manual (AAAA-MM-DD)","2024-02-29"); await click("Guardar fecha"); await has("29/02/2024");
 await click("Editar fecha de finalización"); await click("Quitar fecha");
 await click("Cambiar estado: Terminado"); await click("Viendo");
 await click("Cambiar estado: Viendo"); await click("Terminado"); await click("Cancelar");
 await click("Cambiar estado: Viendo"); await click("Terminado"); await click("Omitir fecha");
 await click("Editar fecha de finalización"); await click("Hoy"); await has("Finalización:");
 await click("Cambiar estado: Terminado"); await click("Viendo"); await has("se quitará la fecha de finalización");
 await click("Cancelar"); await has("Finalización:");
 await click("Volver"); await has("Historial"); await has("Horizonte de cristal");
 assert.deepEqual(providerRequests,[]);
 await startView("claro"); await screenshot("historial-claro");
 await click("Estadísticas"); await has("Distribución por categoría"); await screenshot("estadisticas-claro");
 await click("Historial"); await openFilm(); await click("Fecha manual"); await screenshot("editor-claro"); await click("Cancelar"); await click("Volver");
 await viewport(390,844); await screenshot("historial-movil");
 await click("Estadísticas"); await has("Distribución por categoría"); await screenshot("estadisticas-movil");
 await click("Historial"); await openFilm(); await click("Fecha manual"); await screenshot("editor-movil"); await click("Cancelar");
 await cdp("Page.navigate",{url:origin+"/historial"}); await has("Historial"); await click("Volver"); await has("Actividad");
 console.log("PASS Chrome TEST S2. Capturas: "+out);
})().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{ws?.close();for(const child of children)child.kill()});
