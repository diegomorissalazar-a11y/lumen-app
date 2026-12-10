// LUMEN v234: read-only, opt-in diagnostics. No user content is exported.
(function(){
'use strict';
const D=window.__LUMEN_DIAGNOSTICS__||{version:'234'};
const events=[];const errors=[];const longTasks=[];
window.addEventListener('error',e=>{if(errors.length<30)errors.push({type:'error',message:String(e.message||'unknown').slice(0,180)});});
window.addEventListener('unhandledrejection',e=>{if(errors.length<30)errors.push({type:'promise',message:String(e.reason?.message||e.reason||'unknown').slice(0,180)});});
try{new PerformanceObserver(list=>{for(const e of list.getEntries()){if(longTasks.length<80)longTasks.push(Math.round(e.duration));}}).observe({entryTypes:['longtask']});}catch(_e){}
const round=n=>Math.round(n*10)/10;
const USAGE_KEY='lumen_diagnostics_usage_v231';
const MAX_ACTIONS=40;
const usageAllowed={home:'Inicio',library:'Biblioteca',year:'Mi Año',stats:'Estadísticas',habitos:'Hábitos',mapas:'Mapas',itinerarios:'Itinerarios'};
const eventCategories={
 'Cargar JSON bibliográfico':'json_bibliografico','Revisar JSON':'revisar_json',
 'Aplicar cambios':'aplicar_json','Guardar en biblioteca':'guardar_libro',
 'Copiar':'copiar','Descubrir':'descubrir','Ampliar':'ampliar_mapa',
 'Exportar':'exportar','Inventario':'inventario','Normalizar':'normalizar',
 'Historial':'historial_lectura','Itinerario':'itinerarios','Planificar':'itinerarios','Guardar':'guardar'
};
let usage={version:1,createdAt:new Date().toISOString(),views:{},actions:{},slowInteractions:[],visits:0};
try{
  const saved=JSON.parse(localStorage.getItem(USAGE_KEY)||'null');
  if(saved&&saved.version===1&&saved.views&&saved.actions)usage=saved;
}catch(_e){}
let currentView=null,viewEntered=performance.now(),usageWrites=0;
function saveUsage(force){
  if(!force&&++usageWrites<15)return;
  usageWrites=0;
  try{localStorage.setItem(USAGE_KEY,JSON.stringify(usage));}catch(_e){}
}
function viewKey(){
  const el=document.querySelector('.screen.active');
  const name=el?.id?.replace(/^screen-/,'');
  return Object.hasOwn(usageAllowed,name)?name:null;
}
function touchView(){
  const next=viewKey();if(!next||next===currentView)return;
  const now=performance.now();
  if(currentView&&usage.views[currentView])usage.views[currentView].activeMs=Math.round((usage.views[currentView].activeMs||0)+(now-viewEntered));
  const rec=usage.views[next]||{opens:0,activeMs:0};rec.opens++;usage.views[next]=rec;usage.visits++;
  currentView=next;viewEntered=now;saveUsage(false);
}
function actionCategory(target){
  // Only fixed labels are exported. Never copy free-text node/book titles, fields, or URLs.
  const id=String(target?.id||'');
  if(id==='lumen-diagnostics-refresh'||id==='lumen-diagnostics-export')return null;
  const label=String(target?.textContent||target?.getAttribute('aria-label')||'').replace(/\s+/g,' ').trim();
  for(const [prefix,category] of Object.entries(eventCategories)){
    if(label.toLocaleLowerCase('es').includes(prefix.toLocaleLowerCase('es')))return category;
  }
  return null;
}
function addAction(category,elapsed){
  if(!category)return;
  const rec=usage.actions[category]||{count:0,totalDelayMs:0,maxDelayMs:0};
  rec.count++;rec.totalDelayMs+=Math.round(elapsed);rec.maxDelayMs=Math.max(rec.maxDelayMs,Math.round(elapsed));
  usage.actions[category]=rec;
  if(elapsed>=200){usage.slowInteractions.push({category,delayMs:Math.round(elapsed),view:currentView||'desconocida'});usage.slowInteractions=usage.slowInteractions.slice(-MAX_ACTIONS);}
  saveUsage(false);
}
function usageSnapshot(){
  const now=performance.now();
  const views=JSON.parse(JSON.stringify(usage.views));
  if(currentView&&views[currentView])views[currentView].activeMs=Math.round((views[currentView].activeMs||0)+Math.max(0,now-viewEntered));
  return {startedAt:usage.createdAt,views,actions:usage.actions,slowInteractions:usage.slowInteractions.slice(-MAX_ACTIONS),visits:usage.visits,
    explanation:'No observado no significa innecesario. Solo se instrumentan pantallas principales y acciones clasificadas.'};
}
function resetUsage(){
  usage={version:1,createdAt:new Date().toISOString(),views:{},actions:{},slowInteractions:[],visits:0};
  currentView=null;viewEntered=performance.now();saveUsage(true);touchView();
  try{localStorage.setItem(USAGE_KEY,JSON.stringify(usage));}catch(_e){}
}
// Track only screen activation and sampled active durations; no text, title or contents.
try{
 const root=document.getElementById('app')||document.body;
 const observer=new MutationObserver(records=>{if(records.some(r=>r.attributeName==='class'&&r.target.classList?.contains('screen')))touchView();});
 observer.observe(root,{subtree:true,attributes:true,attributeFilter:['class']});
 touchView();
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){if(currentView&&usage.views[currentView]){usage.views[currentView].activeMs=Math.round((usage.views[currentView].activeMs||0)+Math.max(0,performance.now()-viewEntered));viewEntered=performance.now();}saveUsage(true);}});
 window.addEventListener('pagehide',()=>{if(currentView&&usage.views[currentView]){usage.views[currentView].activeMs=Math.round((usage.views[currentView].activeMs||0)+Math.max(0,performance.now()-viewEntered));viewEntered=performance.now();}saveUsage(true);});
}catch(_e){}

function check(){
 const known=typeof db!=='undefined'&&db&&Array.isArray(db.entries);
 const entries=known?db.entries:[];
 const typeCounts={};for(const e of entries){const k=String(e.type||'sin_tipo');typeCounts[k]=(typeCounts[k]||0)+1;}
 const missing=[];
 for(const [label,method] of [['saveDB','saveDB'],['pullAndMerge','pullAndMerge'],['renderWeeklyMetaHeatmap','renderWeeklyMetaHeatmap']])if(typeof window[method]!=='function')missing.push(label);
 const cacheKeys=['lumen_db','lumenDB','lumen_db_v1'];
 let estimatedLocalChars=0,storageStatus='disponible';
 try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);estimatedLocalChars+=(key?.length||0)+(localStorage.getItem(key)?.length||0);}}catch(_e){storageStatus='no accesible';}
 const resources=performance.getEntriesByType('resource').filter(e=>/\/(js|css|views)\//.test(e.name));
 const resourceTime=resources.map(e=>({kind:e.name.includes('/views/')?'HTML':e.name.includes('/css/')?'CSS':'JS',durationMs:round(e.duration),transferBytes:e.transferSize||0}));
 const byKind={};for(const r of resourceTime){const v=byKind[r.kind]||{count:0,requestDurationSumMs:0,transferBytes:0};v.count++;v.requestDurationSumMs+=r.durationMs;v.transferBytes+=r.transferBytes;byKind[r.kind]=v;}
 return {version:'234',time:new Date().toISOString(),bootDurationMs:D.bootDurationMs??null,bootPhases:D.bootPhases||[],moduleTimings:(D.moduleTimings||[]).slice(),usage:usageSnapshot(),navigationTiming:(()=>{const n=performance.getEntriesByType('navigation')[0];return n?{domContentLoadedMs:round(n.domContentLoadedEventEnd),loadEventMs:round(n.loadEventEnd),responseEndMs:round(n.responseEnd)}:null;})(),bootFailure:D.failures||[],entries:entries.length,entriesByType:typeCounts,missingGlobalFunctions:missing,localStorage:{status:storageStatus,estimatedChars:estimatedLocalChars},resources:byKind,longTasks:{count:longTasks.length,maxMs:Math.max(0,...longTasks)},interactionSamples:events.slice(-30),saveProfiles:(window.__LUMEN_SAVE_PROFILES__||[]).slice(-20),recommendationProfiles:(window.__LUMEN_RECOMMENDATION_PROFILES__||[]).slice(-20),readingExportProfiles:(window.__LUMEN_READING_EXPORT_PROFILES__||[]).slice(-20),errors:errors.slice(-30),screen:{width:screen.width,height:screen.height},browser:{userAgent:navigator.userAgent.slice(0,120)},sync:{firebaseLoaded:!!window.firebase,online:navigator.onLine}};
}
function render(){const el=document.getElementById('lumen-diagnostics-content');if(!el)return;const r=check();const slowModules=(r.moduleTimings||[]).slice().sort((a,b)=>b.loadAndExecuteMs-a.loadAndExecuteMs).slice(0,8);
 const moduleList=slowModules.map(x=>x.module.split('/').pop()+': '+x.loadAndExecuteMs+' ms').join(' · ');
 const viewList=Object.entries(r.usage.views).sort((a,b)=>b[1].opens-a[1].opens).map(([k,v])=>usageAllowed[k]+': '+v.opens+' aperturas').join(' · ');
 const actionList=Object.entries(r.usage.actions).sort((a,b)=>b[1].count-a[1].count).map(([k,v])=>k+': '+v.count).slice(0,10).join(' · ');
 const phaseList=(r.bootPhases||[]).map(x=>x.phase+': '+x.ms+' ms').join(' · ');const list=Object.entries(r.resources).map(([k,v])=>`${k}: ${v.count} recursos · Σ ${round(v.requestDurationSumMs)} ms`).join(' · ');el.innerHTML=`<div><b>Inicio:</b> ${r.bootDurationMs===null?'sin dato':r.bootDurationMs+' ms'} <span style="color:#786f65">(desde arranque de módulos)</span></div><div><b>Etapas de inicio:</b> ${phaseList||'sin dato'}</div><div><b>Módulos más lentos (carga + ejecución, no separables):</b> ${moduleList||'sin dato'}</div><div><b>Vistas utilizadas (registro local):</b> ${viewList||'sin observaciones'}</div><div><b>Operaciones clasificadas:</b> ${actionList||'sin observaciones'}</div><div><b>Registros:</b> ${r.entries} · ${Object.entries(r.entriesByType).map(([k,v])=>k+': '+v).join(', ')}</div><div><b>Recursos:</b> ${list||'sin dato'}</div><div><b>Almacenamiento:</b> ${r.localStorage.status} · ${r.localStorage.estimatedChars} caracteres aprox.</div><div><b>Tareas largas observadas:</b> ${r.longTasks.count} · máxima ${r.longTasks.maxMs} ms</div><div><b>Dependencias esenciales faltantes:</b> ${r.missingGlobalFunctions.join(', ')||'ninguna detectada'}</div><div><b>Errores capturados desde apertura del panel de diagnóstico:</b> ${r.errors.length}</div><div><b>Firebase:</b> ${r.sync.firebaseLoaded?'SDK presente':'SDK no detectado'} · ${r.sync.online?'en línea':'sin conexión'}</div><div><b>Interacciones observadas:</b> ${r.interactionSamples.length}</div><div><b>Exportaciones de historial:</b> ${r.readingExportProfiles.length}${r.readingExportProfiles.length?' · última '+r.readingExportProfiles[r.readingExportProfiles.length-1].totalMs+' ms':''}</div><div><b>Guardados perfilados:</b> ${r.saveProfiles.length}${r.saveProfiles.length?' · última duración '+r.saveProfiles[r.saveProfiles.length-1].totalMs+' ms':''}</div><div><b>Cálculos de Descubrir:</b> ${r.recommendationProfiles.length}${r.recommendationProfiles.length?' · último '+r.recommendationProfiles[r.recommendationProfiles.length-1].durationMs+' ms · índices '+r.recommendationProfiles[r.recommendationProfiles.length-1].indexDurationMs+' ms':''}</div><p style="font-size:11px;color:#786f65">Los registros de uso son aproximados, solo locales y por categorías. Una función no observada nunca equivale a código prescindible. No se realiza cobertura automática de todas las funciones.</p><p style="font-size:11px;color:#786f65">Las cifras son locales y diagnósticas. No prueban integridad remota, sincronización, ni guardado exitoso. La suma de duraciones de recursos no es el tiempo total de carga.</p>`;}
function open(){let wrap=document.getElementById('lumen-diagnostics-panel');if(!wrap){wrap=document.createElement('div');wrap.id='lumen-diagnostics-panel';wrap.style.cssText='position:fixed;inset:0;z-index:999999;background:rgba(25,20,16,.7);overflow:auto;padding:20px 8px';wrap.innerHTML=`<section role="dialog" aria-modal="true" aria-label="Diagnóstico LUMEN" style="max-width:720px;margin:20px auto;padding:20px;border-radius:9px;background:#f6f1e9;color:#211b16;font:14px/1.65 sans-serif"><div style="display:flex;align-items:center;justify-content:space-between"><h2 style="margin:0 0 10px">Diagnóstico · LUMEN v234</h2><button type="button" id="lumen-diagnostics-close">Cerrar</button></div><div id="lumen-diagnostics-content" style="display:grid;gap:8px"></div><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px"><button type="button" id="lumen-diagnostics-refresh">Actualizar métricas</button><button type="button" id="lumen-diagnostics-export">Exportar diagnóstico JSON</button><button type="button" id="lumen-diagnostics-reset">Restablecer estadísticas de uso</button></div></section>`;document.body.appendChild(wrap);wrap.querySelector('#lumen-diagnostics-close').onclick=()=>wrap.remove();wrap.querySelector('#lumen-diagnostics-refresh').onclick=render;wrap.querySelector('#lumen-diagnostics-reset').onclick=()=>{if(window.confirm('¿Restablecer solo las estadísticas de navegación y uso? No se alterará tu biblioteca.')){resetUsage();render();}};wrap.querySelector('#lumen-diagnostics-export').onclick=()=>{const blob=new Blob([JSON.stringify(check(),null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='LUMEN_v234_diagnostico_'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};wrap.addEventListener('click',e=>{if(e.target===wrap)wrap.remove();});}render();}
window.openLumenDiagnostics=open;
// Observe UI reaction only; do not monkey-patch application data functions.
document.addEventListener('click',e=>{const target=e.target.closest('button,a,[role="button"]');if(!target||target.closest('#lumen-diagnostics-panel'))return;const start=performance.now();requestAnimationFrame(()=>requestAnimationFrame(()=>{if(events.length>100)events.shift();const category=actionCategory(target);const elapsed=round(performance.now()-start);if(category)addAction(category,elapsed);events.push({control:category||'otra_interaccion',twoFrameDelayMs:elapsed});}));},true);
})();
