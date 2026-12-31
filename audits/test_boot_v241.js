const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('js/bootstrap.js','utf8');
const inserted=[],fetched=[],loaded=[];let completed=false;
const local=new Map([['lumen_db_v1',JSON.stringify({entries:[{id:'legacy-1',titulo:'Biblioteca conservada'}]})]]);
const localStorage={getItem:k=>local.has(k)?local.get(k):null,setItem:(k,v)=>local.set(k,String(v)),removeItem:k=>local.delete(k)};
function fakeIDB(){
 const dbs=new Map();return {open(name){const req={};setTimeout(()=>{let d=dbs.get(name),fresh=false;if(!d){fresh=true;const stores={};d={objectStoreNames:{contains:n=>!!stores[n]},createObjectStore:n=>stores[n]=new Map(),transaction(store){const tx={objectStore(){const m=stores[store];return {put(v,k){setTimeout(()=>{m.set(k,JSON.parse(JSON.stringify(v)));tx.oncomplete&&tx.oncomplete();},0)},get(k){const r={};setTimeout(()=>{r.result=m.get(k)||null;r.onsuccess&&r.onsuccess();},0);return r;}}}};return tx;}};dbs.set(name,d);}req.result=d;if(fresh&&req.onupgradeneeded)req.onupgradeneeded();req.onsuccess&&req.onsuccess();},0);return req;}};
}
const indexedDB=fakeIDB();
const elements={'lumen-auth-root':{insertAdjacentHTML:(p,h)=>inserted.push(h)},app:{insertAdjacentHTML:(p,h)=>inserted.push(h)},'lumen-modal-root':{insertAdjacentHTML:(p,h)=>inserted.push(h)},'boot-status':{remove:()=>{}}};
const document={getElementById:id=>elements[id],documentElement:{classList:{add:()=>{}}},createElement:()=>({}),body:{appendChild:s=>{loaded.push(s.src);setTimeout(()=>s.onload(),0)}}};
const window={indexedDB,dispatchEvent:e=>{if(e.type==='lumen:boot-complete')completed=true;}};
const context={document,window,indexedDB,localStorage,Event:class{constructor(type){this.type=type}},performance:{now:()=>Date.now()},fetch:async url=>{fetched.push(url);return {ok:true,text:async()=>url};},setTimeout,console};
vm.createContext(context);vm.runInContext(src,context);
(async()=>{
 for(let i=0;i<300&&!completed;i++)await new Promise(r=>setTimeout(r,5));
 assert(completed,'boot complete');
 assert.equal(window.__LUMEN_PRIMARY_STORAGE_MODE__,'indexeddb');
 assert(JSON.parse(window.__LUMEN_PRIMARY_DB_RAW__).entries.some(e=>e.id==='legacy-1'),'legacy library migrated intact');
 assert.equal(localStorage.getItem('lumen_db_v1'),null,'legacy localStorage key removed only after IDB verification');
 assert.equal(inserted.length,27);assert.equal(loaded.length,30);
 assert(fetched.every(p=>p.includes('?v=241')));
 assert.equal(window.__LUMEN_DIAGNOSTICS__.version,'241');
 assert.equal(window.__LUMEN_NORM_SYNC_PENDING__,false);
 await context.writeLumenNormalizationSyncFlag(true);
 assert.equal(await context.readLumenNormalizationSyncFlag(),true);
 await context.prepareLumenPrimaryStorage();
 assert.equal(window.__LUMEN_NORM_SYNC_PENDING__,true,'barrera sobrevive al arranque');
 await context.writeLumenNormalizationSyncFlag(false);
 // Si una pestaña antigua dejó una segunda copia local, se reconcilia por ID y _updatedAt antes de retirarla.
 localStorage.setItem('lumen_db_v1',JSON.stringify({entries:[{id:'legacy-2',_updatedAt:Date.now(),titulo:'Registro de pestaña anterior'}]}));
 await context.prepareLumenPrimaryStorage();
 const reconciled=JSON.parse(window.__LUMEN_PRIMARY_DB_RAW__);
 assert(reconciled.entries.some(e=>e.id==='legacy-1')&&reconciled.entries.some(e=>e.id==='legacy-2'));
 assert.equal(localStorage.getItem('lumen_db_v1'),null);
 console.log('PASS v241 boot: legacy DB migration, coexistence reconciliation, verified IndexedDB snapshot, localStorage quota release, 27 views/30 JS modules/versioned URLs');
})().catch(e=>{console.error(e);process.exit(1)});
