'use strict';
const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('assert');
const core=fs.readFileSync('js/core/02-canonical-history-sync.js','utf8'),feat=fs.readFileSync('js/features/13-movies-normalization.js','utf8'),fb=fs.readFileSync('js/core/01-firebase-data.js','utf8'),sync=fs.readFileSync('js/core/17-sync-v2.js','utf8');
function fun(text,name){const sf=ts.createSourceFile('x.js',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);const n=sf.statements.find(x=>ts.isFunctionDeclaration(x)&&x.name?.text===name);assert(n,'missing '+name);return text.slice(n.getStart(sf),n.end);}
const store=new Map();const ls={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v))};
const ctx={console,Map,Set,Math,Date,JSON,Number,Array,Promise,localStorage:ls,db:{entries:[]},mapas:{influencias:[],rutas:[]},
 CANONICAL_ENTITIES_KEY:'lumen_canonical_entities_v1',INVENTORY_KEY:'lumen_inventory_v1',MAPAS_KEY:'lumen_mapas_v1',
 safeLocalSetItem:(k,v)=>{ls.setItem(k,v);return true;},loadInventory:()=>JSON.parse(ls.getItem('lumen_inventory_v1')||'[]'),
 IDIOMA_MAP:{'es':'Español'}, normalizeBookReadingFields(){},ensureHistoriaCanonicalRefs(){},
 loadMapas:()=>JSON.parse(ls.getItem('lumen_mapas_v1')||'{"influencias":[],"rutas":[]}'),
 inventoryKey:e=>e.inventoryId||e.titulo,inventoryTombstones:()=>({}),
 lumenEntryTombstones:()=>({}),mergeArrayById:(a,b)=>[...a,...b],
};vm.createContext(ctx);
for(const n of ['canonicalText','canonicalEntityId','emptyCanonicalEntities','loadCanonicalEntities','saveCanonicalEntities','catalogBucket','findCanonicalEntity','canonicalPublisherDisplayName','splitCanonicalAuthors','ensureBookCanonicalRefs','mergeInventory'])vm.runInContext(fun(core,n),ctx);
ctx.resolveCanonicalEntity=(kind,name)=>ctx.findCanonicalEntity(kind,name)||{id:ctx.canonicalEntityId(kind,name),nombreCanonico:name};
vm.runInContext(fun(fb,'normalizeIdioma'),ctx);
for(const n of ['lumenTaxonomyMatch','lumenTaxonomyAuthorReplace','lumenTaxonomyFields','lumenTaxonomyCanonicalMerge','lumenTaxonomyApply','lumenTaxonomyResiduals','lumenTaxonomyAssert'])vm.runInContext(fun(feat,n),ctx);
vm.runInContext(fun(sync,'applyRemoteModulesV162'),ctx);
const orig={schema:'lumen_entities_v1',authors:{},translators:{},publishers:{'edi_src':{id:'edi_src',nombreCanonico:'Editorial Anagrama',aliases:[]},'edi_dest':{id:'edi_dest',nombreCanonico:'Anagrama',aliases:[]}}};
ls.setItem('lumen_canonical_entities_v1',JSON.stringify(orig));ls.setItem('lumen_inventory_v1','[]');
ctx.db.entries=[...Array.from({length:23},(_,i)=>({id:'src-'+i,type:'libro',titulo:'Obra '+i,editorial:'Editorial Anagrama',editorialId:'edi_src',bibliografia:{edicionConsultada:{editorial:'Editorial Anagrama',editorialId:'edi_src'}}})),
 ...Array.from({length:17},(_,i)=>({id:'dst-'+i,type:'libro',titulo:'Otro '+i,editorial:'Anagrama',editorialId:'edi_dest'}))];
const inv=[];const r=ctx.lumenTaxonomyApply('editoriales','Editorial Anagrama','Anagrama',inv,['edi_src']);
assert.equal(r.entries,23);ctx.lumenTaxonomyAssert('editoriales','Editorial Anagrama','Anagrama',['edi_src']);
let saved=JSON.stringify(ctx.db.entries);ctx.db.entries=JSON.parse(saved);
assert.equal(ctx.db.entries.filter(e=>e.editorial==='Anagrama').length,40);
assert.equal(ctx.db.entries.filter(e=>e.editorial==='Editorial Anagrama').length,0);
const stale={id:'src-0',type:'libro',titulo:'Obra 0',editorial:'Editorial Anagrama',editorialId:'edi_src',bibliografia:{edicionConsultada:{editorial:'Editorial Anagrama'}}};
ctx.ensureBookCanonicalRefs(stale);assert.equal(stale.editorial,'Anagrama');assert.equal(stale.editorialId,'edi_dest');assert.equal(stale.bibliografia.edicionConsultada.editorial,'Anagrama');
// An outdated remote catalogue must not revive the retired identity.
const before=JSON.parse(JSON.stringify(orig));ctx.applyRemoteModulesV162({canonicalEntities:before});
assert.equal(Object.keys(ctx.loadCanonicalEntities().publishers).length,1);
assert.equal(ctx.findCanonicalEntity('edi','Editorial Anagrama').nombreCanonico,'Anagrama');
// A stale inventory value must resolve to the accepted name.
const merged=ctx.mergeInventory([], [{inventoryId:'i_stale',titulo:'Obra 0',editorial:'Editorial Anagrama',editorialId:'edi_src',_updatedAt:2}]);
assert.equal(merged[0].editorial,'Anagrama');assert.equal(merged[0].editorialId,'edi_dest');
console.log('PASS v242: 17+23=40, reload, legacy book ingestion, stale catalog, stale inventory and canonical ID consistency');
