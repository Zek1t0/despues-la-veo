const assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {spawn}=require('node:child_process');
const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out=path.resolve('.expo/redesign-s2-evidence');
const port=Number(process.env.S2_METRO_PORT||8212);
const routerTest=process.env.S2_ROUTER_TEST==='1';
const children=[], logs=[];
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
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'TEST-S2-chrome-'));
 start(chrome,['--headless=new','--no-first-run','--disable-gpu','--disable-background-networking','--disable-breakpad','--disable-crash-reporter',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
  '--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'about:blank'],process.env);
 const debug=await wait(()=>fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').match(/^\d+/)[0],'puerto Chrome');
 const page=await wait(async()=> (await (await fetch('http://127.0.0.1:'+debug+'/json/list',{signal:AbortSignal.timeout(2500)})).json()).find(p=>p.type==='page'),'Chrome CDP');
 await wait(async()=> (await fetch('http://localhost:'+port+'/status',{signal:AbortSignal.timeout(2500)})).ok,'Metro');
 const ws=new WebSocket(page.webSocketDebuggerUrl);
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
    const target = [...scope.querySelectorAll('[role=button],[role=checkbox],button')]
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
 const focus = label => evaluate(`[...document.querySelectorAll('[aria-label]')].find(node => node.getAttribute('aria-label') === ${JSON.stringify(label)})?.scrollIntoView({block:'center'})`);
 const hasText = text => evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`);
 await cdp('Page.enable');
 await size(390,1050);
 if (routerTest) {
   const pathname = value => wait(()=>evaluate(`location.pathname === ${JSON.stringify(value)}`),value);
   const back = () => evaluate('history.back()');
   await cdp('Page.navigate',{url:'http://localhost:'+port+'/libreria?origen=alias'});
   await pathname('/biblioteca');
   assert.equal(await evaluate("new URLSearchParams(location.search).get('origen')"),'alias');
   await has('Tu Biblioteca está vacía');
   assert.equal(await evaluate("!!document.querySelector('[data-testid=library-resume-carousel]')"),false);
   for (let i=1;i<=5;i++) {
     await click('Agregar manualmente');
     await pathname('/manual-entry');
     await wait(()=>evaluate(`!!document.querySelector('input[aria-label="Título obligatorio"]')`),'campo título');
     await evaluate(`document.querySelector('input[aria-label="Título obligatorio"]').focus()`);
     await cdp('Input.insertText',{text:'TEST ruta S2 '+i});
     await click('Película, serie o video');
     await click('Guardar');
     await wait(()=>evaluate("location.pathname.startsWith('/title/')"),'ficha persistida');
     await click('Mi registro');
     await click('Viendo');
     await wait(()=>evaluate("[...document.querySelectorAll('[role=button]')].some(node=>node.textContent.trim()==='Viendo' && getComputedStyle(node).backgroundColor==='rgb(64, 52, 91)')"),'estado confirmado en ficha');
     await back();
     await pathname('/biblioteca');
     await wait(()=>evaluate(`[...document.querySelectorAll('[data-testid="library-resume-carousel"] [aria-label]')]
       .some(node=>node.getAttribute('aria-label').startsWith('Abrir TEST ruta S2 ${i}.'))`),'estado persistido en Retomar');
     assert.equal(await evaluate("document.querySelectorAll('[data-testid=library-resume-carousel] [role=button]').length"),Math.min(i,4));
     assert.equal(await evaluate("!!document.querySelector('[aria-label=\"Ver todos\"]')"),i>4);
   }
   const input='input[aria-label="Buscar en Biblioteca"]';
   await click('Recientes');
   await click('Título A–Z');
   await click('Filtros');
   await click('En curso');
   await click('Cerrar Filtros de Biblioteca');
   await click('Mostrar Biblioteca en mosaico');
   await evaluate(`document.querySelector('${input}').focus()`);
   await cdp('Input.insertText',{text:'TEST ruta S2 2'});
   await click('Ver todos');
   await pathname('/retomar');
   await has('TEST ruta S2 5');
   await capture('expo-router-retomar-390');
   await evaluate("[...document.querySelectorAll('[aria-label]')].find(node=>node.getClientRects().length && node.getAttribute('aria-label').startsWith('Abrir TEST ruta S2 5')).click()");
   await wait(()=>evaluate("location.pathname.startsWith('/title/') && new URLSearchParams(location.search).get('pinContext')==='library'"),'ficha con pin de Biblioteca');
   await back();
   await pathname('/retomar');
   await wait(()=>evaluate("!!document.querySelector('a[href=\"/buscar\"]')"),'pestaña Buscar');
   await evaluate("document.querySelector('a[href=\"/buscar\"]').click()");
   await pathname('/buscar');
   await back();
   await pathname('/retomar');
   await click('Volver a Biblioteca');
   await pathname('/biblioteca');
   await wait(()=>evaluate(`document.querySelector('${input}')?.value==='TEST ruta S2 2'`),'consulta preservada');
   assert.ok(await evaluate("!!document.querySelector('[aria-label=\"Título A–Z\"]') && !!document.querySelector('[data-testid=library-inventory-grid]')"));
   assert.equal(await evaluate("document.querySelector('[aria-label=Filtros]').getAttribute('aria-pressed')"),'true');
   await click('Agregar manualmente');
   await pathname('/manual-entry');
   await click('Volver');
   await pathname('/biblioteca');
   assert.equal(await evaluate(`document.querySelector('${input}').value`),'TEST ruta S2 2');
   for (const [label, path] of [['Colecciones','/organize/collections'], ['Etiquetas','/etiquetas'], ['Recomendaciones','/organize/recommendations'], ['¿Qué veo hoy?','/library-picker']]) {
     await click(label);
     await pathname(path);
     await back();
     await pathname('/biblioteca');
   }
   await size(1280,900);
   await wait(()=>evaluate(`(() => {
     const search=document.querySelector('${input}').getBoundingClientRect();
     const settings=document.querySelector('[aria-label=Ajustes]').getBoundingClientRect();
     return Math.abs(search.right-settings.right)<=2;
   })()`),'margen de Ajustes alineado con el inventario');
   await capture('biblioteca-expo-router-escritorio');
   await cdp('Page.navigate',{url:'http://localhost:'+port+'/actualizaciones?origen=alias'});
   await pathname('/actividad');
   assert.equal(await evaluate("new URLSearchParams(location.search).get('origen')"),'alias');
   const history = await cdp('Page.getNavigationHistory');
   assert.ok(!history.entries.some(entry => ['/libreria','/actualizaciones'].includes(new URL(entry.url).pathname)));
   console.log('PASS Expo Router real: alta TEST, Retomar, ficha, pinContext, pestaña, historial y consulta preservada.');
   ws.close();
   return;
 }
 await cdp('Page.navigate',{url:'http://localhost:'+port+'/dev/media-review?library=s2'});
 await wait(async()=>/6 resultados|Falló el corpus S2 TEST/.test(await body()),'corpus aislado');
 assert.match(await body(), /6 resultados/);
 const carousel = '[data-testid="library-resume-carousel"]';
 const hasImage = () => evaluate(`!!document.querySelector('${carousel} img')`);
 const hasProgress = phrase => evaluate(`[...document.querySelectorAll('${carousel} [role=button]')]
   .some(node => node.getAttribute('aria-label')?.includes(${JSON.stringify(phrase)}))`);
 await wait(hasImage, 'portadas empaquetadas');
 assert.equal(await evaluate(`document.querySelector('${carousel}').querySelectorAll('[role=button]').length`),4);
 assert.equal(await evaluate(`getComputedStyle(document.querySelector('${carousel}')).scrollbarWidth`),'none');
 assert.ok(await evaluate(`(() => {const el=document.querySelector('${carousel}');el.scrollLeft=150;return el.scrollLeft>0;})()`));
 await evaluate(`document.querySelector('${carousel}').scrollLeft=0`);
 await capture('original-oscuro-390-retomar');
 await click('Ocultar arte TEST');
 await wait(async()=>!await hasImage(),'fallback sin solicitudes');
 await capture('retomar-sin-arte-390');
 await click('Mostrar arte TEST');
 await wait(hasImage,'arte recuperado');
 await click('Fallar cursor TEST');
 await has('Parte del progreso no está disponible.');
 await wait(async()=>!await hasProgress('Última posición manual'),'cursor fallido oculto');
 assert.ok(await hasProgress('unidades marcadas'));
 await click('Fallar marcas TEST');
 await wait(()=>hasProgress('Última posición manual'),'cursor válido conservado');
 assert.equal(await hasProgress('unidades marcadas'),false);
 await click('Fallar ambas TEST');
 await wait(async()=>!await hasProgress('Última posición manual'),'ambas lecturas fallidas');
 assert.equal(await hasProgress('unidades marcadas'),false);
 await capture('progreso-no-disponible-390');
 await click('Reintentar progreso');
 await has('Parte del progreso no está disponible.');
 await click('Recuperar progreso TEST');
 await wait(()=>hasProgress('Última posición manual'),'progreso recuperado');
 await wait(async()=>!await hasText('Parte del progreso no está disponible.'),'aviso retirado');
 await click('Fallar snapshot TEST');
 await has('No se pudo cargar la Biblioteca');
 assert.equal(await hasImage(), false);
 assert.equal(await evaluate(`!!document.querySelector('${carousel}')`), false);
 assert.equal(await evaluate("document.querySelector('[data-testid=library-result-tools]').innerText.includes('resultado')"),false);
 await capture('snapshot-fallido-390');
 await click('Reintentar cargar la Biblioteca');
 await wait(hasImage, 'recuperación completa');
 const field = 'input[aria-label="Buscar en Biblioteca"]';
 await evaluate(`document.querySelector('${field}').focus()`);
 await cdp('Input.insertText',{text:'Horizonte'});
 await has('1 resultado');
 await click('Ver todos');
 await has('Retomar · Todos');
 await has('La estación lunar');
 assert.equal(await hasText('Órbita final'),false);
 await capture('retomar-todos-390');
 await evaluate("[...document.querySelectorAll('[aria-label]')].find(node=>node.getClientRects().length && node.getAttribute('aria-label').startsWith('Abrir Horizonte de papel')).click()");
 await has('Destino TEST · Horizonte de papel');
 await click('Volver de destino TEST');
 await has('Retomar · Todos');
 await click('Volver a Biblioteca');
 await has('Todos mis títulos');
 assert.equal(await evaluate(`document.querySelector('${field}').value`),'Horizonte');
 await click('Limpiar filtros');
 await evaluate(`document.querySelector('${carousel} [role=button]').click()`);
 await has('Destino TEST · Horizonte de papel');
 await click('Volver de destino TEST');
 await click('Colecciones');
 await has('/organize/collections');
 await click('Volver de destino TEST');
 await click('Etiquetas');
 await has('/(tabs)/etiquetas');
 await click('Volver de destino TEST');
 await click('Recomendaciones');
 await has('/organize/recommendations');
 await click('Volver de destino TEST');
 for (const [label, route] of [['Ajustes', '/(tabs)/ajustes'], ['¿Qué veo hoy?', '/library-picker'], ['Agregar manualmente', '/manual-entry']]) {
   await click(label);
   await has(route);
   await click('Volver de destino TEST');
 }
 await click('Tema claro TEST');
 await wait(()=>evaluate("document.documentElement.dataset.appScheme==='light'"),'tema claro');
 await size(320,1050);
 await focus('Colecciones');
 await capture('original-claro-320-organizacion');
 await click('Recientes');
 await has('Ordenar Biblioteca');
 await capture('orden-320');
 await click('Título A–Z');
 const toolsGeometry = () => evaluate(`(() => {
   const r=document.querySelector('[data-testid=library-result-tools]');
   return [r.offsetTop,r.offsetHeight,r.offsetWidth];
 })()`);
 const beforeFilter = await toolsGeometry();
 const centered = () => evaluate(`(() => {
   const area=document.querySelector('[data-testid=centered-panel-safe-area]')?.getBoundingClientRect();
   const dialog=document.querySelector('[role=dialog][aria-label="Filtros de Biblioteca"]')?.getBoundingClientRect();
   return !!area && !!dialog && Math.abs((area.top+area.bottom)-(dialog.top+dialog.bottom))<=4
     && Math.abs((area.left+area.right)-(dialog.left+dialog.right))<=4 && dialog.bottom<=area.bottom;
 })()`);
 await click('Filtros');
 await has('Filtros de Biblioteca');
 assert.equal(await evaluate("document.querySelector('[aria-modal=true]').innerText.includes('Título A–Z')"),false);
 assert.equal(await evaluate("document.querySelector('[aria-modal=true]').innerText.includes('Clasificación')"),false);
 await wait(centered,'modal centrado');
 await capture('filtros-320');
 await click('Planeados');
 await click('Cerrar Filtros de Biblioteca');
 await has('1 resultado');
 assert.deepEqual(await toolsGeometry(),beforeFilter);
 assert.equal(await evaluate("document.querySelector('[aria-label=Filtros]').getAttribute('aria-pressed')"),'true');
 await click('Anime');
 await has('No hay coincidencias');
 assert.deepEqual(await toolsGeometry(),beforeFilter);
 assert.equal(await evaluate("document.querySelector('[aria-label=Anime]').getAttribute('aria-pressed')"),'true');
 await click('Series');
 await has('1 resultado');
 await click('Mostrar Biblioteca en mosaico');
 await capture('mosaico-filtrado-320');
 await evaluate(`document.querySelector('${field}').focus()`);
 await cdp('Input.insertText',{text:'Sin coincidencias TEST'});
 await has('No hay coincidencias');
 await capture('sin-coincidencias-320');
 await click('Limpiar filtros');
 await has('6 resultados');
 assert.deepEqual(await toolsGeometry(),beforeFilter);
 assert.ok(await evaluate("!!document.querySelector('[aria-label=\"Título A–Z\"]')"));
 assert.ok(await evaluate("!!document.querySelector('[aria-label=\"Mostrar Biblioteca en detalle\"]')"));
 await focus('Mostrar Biblioteca en detalle');
 await capture('mosaico-320');
 await click('Mostrar Biblioteca en detalle');
 await focus('Mostrar Biblioteca en mosaico');
 await capture('detalle-320');
 await click('Vacía TEST');
 await has('Tu Biblioteca está vacía');
 await focus('Agregar manualmente');
 await capture('vacia-320');
 await click('Sin curso TEST');
 await has('1 resultado');
 assert.equal(await evaluate(`!!document.querySelector('${carousel}')`),false);
 await capture('sin-retomar-320');
 await click('Corpus TEST');
 await has('6 resultados');
 await click('Ver todos');
 await has('Retomar · Todos');
 await click('Sin curso TEST');
 await has('No hay títulos en curso.');
 await click('Volver a Biblioteca');
 await has('Todos mis títulos');
 await click('Corpus TEST');
 await has('6 resultados');
 assert.equal(await hasText('Retomar · Todos'),false);
 await click('Paleta TEST');
 await click('Lavanda');
 await wait(()=>evaluate("getComputedStyle(document.documentElement).getPropertyValue('--app-background').trim()!=='#f4f3f8'"),'Lavanda TEST');
 await capture('lavanda-claro-320');
 const assertLayout = size => evaluate(`(() => {
   const valid = (a,b) => a.left >= b.left-1 && a.right <= b.right+1 && a.top >= b.top-1 && a.bottom <= b.bottom+1;
   const destinations = ['Colecciones','Etiquetas','Recomendaciones'].every(label => {
     const button = document.querySelector('[aria-label="'+label+'"]');
     const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
     let node;
     while ((node=walker.nextNode())) {
       if (node.textContent.trim() !== label) continue;
       const range = document.createRange();
       range.selectNodeContents(node);
       const rects = [...range.getClientRects()];
       return rects.length > 0 && rects.every(r => valid(r, button.getBoundingClientRect()) && r.left >= -1 && r.right <= ${size}+1);
     }
     return false;
   });
   const grid = document.querySelector('[data-testid="library-inventory-grid"]');
   const cards = grid ? [...grid.querySelectorAll('[role="button"][aria-label^="Abrir"]')]
     .filter(node => !node.closest('[data-testid="library-resume-carousel"]')) : [];
   const bounds = grid?.getBoundingClientRect();
   return { destinations, grid: !!grid && cards.length > 0 && cards.every(card => {
     const r = card.getBoundingClientRect();
     return r.width > 0 && r.left >= bounds.left-1 && r.right <= bounds.left+grid.clientWidth+1 && r.right <= ${size}+1;
   }) };
 })()`);
 if (await evaluate("!!document.querySelector('[aria-label=\"Mostrar Biblioteca en mosaico\"]')"))
   await click('Mostrar Biblioteca en mosaico');
 for (const width of [320, 390]) {
   await size(width,1050);
   assert.deepEqual(await assertLayout(width), {destinations:true,grid:true});
   await capture('accesos-normal-'+width);
 }
 const enlargeText = (scope='[data-testid="library-inventory-grid"]') => evaluate(`(() => {
   const entries = [...document.querySelectorAll(${JSON.stringify(scope+' *')})]
     .filter(node => node.matches('input') || [...node.childNodes].some(child => child.nodeType === 3 && child.textContent.trim()))
     .filter(node => !node.dataset.s2Enlarged)
     .map(node => [node, parseFloat(getComputedStyle(node).fontSize), parseFloat(getComputedStyle(node).lineHeight)]);
   entries.forEach(([node, size, line]) => {
     node.style.fontSize = size * 2 + 'px';
     if (Number.isFinite(line)) node.style.lineHeight = line * 2 + 'px';
     node.dataset.s2Enlarged = '1';
   });
 })()`);
 for (const width of [320,390]) {
   await size(width,1050);
   await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
   await wait(async()=>{
     await enlargeText();
     return evaluate(`['Colecciones','Etiquetas'].every(label => [...document.querySelector('[aria-label="'+label+'"]').querySelectorAll('[data-s2-enlarged]')]
       .some(node => node.textContent.trim()===label && parseFloat(getComputedStyle(node).fontSize)>=28))`);
   },'fuente efectiva al 200 %');
   assert.deepEqual(await assertLayout(width), {destinations:true,grid:true});
   await focus('Colecciones');
   await capture('lavanda-texto-web-200-'+width);
   await click('Filtros');
   await wait(centered,'modal centrado con fuente ampliada');
   await enlargeText('[role=dialog][aria-label="Filtros de Biblioteca"]');
   await wait(centered,'modal centrado al 200 %');
   assert.ok(await evaluate("parseFloat(getComputedStyle(document.querySelector('[aria-label=Planeados] [data-s2-enlarged]')).fontSize)>=28"));
   await capture('filtros-texto-web-200-'+width);
   await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
   await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
   await wait(async()=>!await evaluate("!!document.querySelector('[role=dialog][aria-label=\"Filtros de Biblioteca\"]')"),'Escape cierra el modal');
 }
 await size(1280,900);
 await focus('Ajustes');
 await capture('biblioteca-escritorio-1280');
 await size(1280,450);
 assert.ok(await evaluate(`(() => {
   const list=document.getElementById('library-inventory-scroll');
   const previous=list.scrollTop;
   list.scrollTop=previous+90;
   return getComputedStyle(list).scrollbarWidth==='none' && list.scrollWidth<=list.clientWidth+1 && list.scrollTop>previous;
 })()`));
 await size(1280,900);
 await click('Filtros');
 await wait(centered,'modal centrado escritorio');
 await capture('filtros-escritorio-1280');
 await click('Cerrar Filtros de Biblioteca');
 console.log('PASS Biblioteca S2 Chrome TEST: Retomar, scroll oculto, accesos, estados, filtros, orden, vistas y temas.');
 ws.close();
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{for(const child of children) child.kill();});
