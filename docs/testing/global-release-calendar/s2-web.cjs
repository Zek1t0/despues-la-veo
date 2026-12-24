const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{spawn}=require("node:child_process");
const chrome=process.env.CHROME_PATH||"C:/Program Files/Google/Chrome/Application/chrome.exe";
const out=path.resolve(".expo/global-release-calendar-s2-evidence"),port=Number(process.env.CALENDAR_TEST_PORT||8297),children=[],logs=[];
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
 await cdp("Page.enable");await cdp("Runtime.enable");
 await cdp("Emulation.setDeviceMetricsOverride",{width:900,height:1000,deviceScaleFactor:1,mobile:false});
 await cdp("Emulation.setEmulatedMedia",{features:[{name:"prefers-color-scheme",value:"dark"}]});
 await cdp("Page.navigate",{url:"http://localhost:"+port+"/dev/calendar-review"});
 await has("Preparar calendario TEST");await click("Preparar calendario TEST");await has("Próximos lanzamientos");await has("Horizonte de cristal");await has("Estación lunar");await has("Jardín nocturno");
 await screenshot("actividad-oscuro");
 await click("Metadata");await has("Próximos lanzamientos");await has("Jardín nocturno");
 await click("Mi actividad");await has("Próximos lanzamientos");await has("Historial local");
 const oldest=new Date(Date.now()-44*86400000).toLocaleDateString("es-AR",{day:"numeric",month:"long",year:"numeric"});
 await wait(async()=>{
   await evaluate("(()=>{for(const el of document.querySelectorAll('*'))if(el.scrollHeight>el.clientHeight+100&&getComputedStyle(el).overflowY==='auto')el.scrollTop=el.scrollHeight;return true})()");
   return String(await evaluate("document.body.innerText")).includes(oldest);
 },"paginación de actividad");
 await evaluate("(()=>{for(const el of document.querySelectorAll('*'))if(el.scrollTop>0)el.scrollTop=0;return true})()");
 await has("Próximos lanzamientos");await click("Todos");
 await click("Actualizar biblioteca");await has("Último intento:");await wait(async()=>!(await evaluate("document.body.innerText")).includes("Último intento: sin revisiones"),"revisión manual");
 await click("Ver calendario");await has("Preferencias visuales");await has("Horizonte de cristal");await screenshot("calendario-oscuro");
 await click("Preferencias visuales");await has("Mostrar cantidades");await screenshot("preferencias-oscuro");
 await click("Mostrar cantidades");await click("Solo agenda");await click("Ocultar preferencias");
 await click("Mes siguiente");await click("Mes anterior");await click("Hoy");await has("Horizonte de cristal");
 await click("Filtros");await has("Idioma de publicaciones");await click("es");await has("Jardín nocturno");await click("Restablecer filtros");await click("Ocultar filtros");
 const detail=await evaluate("([...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label')).find(s=>s.startsWith('Abrir Horizonte de cristal')))");
 assert.ok(detail);await click(detail);await has("Horizonte de cristal");await click("Volver");await has("Preferencias visuales");
 await click("Volver");await has("Próximos lanzamientos");
 await cdp("Page.navigate",{url:"http://localhost:"+port+"/dev/calendar-review"});await has("Tema claro TEST");await click("Tema claro TEST");await has("Próximos lanzamientos");await has("Horizonte de cristal");
 await sleep(600);await screenshot("actividad-claro");
 await click("Ver calendario");await has("Preferencias visuales");await screenshot("calendario-claro");
 await click("Preferencias visuales");await has("Mostrar cantidades");await screenshot("preferencias-claro");
 assert.equal(await evaluate("document.querySelector('[aria-label=\"Mostrar cantidades\"]')?.getAttribute('aria-checked')"),"true");
 await click("Ninguna");await click("Ocultar preferencias");
 await cdp("Emulation.setDeviceMetricsOverride",{width:360,height:850,deviceScaleFactor:1,mobile:false});await screenshot("calendario-compacto");
 await cdp("Page.navigate",{url:"http://localhost:"+port+"/calendario"});await has("Preferencias visuales");await click("Volver");await has("Próximos lanzamientos");
 console.log("PASS Chrome TEST: calendario, actividad, filtros, preferencias, navegación, temas. Capturas: "+out);
})().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{ws?.close();for(const child of children)child.kill()});
