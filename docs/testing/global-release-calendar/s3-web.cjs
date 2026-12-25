const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{spawn}=require("node:child_process");
const chrome=process.env.CHROME_PATH||"C:/Program Files/Google/Chrome/Application/chrome.exe";
const out=path.resolve(".expo/global-release-calendar-s3-evidence"),port=Number(process.env.CALENDAR_TEST_PORT||8309),children=[],logs=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn,label){const end=Date.now()+120000;while(Date.now()<end){try{const result=await fn();if(result)return result}catch{}await sleep(300)}throw Error("Timeout "+label+" "+logs.join("").slice(-1000))}
function start(file,args,env){const child=spawn(file,args,{env,windowsHide:true,stdio:["ignore","pipe","pipe"]});children.push(child);child.stdout.on("data",v=>logs.push(String(v)));child.stderr.on("data",v=>logs.push(String(v)));return child}
let ws;
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 start(process.execPath,[require.resolve("expo/bin/cli"),"start","--web","--localhost","--port",String(port)],{...process.env,EXPO_PUBLIC_CALENDAR_TEST:"1",EXPO_PUBLIC_MEDIA_REVIEW:"0",EXPO_NO_DOTENV:"1",EXPO_OFFLINE:"1",CI:"1"});
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"TEST-calendar-chrome-"));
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
 await cdp("Page.enable");await cdp("Runtime.enable");await cdp("Network.enable");
 const external=[];
 ws.addEventListener("message",event=>{
   const message=JSON.parse(event.data);
   if(message.method==="Network.requestWillBeSent"){
     const url=message.params.request.url;
     if(/^https?:/.test(url)&& !/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))external.push(url);
   }
 });
 await cdp("Emulation.setDeviceMetricsOverride",{width:900,height:1000,deviceScaleFactor:1,mobile:false});
 await cdp("Page.navigate",{url:"http://localhost:"+port+"/dev/calendar-review"});
 await has("Preparar calendario TEST");await click("Preparar calendario TEST");await has("Horizonte de cristal");await has("Estación lunar");await has("Jardín nocturno");
 const before=await evaluate("calendarTestAudit.snapshot()");
 await click("Ver calendario");await has("Hora desconocida");await has("Publicación de traducción");await has("Cobertura parcial");
 await click("Mes siguiente");await click("Hoy");await has("Jardín nocturno");
 await click("Filtros");await click("es");await has("MangaDex · es");await click("Restablecer filtros");await click("Ocultar filtros");
 await evaluate("calendarTestAudit.invalidate(true)");await has("No se pudo leer el calendario local");await screenshot("error-calendario");
 await evaluate("calendarTestAudit.clearFailure()");await click("Reintentar");await has("Horizonte de cristal");
 const detail=await evaluate("([...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label')).find(s=>s.startsWith('Abrir Horizonte de cristal')))");
 assert.ok(detail);await click(detail);await wait(()=>evaluate("location.pathname.startsWith('/title/')"),"ficha local");await click("Volver");await has("Preferencias visuales");
 await click("Mes anterior");await has("Sin eventos conocidos en este intervalo");await screenshot("calendario-vacio");
 await click("Hoy");await has("Horizonte de cristal");
 await cdp("Emulation.setDeviceMetricsOverride",{width:360,height:850,deviceScaleFactor:1,mobile:false});
 await evaluate("document.body.style.zoom = '125%'");
 await screenshot("calendario-compacto-ampliado");
 await click("Volver");await has("Próximos lanzamientos");
 await evaluate("calendarTestAudit.invalidate(true)");await has("No se pudieron leer los próximos lanzamientos");await has("Historial local");await screenshot("actividad-error");
 await evaluate("calendarTestAudit.clearFailure()");await click("Reintentar lanzamientos");await has("Jardín nocturno");
 await click("Ver calendario");await click("Preferencias visuales");await click("Mostrar cantidades");
 await wait(()=>evaluate("calendarTestAudit.writes.length===1"),"persistencia explícita de preferencias");
 assert.equal(await evaluate("calendarTestAudit.writes[0]?.startsWith('INSERT INTO app_preferences ')"),true);
 assert.equal(await evaluate("calendarTestAudit.artworkReads()"),0);
 assert.equal(await evaluate("calendarTestAudit.snapshot()"),before);
 assert.deepEqual(external,[]);
 console.log("PASS Chrome TEST S3: mixed calendar, empty/error/recovery, local detail, zero remote requests, stable content, one explicit preference write, zero web artwork reads.");
})().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{ws?.close();for(const child of children)child.kill()});
