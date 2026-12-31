'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert');

function makeFakeIndexedDB(){
  const dbs=new Map();
  const api={failWrites:false,open(name){
    const req={};
    setTimeout(()=>{
      let db=dbs.get(name),fresh=false;
      if(!db){
        fresh=true;
        db={
          stores:{},
          objectStoreNames:{contains(n){return Object.prototype.hasOwnProperty.call(db.stores,n);}},
          createObjectStore(n){db.stores[n]=new Map();return db.stores[n];},
          transaction(storeName){
            const storeMap=db.stores[storeName];
            const tx={
              error:null,
              objectStore(){
                return {
                  put(value){setTimeout(()=>{if(api.failWrites){tx.error=new Error('QuotaExceededError');if(tx.onabort)tx.onabort();return;}storeMap.set(value.id,JSON.parse(JSON.stringify(value)));if(tx.oncomplete)tx.oncomplete();},0);},
                  get(id){const r={};setTimeout(()=>{r.result=storeMap.get(id)||null;if(r.onsuccess)r.onsuccess();},0);return r;},
                  getAll(){const r={};setTimeout(()=>{r.result=[...storeMap.values()].map(x=>JSON.parse(JSON.stringify(x)));if(r.onsuccess)r.onsuccess();},0);return r;}
                };
              }
            };
            return tx;
          }
        };
        dbs.set(name,db);
      }
      req.result=db;
      if(fresh&&req.onupgradeneeded)req.onupgradeneeded();
      if(req.onsuccess)req.onsuccess();
    },0);
    return req;
  }};
  return api;
}

const local=new Map();
const localStorage={
  get length(){return local.size;},
  key(i){return [...local.keys()][i]||null;},
  getItem(k){return local.has(k)?local.get(k):null;},
  setItem(k,v){if(/^lumen_(manual_norm_backup_|rename_backup_)/.test(k))throw new Error('QuotaExceededError');local.set(k,String(v));},
  removeItem(k){local.delete(k);}
};
const elements={
  'manual-norm-from':{value:'Editorial Origen',replaceChildren(){},append(){}},
  'manual-norm-to':{value:'Editorial Destino',replaceChildren(){},append(){}},
  'manual-norm-query':{value:'',},
  'manual-norm-list':{replaceChildren(){},append(){}},
  'manual-norm-counter':{textContent:''},
  'manual-norm-preview':{innerHTML:''}
};
const indexedDB=makeFakeIndexedDB();
const db={entries:[{id:'book-1',type:'libro',titulo:'Libro Uno',autor:'Autor Uno',editorial:'Editorial Origen',bibliografia:{edicion:{editorial:'Editorial Origen'}}},{id:'book-2',type:'libro',titulo:'Libro Dos',autor:'Autor Dos',editorial:'Otra Editorial'}]};
let inventory=[{inventoryId:'inv-1',titulo:'Libro Uno',autor:'Autor Uno',editorial:'Editorial Origen'},{inventoryId:'inv-2',titulo:'Libro Dos',autor:'Autor Dos',editorial:'Otra Editorial'}];
local.set('lumen_inventory_v1',JSON.stringify(inventory));
local.set('lumen_mapas_v1',JSON.stringify({influencias:[],rutas:[]}));
local.set('lumen_canonical_entities_v1',JSON.stringify({schema:'lumen_entities_v1',authors:{},publishers:{},translators:{}}));
let saveDbOk=true,confirmAnswer=true,promptAnswer='Editorial Renombrada',toast=[];
const window={indexedDB,prompt:()=>promptAnswer,confirm:()=>confirmAnswer};
const ctx={
  console,Date,Math,Number,JSON,Map,Set,Intl,Promise,Blob,URL,window,indexedDB,localStorage,
  db,mapas:{influencias:[],rutas:[]},
  INVENTORY_KEY:'lumen_inventory_v1',MAPAS_KEY:'lumen_mapas_v1',CANONICAL_ENTITIES_KEY:'lumen_canonical_entities_v1',
  document:{getElementById:id=>elements[id]||null,querySelectorAll:()=>[],createElement:()=>({style:{},append(){},remove(){},setAttribute(){},textContent:'',type:'',onclick:null}),body:{append(){}}},
  confirm:()=>confirmAnswer,showToast:m=>toast.push(m),
  safeLocalSetItem:(k,v)=>{try{localStorage.setItem(k,v);return true;}catch(_){return false;}},
  loadInventory:()=>JSON.parse(localStorage.getItem('lumen_inventory_v1')||'[]'),
  saveDB:()=>{if(!saveDbOk)return false;return true;},
  saveDBDurable:async()=>{if(!saveDbOk)return false;ctx.persisted=JSON.parse(JSON.stringify(db));return true;},
  saveMapas:()=>{localStorage.setItem('lumen_mapas_v1',JSON.stringify(ctx.mapas));return true;},
  loadMapas:()=>JSON.parse(localStorage.getItem('lumen_mapas_v1')||'{"influencias":[],"rutas":[]}'),
  loadCanonicalEntities:()=>JSON.parse(localStorage.getItem('lumen_canonical_entities_v1')||'{"authors":{},"publishers":{},"translators":{}}'),
  saveCanonicalEntities:c=>localStorage.setItem('lumen_canonical_entities_v1',JSON.stringify(c)),
  canonicalText:s=>String(s||'').trim().toLowerCase(),invNorm:s=>String(s||'').trim().toLowerCase(),escapeHtml:s=>String(s||''),canonicalEntityId:(p,s)=>p+'_'+String(s).toLowerCase().replace(/\W+/g,'_'),
  findCanonicalEntity:()=>null,authorIdentityRowsV208:()=>[],inventoryIndividualAuthors:e=>String(e.autor||'').split(/\s*;\s*/),
  renderInventory(){},renderMapaInfluencias(){},queueCloudSyncV178(){},
  currentUser:null,libFilter:'inventario',
  beginLumenNormalizationMutation:async()=>{},cancelLumenNormalizationMutation:async()=>{},finishLumenNormalizationMutation:async()=>({synced:true}),
  setTimeout,clearTimeout
};
vm.createContext(ctx);
const ts=require('typescript');
function extract(text,name){const sf=ts.createSourceFile('x.js',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);const node=sf.statements.find(x=>ts.isFunctionDeclaration(x)&&x.name?.text===name);if(!node)throw new Error('Missing '+name);return text.slice(node.getStart(sf),node.end);}
const core=fs.readFileSync('js/core/02-canonical-history-sync.js','utf8');
for(const name of ['canonicalText','canonicalEntityId','emptyCanonicalEntities','loadCanonicalEntities','saveCanonicalEntities','catalogBucket','findCanonicalEntity'])vm.runInContext(extract(core,name),ctx);
ctx.IDIOMA_MAP={};vm.runInContext(extract(fs.readFileSync('js/core/01-firebase-data.js','utf8'),'normalizeIdioma'),ctx);
vm.runInContext(fs.readFileSync('js/features/13-movies-normalization.js','utf8'),ctx);
const mapsView=fs.readFileSync('views/screens/maps.html','utf8');assert.match(mapsView,/Respaldos y restauración/);assert.equal(typeof ctx.openNormalizationBackupManager,'function');
ctx.renderLumenNormBackupManager=async()=>{}; // El gestor visual se valida por inspección estática; aquí se prueba el motor de restauración.
(async()=>{
  // La normalización manual de editoriales guarda el respaldo en IndexedDB y no usa localStorage para backups.
  ctx.setManualNormType('editoriales');
  elements['manual-norm-from'].value='Editorial Origen';
  elements['manual-norm-to'].value='Editorial Destino';
  await ctx.applyManualNormMerge();
  assert.equal(db.entries[0].editorial,'Editorial Destino');
  assert.equal(ctx.loadInventory()[0].editorial,'Editorial Destino');
  let backups=await ctx.getLumenNormBackups();
  assert.equal(backups.length,1);
  assert.equal(backups[0].status,'completed');
  assert.equal([...local.keys()].filter(k=>/^lumen_(manual_norm_backup_|rename_backup_)/.test(k)).length,0);

  // Un registro ajeno creado después de la fusión debe sobrevivir a la restauración.
  db.entries.push({id:'book-unrelated',type:'libro',titulo:'No afectado',editorial:'Editorial Ajena'});
  ctx.confirm=()=>true;
  await ctx.restoreLumenNormBackup(backups[0].id);
  assert.equal(db.entries.find(x=>x.id==='book-1').editorial,'Editorial Origen');
  assert(db.entries.some(x=>x.id==='book-unrelated'));
  assert.equal(ctx.loadInventory()[0].editorial,'Editorial Origen');

  // El renombrado individual también crea respaldo antes de tocar los datos.
  ctx.setManualNormType('editoriales');
  elements['manual-norm-from'].value='Editorial Origen';
  await ctx.editManualNormCanonicalName();
  assert.equal(db.entries.find(x=>x.id==='book-1').editorial,'Editorial Renombrada');
  backups=await ctx.getLumenNormBackups();
  assert.equal(backups.length,2);
  const renameBackup=backups.find(x=>x.operation==='rename');assert(renameBackup);
  await ctx.restoreLumenNormBackup(renameBackup.id);
  assert.equal(db.entries.find(x=>x.id==='book-1').editorial,'Editorial Origen');


  // La ruta de normalización canónica de editoriales también usa IndexedDB.
  await ctx.mergePublisherNames('Editorial Origen','Editorial Canónica');
  assert.equal(db.entries.find(x=>x.id==='book-1').editorial,'Editorial Canónica');
  backups=await ctx.getLumenNormBackups();
  const publisherBackup=backups.find(x=>x.operation==='merge'&&x.entityType==='editoriales'&&x.targetName==='Editorial Canónica');
  assert(publisherBackup);
  await ctx.restoreLumenNormBackup(publisherBackup.id);
  assert.equal(db.entries.find(x=>x.id==='book-1').editorial,'Editorial Origen');
  assert(!Object.values(ctx.loadCanonicalEntities().publishers||{}).some(x=>x.nombreCanonico==='Editorial Canónica'));

  // La misma protección cubre fusión de autores, relaciones y alias de idioma.
  db.entries.push({id:'book-author',type:'libro',titulo:'Libro de autor',autor:'Autor Antiguo',editorial:'Otra Editorial',idioma:'Castellano',idioma_original:'Castellano'});
  const invAuthor=ctx.loadInventory();invAuthor.push({inventoryId:'inv-author',titulo:'Libro de autor',autor:'Autor Antiguo',editorial:'Otra Editorial'});localStorage.setItem('lumen_inventory_v1',JSON.stringify(invAuthor));
  ctx.mapas={influencias:[{id:'rel-author',fuente:'Autor Antiguo',destino:'Autor Destino'}],rutas:[]};localStorage.setItem('lumen_mapas_v1',JSON.stringify(ctx.mapas));
  ctx.setManualNormType('autores');elements['manual-norm-from'].value='Autor Antiguo';elements['manual-norm-to'].value='Autor Destino';
  await ctx.applyManualNormMerge();
  assert.equal(db.entries.find(x=>x.id==='book-author').autor,'Autor Destino');
  let authorBackup=(await ctx.getLumenNormBackups()).find(x=>x.entityType==='autores'&&x.operation==='merge');assert(authorBackup);
  await ctx.restoreLumenNormBackup(authorBackup.id);
  assert.equal(db.entries.find(x=>x.id==='book-author').autor,'Autor Antiguo');
  assert.equal(ctx.mapas.influencias[0].fuente,'Autor Antiguo');
  ctx.setManualNormType('idiomas');elements['manual-norm-from'].value='Castellano';elements['manual-norm-to'].value='Español';
  await ctx.applyManualNormMerge();
  assert.equal(db.entries.find(x=>x.id==='book-author').idioma,'Español');
  let languageBackup=(await ctx.getLumenNormBackups()).find(x=>x.entityType==='idiomas'&&x.operation==='merge');assert(languageBackup);
  await ctx.restoreLumenNormBackup(languageBackup.id);
  assert.equal(db.entries.find(x=>x.id==='book-author').idioma,'Castellano');

  // Los respaldos heredados de localStorage se pueden migrar y restaurar.
  const legacyEntry={id:'book-legacy',type:'libro',titulo:'Libro Legacy',autor:'Autor Legacy',editorial:'Editorial Legacy'};
  db.entries.push({...legacyEntry,editorial:'Editorial Destino'});
  const invNow=ctx.loadInventory();invNow.push({inventoryId:'inv-legacy',titulo:'Libro Legacy',autor:'Autor Legacy',editorial:'Editorial Destino'});localStorage.setItem('lumen_inventory_v1',JSON.stringify(invNow));
  const legacy={schema:'lumen_manual_norm_delta_v1',type:'editoriales',from:'Editorial Legacy',to:'Editorial Destino',at:new Date().toISOString(),entries:[legacyEntry],inventory:[{index:invNow.length-1,entry:{inventoryId:'inv-legacy',titulo:'Libro Legacy',autor:'Autor Legacy',editorial:'Editorial Legacy'}}],relations:[],canonical:null,languageAliases:null};
  local.set('lumen_manual_norm_backup_legacy',JSON.stringify(legacy));
  const migrated=await ctx.migrateLegacyLumenNormBackup('lumen_manual_norm_backup_legacy');
  assert(migrated&&migrated.legacyKey==='lumen_manual_norm_backup_legacy');
  await ctx.restoreLumenNormBackup(migrated.id);
  assert.equal(db.entries.find(x=>x.id==='book-legacy').editorial,'Editorial Legacy');
  assert.equal(ctx.loadInventory().find(x=>x.inventoryId==='inv-legacy').editorial,'Editorial Legacy');

  // Si falla la persistencia principal después de crear el respaldo, la operación revierte los cambios locales.
  saveDbOk=false;
  elements['manual-norm-from'].value='Editorial Origen';elements['manual-norm-to'].value='Editorial Destino';
  const beforeSaveFailure=db.entries.map(x=>x.editorial).join('|');
  await ctx.applyManualNormMerge();
  assert.equal(db.entries.map(x=>x.editorial).join('|'),beforeSaveFailure);
  assert.equal(ctx.loadInventory()[0].editorial,'Editorial Origen');
  saveDbOk=true;

  // Si IndexedDB falla, la fusión se cancela, ofrece JSON y no modifica datos.
  indexedDB.failWrites=true;
  let downloaded=0;ctx.downloadLumenNormalizationJSON=()=>{downloaded++;return true;};
  elements['manual-norm-from'].value='Editorial Origen';elements['manual-norm-to'].value='Editorial Destino';
  const before=db.entries.map(x=>x.editorial).join('|');
  await ctx.applyManualNormMerge();
  assert.equal(downloaded,1);assert.equal(db.entries.map(x=>x.editorial).join('|'),before);
  console.log('PASS v240 regression: manual/editorial, author and language merges, rename, legacy-backup migration, selective restore, unrelated-record preservation, quota rollback, and fallback download');
})().catch(err=>{console.error(err);process.exit(1);});
