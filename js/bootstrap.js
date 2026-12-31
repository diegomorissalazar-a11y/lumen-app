// LUMEN v241 — bootstrap modular
'use strict';

const LUMEN_ASSET_VERSION = '241';
const lumenVersionedPath = path => path + (path.includes('?') ? '&' : '?') + 'v=' + LUMEN_ASSET_VERSION;


// v240 — Almacenamiento principal de la biblioteca en IndexedDB.
// localStorage queda reservado para preferencias y módulos pequeños.
const LUMEN_PRIMARY_DB_NAME = 'lumen_primary_storage_v1';
const LUMEN_PRIMARY_STORE = 'snapshots';
let _lumenPrimaryOpenPromise = null;
function openLumenPrimaryStorageDB(){
  if(_lumenPrimaryOpenPromise)return _lumenPrimaryOpenPromise;
  _lumenPrimaryOpenPromise=new Promise((resolve,reject)=>{
    if(!window.indexedDB){reject(new Error('IndexedDB no está disponible en este navegador.'));return;}
    const req=indexedDB.open(LUMEN_PRIMARY_DB_NAME,1);
    req.onupgradeneeded=()=>{const idb=req.result;if(!idb.objectStoreNames.contains(LUMEN_PRIMARY_STORE))idb.createObjectStore(LUMEN_PRIMARY_STORE);};
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error||new Error('No se pudo abrir el almacenamiento principal.'));
    req.onblocked=()=>reject(new Error('La apertura del almacenamiento principal está bloqueada por otra pestaña.'));
  });
  return _lumenPrimaryOpenPromise;
}
function readLumenPrimarySnapshot(){
  return openLumenPrimaryStorageDB().then(idb=>new Promise((resolve,reject)=>{
    const tx=idb.transaction(LUMEN_PRIMARY_STORE,'readonly'),req=tx.objectStore(LUMEN_PRIMARY_STORE).get('main');
    req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error||new Error('No se pudo leer la biblioteca local.'));
    tx.onabort=()=>reject(tx.error||new Error('Lectura de biblioteca abortada.'));
  }));
}
function writeLumenPrimarySnapshot(raw){
  return openLumenPrimaryStorageDB().then(idb=>new Promise((resolve,reject)=>{
    const tx=idb.transaction(LUMEN_PRIMARY_STORE,'readwrite');
    tx.objectStore(LUMEN_PRIMARY_STORE).put({raw:String(raw),updatedAt:Date.now(),schema:1},'main');
    tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error||new Error('No se pudo guardar la biblioteca en IndexedDB.'));
    tx.onabort=()=>reject(tx.error||new Error('El guardado de la biblioteca fue abortado.'));
  }));
}
// v241 — barrera persistente para normalizaciones pendientes de sincronizar.
// Usa la misma base IndexedDB principal; nunca se considera una confirmación de Firebase.
async function readLumenNormalizationSyncFlag(){
  const idb=await openLumenPrimaryStorageDB();
  return new Promise((resolve,reject)=>{
    const tx=idb.transaction(LUMEN_PRIMARY_STORE,'readonly');
    const req=tx.objectStore(LUMEN_PRIMARY_STORE).get('normalizationSync');
    req.onsuccess=()=>resolve(!!req.result?.pending);
    req.onerror=()=>reject(req.error||new Error('No se pudo leer la barrera de sincronización.'));
  });
}
async function writeLumenNormalizationSyncFlag(pending){
  const idb=await openLumenPrimaryStorageDB();
  return new Promise((resolve,reject)=>{
    const tx=idb.transaction(LUMEN_PRIMARY_STORE,'readwrite');
    tx.objectStore(LUMEN_PRIMARY_STORE).put({pending:!!pending,updatedAt:Date.now()},'normalizationSync');
    tx.oncomplete=()=>{window.__LUMEN_NORM_SYNC_PENDING__=!!pending;resolve(true);};
    tx.onerror=()=>reject(tx.error||new Error('No se pudo guardar la barrera de sincronización.'));
    tx.onabort=()=>reject(tx.error||new Error('Guardado de barrera abortado.'));
  });
}
async function prepareLumenPrimaryStorage(){
  const legacyKey='lumen_db_v1';
  let existing=await readLumenPrimarySnapshot();
  if(existing&&typeof existing.raw==='string'&&existing.raw){
    let parsed=JSON.parse(existing.raw);
    if(!parsed||!Array.isArray(parsed.entries))throw new Error('El snapshot principal de IndexedDB no tiene un formato válido.');
    // Si una pestaña antigua dejó una copia local más reciente, reconciliar por ID y _updatedAt antes de retirarla.
    const legacyRaw=localStorage.getItem(legacyKey);
    if(legacyRaw){
      const legacy=JSON.parse(legacyRaw);
      if(!legacy||!Array.isArray(legacy.entries))throw new Error('La copia heredada no es válida; se conserva intacta.');
      const byId=new Map((parsed.entries||[]).filter(e=>e&&e.id).map(e=>[e.id,e]));
      const legacyUnkeyed=(legacy.entries||[]).filter(e=>e&&!e.id);
      (legacy.entries||[]).forEach(e=>{
        if(!e||!e.id){return;}
        const current=byId.get(e.id);
        const oldTs=Number(e._updatedAt)||0,currentTs=Number(current?._updatedAt)||0;
        if(!current||oldTs>currentTs)byId.set(e.id,e);
      });
      parsed={...parsed,...legacy,entries:[...byId.values(),...legacyUnkeyed]};
      const mergedRaw=JSON.stringify(parsed);
      await writeLumenPrimarySnapshot(mergedRaw);
      const mergedCheck=await readLumenPrimarySnapshot();
      if(!mergedCheck||mergedCheck.raw!==mergedRaw)throw new Error('No se pudo verificar la reconciliación con la copia heredada; se conserva la copia local.');
      existing={...existing,raw:mergedRaw};
    }
    window.__LUMEN_PRIMARY_DB_RAW__=existing.raw;
    window.__LUMEN_PRIMARY_STORAGE_MODE__='indexeddb';
    // Eliminar la copia heredada solo después de confirmar que IndexedDB contiene una copia válida y reconciliada.
    try{if(legacyRaw!==null)localStorage.removeItem(legacyKey);}catch(err){console.warn('[LUMEN v240] No se pudo retirar la copia local heredada:',err);}
    window.__LUMEN_NORM_SYNC_PENDING__=await readLumenNormalizationSyncFlag();
    return {mode:'indexeddb',migrated:false,entries:parsed.entries.length};
  }
  const legacyRaw=localStorage.getItem(legacyKey);
  const initialRaw=legacyRaw||JSON.stringify({entries:[]});
  const parsed=JSON.parse(initialRaw);
  if(!parsed||!Array.isArray(parsed.entries))throw new Error('La biblioteca local heredada no tiene un formato válido; se conserva sin modificar.');
  await writeLumenPrimarySnapshot(initialRaw);
  const verified=await readLumenPrimarySnapshot();
  if(!verified||verified.raw!==initialRaw)throw new Error('No se pudo verificar la migración de la biblioteca a IndexedDB.');
  window.__LUMEN_PRIMARY_DB_RAW__=initialRaw;
  window.__LUMEN_PRIMARY_STORAGE_MODE__='indexeddb';
  if(legacyRaw){
    try{localStorage.removeItem(legacyKey);}catch(err){console.warn('[LUMEN v240] Biblioteca migrada; no se pudo liberar la copia local:',err);}
  }
  console.info('[LUMEN v240] Biblioteca principal migrada y verificada en IndexedDB.',parsed.entries.length,'registros');
  window.__LUMEN_NORM_SYNC_PENDING__=await readLumenNormalizationSyncFlag();
  return {mode:'indexeddb',migrated:!!legacyRaw,entries:parsed.entries.length};
}
async function getLumenPrimaryStorageInfo(){
  try{const rec=await readLumenPrimarySnapshot();return {mode:'indexeddb',bytes:rec?.raw?.length||0,updatedAt:rec?.updatedAt||null};}
  catch(err){return {mode:window.__LUMEN_PRIMARY_STORAGE_MODE__||'legacy',error:err.message};}
}

const LUMEN_HTML_MANIFEST = {
  "auth": [
    "views/shell/auth.html"
  ],
  "app": [
    "views/screens/home.html",
    "views/screens/library.html",
    "views/screens/year.html",
    "views/screens/itineraries.html",
    "views/screens/stats.html",
    "views/screens/habits.html",
    "views/screens/maps.html",
    "views/modals/wiki-export.html",
    "views/modals/bibliography.html",
    "views/modals/influences.html",
    "views/modals/routes.html",
    "views/shell/user-menu.html",
    "views/shell/bottom-nav.html"
  ],
  "modal": [
    "views/modals/add-entry.html",
    "views/modals/manga-detail-history.html",
    "views/modals/import-restore-inventory.html",
    "views/modals/reading-current.html",
    "views/modals/series-current.html",
    "views/modals/progress.html",
    "views/modals/notes.html",
    "views/modals/challenge.html",
    "views/modals/genres.html",
    "views/modals/auth-sync.html",
    "views/modals/discover.html",
    "views/modals/library-filter.html",
    "views/modals/json-book-defaults.html"
  ]
};
const LUMEN_JS_MANIFEST = [
  "js/core/01-firebase-data.js",
  "js/core/02-canonical-history-sync.js",
  "js/core/17-sync-v2.js",
  "js/core/18-local-persistence-actions.js",
  "js/taxonomy-registry.js",
  "js/literary-metadata.js",
  "js/metadata-inference.js",
  "js/core/03-navigation-entry-search.js",
  "js/features/04-home-plan.js",
  "js/features/05-library-notes.js",
  "js/features/06-year-stats.js",
  "js/features/07-import-recovery.js",
  "js/features/08-reading-progress.js",
  "js/core/09-auth-runtime.js",
  "js/features/10-habits.js",
  "js/features/11-maps-influences.js",
  "js/maps/graph-metrics.js",
  "js/features/12-routes-graphs.js",
  "js/features/13-movies-normalization.js",
  "js/author-split-review.js",
  "js/bibliography-completeness.js",
  "js/maps/map-viewport.js",
  "js/features/14-reading-export.js",
  "js/features/15-manga.js",
  "js/features/16-inventory.js",
  "js/inventory-json-import.js",
  "js/recommendations.js",
  "js/data/assets.js",
  "js/features/17-itineraries.js",
];

async function loadFragment(path, targetId) {
  const res = await fetch(lumenVersionedPath(path), {cache:'no-store'});
  if (!res.ok) throw new Error(`No se pudo cargar ${path} (${res.status})`);
  const html = await res.text();
  document.getElementById(targetId).insertAdjacentHTML('beforeend', html);
}

function loadScript(path) {
  return new Promise((resolve, reject) => {
    const startedAt = performance.now();
    const s = document.createElement('script');
    s.src = lumenVersionedPath(path);
    s.async = false;
    s.onload = () => {
      const data = window.__LUMEN_DIAGNOSTICS__;
      if (data) {
        if (!Array.isArray(data.moduleTimings)) data.moduleTimings = [];
        data.moduleTimings.push({module:path,loadAndExecuteMs:Math.round((performance.now()-startedAt)*10)/10});
      }
      resolve();
    };
    s.onerror = () => reject(new Error(`No se pudo cargar ${path}`));
    document.body.appendChild(s);
  });
}

async function bootLumen() {
  const bootStarted = performance.now();
  const phase = (name, ms, count) => window.__LUMEN_DIAGNOSTICS__.bootPhases.push({phase:name,ms:Math.round(ms),count});
  window.__LUMEN_DIAGNOSTICS__ = {version:'241',bootStarted,resources:[],failures:[],bootPhases:[],moduleTimings:[],bootDurationMs:null};
  const status = document.getElementById('boot-status');
  try {
    const htmlStarted = performance.now();
    const groups = [['auth','lumen-auth-root'],['app','app'],['modal','lumen-modal-root']];
    const ordered = groups.flatMap(([group,id]) => LUMEN_HTML_MANIFEST[group].map(path=>({path,id})));
    // Descargar vistas en paralelo; insertarlas estrictamente en el orden del manifiesto.
    const html = await Promise.all(ordered.map(async item => {
      const res = await fetch(lumenVersionedPath(item.path), {cache:'default'});
      if (!res.ok) throw new Error(`No se pudo cargar ${item.path} (${res.status})`);
      return res.text();
    }));
    phase('descarga_html',performance.now()-htmlStarted,ordered.length);
    const insertStarted=performance.now();
    ordered.forEach((item,i)=>document.getElementById(item.id).insertAdjacentHTML('beforeend',html[i]));
    phase('montaje_html',performance.now()-insertStarted,ordered.length);
    const storageStarted=performance.now();
    try{const storageInfo=await prepareLumenPrimaryStorage();phase('almacenamiento_principal',performance.now()-storageStarted,storageInfo.entries);}
    catch(storageErr){
      console.error('[LUMEN v240] No se pudo inicializar IndexedDB principal:',storageErr);
      window.__LUMEN_PRIMARY_STORAGE_MODE__='legacy-fallback';
      window.__LUMEN_PRIMARY_STORAGE_ERROR__=String(storageErr.message||storageErr);
      window.__LUMEN_PRIMARY_DB_RAW__=localStorage.getItem('lumen_db_v1')||JSON.stringify({entries:[]});
      phase('almacenamiento_principal_fallback',performance.now()-storageStarted,0);
    }
    const jsStarted=performance.now();
    for (const path of LUMEN_JS_MANIFEST) await loadScript(path);
    phase('modulos_js',performance.now()-jsStarted,LUMEN_JS_MANIFEST.length);
    const diagnosticsStarted=performance.now();
    await loadScript('js/diagnostics.js');
    phase('diagnostico',performance.now()-diagnosticsStarted,1);
    const finishStarted=performance.now();
    document.documentElement.classList.add('lumen-ready');
    if (status) status.remove();
    window.__LUMEN_MODULAR_BOOT_OK__ = true;
    phase('habilitar_interfaz',performance.now()-finishStarted,1);
    window.__LUMEN_DIAGNOSTICS__.bootDurationMs = Math.round(performance.now() - bootStarted);
    window.dispatchEvent(new Event('lumen:boot-complete'));
  } catch (err) {
    console.error('[LUMEN v240] Error de arranque modular:',err);
    if (status) status.textContent='No se pudo iniciar LUMEN: '+String(err.message||err);
    window.__LUMEN_MODULAR_BOOT_ERROR__ = String(err.message||err);
    window.__LUMEN_DIAGNOSTICS__.failures.push(String(err.message||err));
  }
}

bootLumen();
