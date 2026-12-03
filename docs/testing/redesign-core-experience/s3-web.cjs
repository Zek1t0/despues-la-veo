const assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {spawn}=require('node:child_process');
const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out=path.resolve(process.env.REDESIGN_EVIDENCE_DIR||'.expo/redesign-s3-evidence');
const port=Number(process.env.S3_METRO_PORT||8225);
const routerTest=process.env.S3_ROUTER_TEST==='1';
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
 start(process.execPath,[require.resolve('expo/bin/cli'),'start','--web','--localhost','--port',String(port)],{
  ...process.env,EXPO_PUBLIC_MEDIA_REVIEW:routerTest?'0':'1',EXPO_NO_DOTENV:'1',EXPO_OFFLINE:'1',CI:'1'});
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'TEST-S3-chrome-'));
 start(chrome,['--headless=new','--no-first-run','--disable-gpu','--disable-background-networking','--disable-breakpad','--disable-crash-reporter',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
  '--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'about:blank'],process.env);
 const debug=await wait(()=>fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').match(/^\d+/)[0],'puerto Chrome');
 const page=await wait(async()=> (await (await fetch('http://127.0.0.1:'+debug+'/json/list',{signal:AbortSignal.timeout(2500)})).json()).find(p=>p.type==='page'),'Chrome CDP');
 await wait(async()=> (await fetch('http://localhost:'+port+'/status',{signal:AbortSignal.timeout(2500)})).ok,'Metro');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
 let serial=0;
 const pending=new Map();
 const duplicateKeys=[];
 ws.addEventListener('message',event=>{
  const response=JSON.parse(event.data),done=pending.get(response.id);
  if(done){pending.delete(response.id);done(response);}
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
 const click=async label=>{
  await wait(()=>evaluate(`(()=>{
    const dialogs = document.querySelectorAll('[aria-modal="true"]');
    const scope = dialogs[dialogs.length - 1] || document;
    const target = [...scope.querySelectorAll('[role=button],[role=checkbox],[role=tab],[role=menuitem],button')]
      .find(e => e.getClientRects().length && (e.getAttribute('aria-label') || e.textContent.trim()) === ${JSON.stringify(label)});
    if (!target || target.getAttribute('aria-disabled') === 'true') return false;
    target.scrollIntoView({block:'nearest'});
    target.focus();
    target.click();
    return true;
  })()`),label);
 };
 const size=(width,height)=>cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
 const capture=async name=>fs.writeFileSync(path.join(out,name+'.png'),Buffer.from((await cdp('Page.captureScreenshot',{format:'png'})).data,'base64'));
 async function checkTabGeometry(fixture) {
   for (const [width, scale] of [[320,100],[320,200],[390,100],[390,200],[1280,100]]) {
     await size(width, 950);
     await evaluate(`(() => {
       const bar=document.querySelector("[data-testid=detail-section-tabs]");
       bar.scrollIntoView({block:"center"});
       window.tabLabelStyles=[...bar.querySelectorAll("div")].filter(el=>el.childNodes.length===1&&el.firstChild.nodeType===3).map(el=>[el,el.style.fontSize,el.style.lineHeight]);
       if (${scale}===200) for(const [el] of window.tabLabelStyles){
         const {fontSize,lineHeight}=getComputedStyle(el);
         el.style.fontSize=parseFloat(fontSize)*2+"px"; el.style.lineHeight=parseFloat(lineHeight)*2+"px";
       }
     })()`);
     const orientation = await wait(()=>evaluate(`(() => {
       const bar=document.querySelector("[data-testid=detail-section-tabs]"), tabs=[...bar.querySelectorAll("[role=tab]")];
       const orientation=bar.getAttribute("aria-orientation");
       if (${scale}===100 && orientation!=="horizontal" || ${fixture==="local"&&width===320&&scale===200} && orientation!=="vertical") return false;
       const labels=tabs.map(tab=>{const range=document.createRange(); range.selectNodeContents(tab); return range.getBoundingClientRect();});
       if (!labels.every((r,i)=>{const b=tabs[i].getBoundingClientRect(); return r.width>0&&r.left>=b.left-1&&r.right<=b.right+1&&r.top>=b.top-1&&r.bottom<=b.bottom+1;})) return false;
       if (labels.some((r,i)=>labels.slice(i+1).some(b=>r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top))) return false;
       return orientation;
     })()`),fixture+" tabs "+width+" "+scale+" %");
     if (orientation==="vertical") {
       await click("Resumen");
       for (const [key,code,label] of [["ArrowDown",40,fixture==="local"?"Mi registro":"Información"],["ArrowUp",38,"Resumen"]]) {
         await cdp("Input.dispatchKeyEvent",{type:"keyDown",key,code:key,windowsVirtualKeyCode:code});
         await cdp("Input.dispatchKeyEvent",{type:"keyUp",key,code:key,windowsVirtualKeyCode:code});
         await wait(()=>evaluate(`document.activeElement?.getAttribute("aria-label")===${JSON.stringify(label)} && document.activeElement?.getAttribute("aria-selected")==="true"`),label+" por "+key);
       }
     }
     await capture(`pestanas-${fixture}-${width}-${scale}`);
     await evaluate("for(const [el,font,line] of window.tabLabelStyles){el.style.fontSize=font;el.style.lineHeight=line;}");
   }
   await size(390,1050);
 }
 const focus = label => evaluate(`[...document.querySelectorAll('[aria-label]')].find(node => node.getAttribute('aria-label') === ${JSON.stringify(label)})?.scrollIntoView({block:'center'})`);
 const hasText = text => evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`);
 await cdp('Page.enable');
 await size(390,1050);
 const base = 'http://localhost:'+port;
 const fill = async (label,value) => {
   const selector = '[aria-label="'+label+'"]';
   await wait(()=>evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`),label);
   await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);
   await cdp('Input.insertText',{text:value});
 };
 if (routerTest) {
   await cdp('Page.navigate',{url:base+'/biblioteca'});
   await has('Tu Biblioteca está vacía');
   await click('Recomendaciones');
   await wait(()=>evaluate("location.pathname==='/organize/recommendations'"),'ruta de Recomendaciones');
   await has('Recomendaciones');
   await capture('encabezado-recomendaciones-390');
   await click('Volver');
   await wait(()=>evaluate("location.pathname==='/biblioteca'"),'retorno a Biblioteca');
   await click('Ajustes');
   await wait(()=>evaluate("location.pathname==='/ajustes'"),'ruta de Ajustes');
   await capture('encabezado-ajustes-390');
   await click('Volver');
   await click('Agregar manualmente');
   await has('Tipo de contenido');
   await fill('Título obligatorio','TEST Saga de medianoche');
   await click('Película, serie o video');
   await click('Serie');
   await fill('Resumen opcional','Sinopsis local de una serie sintética.');
   await capture('alta-manual-390');
   await click('Guardar');
   await wait(()=>evaluate("location.pathname.startsWith('/title/')"),'ficha persistida');
   await has('Sinopsis local de una serie sintética.');
   await capture('local-resumen-serie-390');
   await checkTabGeometry('local');
   assert.equal(await hasText('Última posición manual'),false);
   await click('Ver episodios');
   await wait(()=>evaluate("location.pathname.endsWith('/units')"),'ruta dedicada de episodios');
   await click('Registrar progreso');
   await click('Episodio continuo');
   await fill('Último episodio','0');
   await capture('editor-episodio-cero-390');
   await click('Guardar progreso');
   const confirmedZero = () => evaluate(`[...document.querySelectorAll('[aria-label]')].some(node=>
     node.getClientRects().length && node.getAttribute('aria-label')==='Sumar un episodio. Registrar Episodio 1')`);
   await wait(confirmedZero,'cero confirmado');
   await capture('progreso-confirmado-cero-390');
   await click('Editar progreso');
   await click('Temporada y episodio');
   assert.equal(await evaluate("document.querySelector('[aria-label=\"Último episodio\"]').value"),'');
   await click('Cancelar');
   assert.equal(await confirmedZero(),true);
   await click('Volver');
   await has('Sinopsis local de una serie sintética.');
   await click('Cambiar estado: Planeado');
   await wait(()=>evaluate("document.activeElement.getAttribute('aria-label')==='Planeado'"),'foco del estado actual');
   await capture('s5-r02-estado-desplegable-390');
   const nextState=await evaluate("[...document.querySelectorAll('[role=menuitem]')].find(e=>e.getAttribute('aria-label')!=='Planeado').getAttribute('aria-label')");
   await click(nextState);
   await wait(()=>evaluate('document.activeElement.getAttribute("aria-label")==='+JSON.stringify('Cambiar estado: '+nextState)),'estado confirmado y foco restaurado');
   assert.equal(await evaluate("document.querySelector('[data-testid=detail-section-tabs] [role=tab][aria-selected=true]').getAttribute('aria-label')"),'Resumen');
   await capture('s5-r03-pestanas-resumen-390');
   const tabSelected = label => evaluate('document.querySelector("[data-testid=detail-section-tabs] [role=tab][aria-selected=true]")?.getAttribute("aria-label")==='+JSON.stringify(label));
   await evaluate("document.querySelector('[data-testid=detail-section-tabs] [aria-label=Resumen]').focus()");
   for(const [key,label,code] of [['ArrowRight','Mi registro',39],['End','Información',35],['Home','Resumen',36]]){
     for(const eventType of ['keyDown','keyUp'])await cdp('Input.dispatchKeyEvent',{type:eventType,key,code:key,windowsVirtualKeyCode:code});
     await wait(()=>tabSelected(label),'pestaña por teclado: '+label);
   }
   await click('Calificar');
   await wait(()=>evaluate("document.activeElement.getAttribute('aria-label')==='Tu puntuación'"),'foco Puntuación');
   if (process.env.REDESIGN_S4_CHECK==='1') {
     const visible = label=>evaluate(`[...document.querySelectorAll('[aria-label]')].some(e=>e.getClientRects().length&&e.getAttribute('aria-label')===${JSON.stringify(label)})`);
     const reopenTitle = async () => {
       await click('Volver');
       await wait(()=>evaluate("location.pathname==='/biblioteca'"),'biblioteca después de editar la puntuación');
       const title = await wait(()=>evaluate("[...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label')).find(s=>s.startsWith('Abrir ')&&s.includes('TEST Saga de medianoche'))"),'título de prueba en Biblioteca');
       await click(title);
       await has('Sinopsis local de una serie sintética.');
     };
     assert.ok(await visible('Guardar puntuación'));
     assert.ok(await visible('Mi puntuación: sin calificar'));
     assert.equal(await visible('Comenzar mi puntuación en 7.0 de 10'),false);
     await capture('s4-editor-calificar-390');
     await click('Aumentar mi puntuación en 0.1');
     await has('Borrador: 7.1');
     assert.ok(await visible('Mi puntuación: sin calificar'));
     await click('Cancelar puntuación');
     await wait(()=>evaluate("document.activeElement.getAttribute('aria-label')==='Calificar'"),'retorno tras cancelar');
     await reopenTitle();
     await click('Calificar');
     assert.ok(await visible('Mi puntuación: sin calificar'));
     await click('Guardar puntuación');
     await wait(()=>evaluate("document.activeElement.getAttribute('aria-label')==='Puntuación personal: 7.0 de 10'"),'retorno de puntuación confirmada');
     await click('Puntuación personal: 7.0 de 10');
     await has('Borrador: 7.0');
     await click('Aumentar mi puntuación en 0.1');
     assert.ok(await visible('Mi puntuación: 7.0 de 10'));
     await capture('s4-r02-editar-puntuacion-390');
     await click('Cancelar puntuación');
     await wait(()=>evaluate("document.activeElement.getAttribute('aria-label')==='Puntuación personal: 7.0 de 10'"),'retorno conservando nota');
     await reopenTitle();
     assert.ok(await visible('Puntuación personal: 7.0 de 10'));
     await click('Información');
     await has('Datos generales');
     await capture('s4-informacion-local-390');
   }
   await click('Mi registro');
   await fill('Notas','Borrador TEST de notas');
   if (process.env.REDESIGN_S5_AX==='1') {
     const hasNotes = async () => (await cdp('Accessibility.getFullAXTree')).nodes
       .some(node=>!node.ignored && node.role?.value==='textbox' && node.name?.value==='Notas');
     assert.equal(await hasNotes(),true,'Notas expuestas en Mi registro');
     await size(390,440);
     await evaluate("document.querySelector('[aria-label=Notas]').scrollIntoView({block:'center'})");
     await capture('s5-notas-foco-390-altura-reducida');
     await click('Resumen');
     assert.equal(await hasNotes(),false,'El borrador oculto sale del árbol accesible');
     await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
     await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
     assert.equal(await evaluate("document.activeElement.closest('[aria-hidden=true]')===null"),true);
     await click('Mi registro');
     assert.equal(await hasNotes(),true,'Notas vuelve al árbol al abrir Mi registro');
   }
   await click('Resumen');
   await click('Mi registro');
   assert.equal(await evaluate("document.querySelector('[aria-label=Notas]').value"),'Borrador TEST de notas');
   await size(1280,900);
   await focus('Notas');
   await capture('local-mi-registro-escritorio');
   await click('Cancelar notas');
   assert.equal(await evaluate("document.querySelector('[aria-label=Notas]').value"),'');
   await fill('Notas','Nota confirmada TEST');
   await click('Guardar notas');
   await has('Sin cambios');
   assert.equal(await evaluate("document.querySelector('[aria-label=Notas]').value"),'Nota confirmada TEST');
   await click('Información');
   await size(320,900);
   await focus('Información');
   await capture('local-informacion-320');
   await evaluate(`(() => {
     document.documentElement.style.fontSize = '200%';
     const text = [...document.querySelectorAll('body *')].filter(node =>
       !node.hasAttribute('aria-hidden') && [...node.childNodes].some(child=>
         child.nodeType===3 && child.textContent.trim() && !/[\uE000-\uF8FF]/.test(child.textContent)));
     const sizes = text.map(node => {
       const style = getComputedStyle(node);
       return [Number.parseFloat(style.fontSize),Number.parseFloat(style.lineHeight)];
     });
     text.forEach((node,index)=>{
       const [font,line] = sizes[index];
       node.style.fontSize = font*2+'px';
       if (Number.isFinite(line)) node.style.lineHeight = line*2+'px';
     });
   })()`);
   assert.ok(await evaluate("(() => { const copy=document.querySelector('[data-testid=detail-header-copy]'); const art=copy.previousElementSibling; return copy.getBoundingClientRect().top>=art.getBoundingClientRect().bottom; })()"));
   await capture('local-informacion-texto-200-320');
   const width = await evaluate("document.documentElement.scrollWidth");
   assert.ok(width<=321,'ancho máximo de ficha al 200 %: '+width+' '+await evaluate(`[...document.querySelectorAll('body *')]
     .filter(e=>e.getBoundingClientRect().right>321 && e.getBoundingClientRect().width).slice(0,12)
     .map(e=>[e.getAttribute('role'),e.innerText?.slice(0,70),e.clientWidth])`));
   await click('Volver');
   await wait(()=>evaluate("location.pathname==='/biblioteca'"),'retorno desde ficha');
   await size(390,1050);
   await click('Agregar manualmente');
   await fill('Título obligatorio','TEST Manga de medianoche');
   await click('Cómic');
   await click('Manga');
   await click('Guardar');
   await wait(()=>evaluate("location.pathname.startsWith('/title/')"),'ficha manga persistida');
   await click('Ver capítulos');
   await wait(()=>evaluate("location.pathname.endsWith('/units')"),'seguimiento de manga');
   await wait(()=>evaluate("!!document.querySelector('[aria-label=\"Habilitar seguimiento granular\"],[aria-label=\"Gestionar inventario\"]')"),'controles granulares');
   if (await evaluate("!!document.querySelector('[aria-label=\"Habilitar seguimiento granular\"]')")) await click('Habilitar seguimiento granular');
   await click('Gestionar inventario');
   await click('Agregar unidad');
   await fill('Número','2');
   await click('Guardar');
   await click('Opciones de Cap. 2');
   await click('Marcar');
   await click('Confirmar lote');
   await has('1 unidad confirmada.');
   await click('Volver');
   await has('1 de 1 leídos');
   await capture('local-manga-solo-marcas-390');
   await click('Ver capítulos');
   await click('Activar seguimiento manual');
   await click('Capítulo decimal');
   await fill('Último capítulo','042,500');
   await capture('editor-manga-decimal-390');
   await click('Guardar progreso');
   await has('42.5');
   await has('1 de 1 leídos');
   await capture('seguimiento-manga-cursor-y-marcas-390');
   await click('Más opciones de progreso');
   await click('Restablecer');
   await click('Confirmar restablecimiento');
   await has('Progreso restablecido');
   await has('1 de 1 leídos');
   await capture('seguimiento-manga-cursor-restablecido-y-marcas-390');
   await click('Activar seguimiento manual');
   await click('Capítulo decimal');
   await fill('Último capítulo','3');
   await click('Guardar progreso');
   await has('Capítulo 3');
   await click('Volver');
   await click('Editar título');
   await click('One-shot');
   await click('Guardar');
   await click('Conservar progreso y guardar');
   await click('Mi registro');
   await has('La clasificación actual no coincide con esta posición.');
   await capture('local-cursor-incompatible-390');
   const formats = [
     ['pelicula','Película, serie o video','Película'],
     ['anime','Película, serie o video','Anime','Serie'],
     ['manhwa','Cómic','Manhwa'],
     ['manhua','Cómic','Manhua'],
     ['comic','Cómic'],
     ['one-shot','Cómic','One-shot'],
     ['literatura','Literatura','Novela'],
   ];
   for(const [name,...choices] of formats){
     await cdp('Page.navigate',{url:base+'/biblioteca'});
     await click('Agregar manualmente');
     await fill('Título obligatorio','TEST '+name);
     for(const choice of choices) await click(choice);
     await click('Guardar');
     await wait(()=>evaluate("location.pathname.startsWith('/title/')"),'ficha '+name);
     if (['pelicula','one-shot'].includes(name)) await has('Todavía no hay información para el resumen.');
     await capture('local-'+name+'-390');
   }
   await cdp('Page.navigate',{url:base+'/mangaupdates/series/42'});
   await has('MangaUpdates no está habilitado en esta plataforma');
   await capture('remota-mangaupdates-restringida-390');
   await cdp('Page.navigate',{url:base+'/tmdb/movie/42'});
   await has('Configurar TMDB');
   await capture('remota-tmdb-sin-credencial-390');
   console.log('PASS S3 Expo Router real: encabezados, alta, secciones, borradores, cero, cancelación y retorno.');
 } else {
   await cdp('Page.navigate',{url:base+'/dev/media-review'});
   await has('DBs aisladas');
   await click('Abrir ficha Kitsu TEST');
   await has('Información');
   await capture('remota-kitsu-resumen-390');
   await checkTabGeometry('remota');
   await click('Información');
   await has('Datos: Kitsu');
   await capture('remota-kitsu-informacion-390');
   await click('Abrir ficha TMDB TEST');
   await has('TEST Película sin arte');
   await has('Todavía no hay información para el resumen.');
   await capture('remota-tmdb-disponible-390');
   await click('Abrir ficha MangaUpdates TEST');
   await has('Abrir en Biblioteca');
   await has('Todavía no hay información para el resumen.');
   await capture('remota-mangaupdates-guardada-390');
   await click('Abrir ficha TMDB TEST');
   await has('TEST Película sin arte');
   await size(320,900);
   await evaluate(`(() => {
     document.documentElement.style.fontSize='200%';
     const copy=document.querySelector('[data-testid=detail-header-copy]');
     for(const node of copy.children){
       const style=getComputedStyle(node);
       const line=parseFloat(style.lineHeight);
       node.style.fontSize=parseFloat(style.fontSize)*2+'px';
       if(Number.isFinite(line))node.style.lineHeight=line*2+'px';
     }
   })()`);
   await wait(()=>evaluate(`(() => {
     const copy=document.querySelector('[data-testid=detail-header-copy]');
     return copy.getBoundingClientRect().top>=copy.previousElementSibling.getBoundingClientRect().bottom
       && copy.innerText.includes('Drama')
       && [...copy.children].every(node=>node.scrollWidth<=node.clientWidth+1)
       && document.documentElement.scrollWidth<=321;
   })()`),'título y géneros apilados al 200 %');
   await capture('remota-tmdb-generos-texto-200-320');
   console.log('PASS fichas remotas Kitsu, TMDB y MangaUpdates con fixtures aislados.');
 }
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{ws?.close();for(const child of children) child.kill();});
