'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const core=fs.readFileSync('js/core/02-canonical-history-sync.js','utf8');
const feature=fs.readFileSync('js/features/13-movies-normalization.js','utf8');
const firebase=fs.readFileSync('js/core/01-firebase-data.js','utf8');
const ts=require('typescript');
function extract(text,name){const sf=ts.createSourceFile('x.js',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);const node=sf.statements.find(x=>ts.isFunctionDeclaration(x)&&x.name?.text===name);if(!node)throw new Error('Missing function '+name);return text.slice(node.getStart(sf),node.end);}
const store=new Map();const ls={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
const db={entries:[]};let current={influencias:[],rutas:[]};let inventory=[];
const ctx={console,Date,Math,Number,JSON,Map,Set,Array,Promise,localStorage:ls,db,mapas:current,
 CANONICAL_ENTITIES_KEY:'lumen_canonical_entities_v1',INVENTORY_KEY:'lumen_inventory_v1',MAPAS_KEY:'lumen_mapas_v1',
 safeLocalSetItem:(k,v)=>{ls.setItem(k,v);return true;},loadInventory:()=>JSON.parse(ls.getItem('lumen_inventory_v1')||'[]'),
 IDIOMA_MAP:{'es':'Español','español':'Español','castellano':'Español','en':'Inglés','ingles':'Inglés'}};
vm.createContext(ctx);
for(const name of ['canonicalText','canonicalEntityId','emptyCanonicalEntities','loadCanonicalEntities','saveCanonicalEntities','catalogBucket','findCanonicalEntity'])(console.log('core',name),vm.runInContext(extract(core,name),ctx));
for(const name of ['lumenTaxonomyMatch','lumenTaxonomyAuthorReplace','lumenTaxonomyFields','lumenTaxonomyCanonicalMerge','lumenTaxonomyApply','lumenTaxonomyResiduals','lumenTaxonomyAssert'])(console.log('feat',name),vm.runInContext(extract(feature,name),ctx));
vm.runInContext(extract(firebase,'normalizeIdioma'),ctx);
function reset(entries,inv,cat,maps){db.entries=structuredClone(entries);inventory=structuredClone(inv);ctx.mapas=structuredClone(maps||{influencias:[],rutas:[]});ls.setItem('lumen_inventory_v1',JSON.stringify(inventory));ls.setItem('lumen_canonical_entities_v1',JSON.stringify(cat));}
function commitInventory(){ls.setItem('lumen_inventory_v1',JSON.stringify(inventory));}
function reload(){db.entries=JSON.parse(JSON.stringify(db.entries));inventory=JSON.parse(ls.getItem('lumen_inventory_v1'));ctx.mapas=JSON.parse(JSON.stringify(ctx.mapas));}
const src='edi_editorial_anagrama',dest='edi_anagrama';
reset([
 {id:'1',type:'libro',editorial:'Editorial Anagrama',editorialId:src,bibliografia:{edicionConsultada:{editorial:'Editorial Anagrama',editorialId:src},edicion:{editorial:'Editorial Anagrama'}}},
 {id:'2',type:'libro',editorial:'Anagrama',editorialId:dest},
], [{inventoryId:'i1',editorial:'Editorial Anagrama',editorialId:src}], {authors:{},publishers:{[src]:{id:src,nombreCanonico:'Editorial Anagrama',aliases:[]},[dest]:{id:dest,nombreCanonico:'Anagrama',aliases:[]}},translators:{}}, {influencias:[{id:'r1',editorial:'Editorial Anagrama',editorial_id:src}],rutas:[]});
const a=ctx.lumenTaxonomyApply('editoriales','Editorial Anagrama','Anagrama',inventory,[src]);commitInventory();ctx.lumenTaxonomyAssert('editoriales','Editorial Anagrama','Anagrama',[src]);reload();
assert.equal(db.entries[0].editorial,'Anagrama');assert.equal(db.entries[0].editorialId,dest);assert.equal(db.entries[0].bibliografia.edicionConsultada.editorial,'Anagrama');assert.equal(db.entries[0].bibliografia.edicion.editorial,'Anagrama');assert.equal(inventory[0].editorial,'Anagrama');assert.equal(ctx.mapas.influencias[0].editorial_id,dest);
assert.equal(ctx.findCanonicalEntity('edi','Editorial Anagrama').nombreCanonico,'Anagrama');assert.equal(Object.keys(ctx.loadCanonicalEntities().publishers).length,1);
// autores: libros con múltiples autores y relaciones remotas representadas por IDs
reset([{id:'3',type:'libro',autor:'Leo Tolstoy; Antón Chéjov',autorIds:['aut_legacy','aut_chejov'],autorId:'aut_legacy'},{id:'4',type:'libro',autor:'Lev Tolstói',autorId:'aut_new'}],
 [{inventoryId:'i2',autor:'Leo Tolstoy; Antón Chéjov',autorId:'aut_legacy'}],{authors:{aut_legacy:{id:'aut_legacy',nombreCanonico:'Leo Tolstoy',aliases:[]},aut_new:{id:'aut_new',nombreCanonico:'Lev Tolstói',aliases:[]}},publishers:{},translators:{}},
 {influencias:[{id:'r2',fuente:'Leo Tolstoy',fuente_autor_id:'aut_legacy'}],rutas:[]});
const b=ctx.lumenTaxonomyApply('autores','Leo Tolstoy','Lev Tolstói',inventory,['aut_legacy']);commitInventory();ctx.lumenTaxonomyAssert('autores','Leo Tolstoy','Lev Tolstói',['aut_legacy']);reload();
assert.equal(db.entries[0].autor,'Lev Tolstói; Antón Chéjov');assert.equal(db.entries[0].autorId,'aut_new');assert.equal(db.entries[0].autorIds[1],'aut_chejov');assert.equal(ctx.mapas.influencias[0].fuente_autor_id,'aut_new');assert.equal(ctx.findCanonicalEntity('aut','Leo Tolstoy').nombreCanonico,'Lev Tolstói');
// idiomas: los tres campos son distintos y solo se cambia el alias solicitado
reset([{id:'5',type:'libro',idioma:'Francais',idioma_original:'Francais',bibliografia:{obraOriginal:{idiomaOriginal:'Francais'},edicionConsultada:{idioma:'Español'}}}],[],{authors:{},publishers:{},translators:{},languageAliases:{}},{influencias:[],rutas:[]});
const c=ctx.lumenTaxonomyApply('idiomas','Francais','Francés',inventory,[]);ctx.lumenTaxonomyAssert('idiomas','Francais','Francés');reload();
assert.equal(db.entries[0].idioma,'Francés');assert.equal(db.entries[0].idioma_original,'Francés');assert.equal(db.entries[0].bibliografia.obraOriginal.idiomaOriginal,'Francés');assert.equal(db.entries[0].bibliografia.edicionConsultada.idioma,'Español');assert.equal(ctx.normalizeIdioma('Francais'),'Francés');
console.log('PASS v242: editorial/author/language canonical merges, secondary fields, aliases, inventory, maps, reload, multiple authors');
