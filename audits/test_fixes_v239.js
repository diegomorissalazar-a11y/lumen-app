'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const js=fs.readFileSync('js/features/17-itineraries.js','utf8');
const home=fs.readFileSync('js/features/04-home-plan.js','utf8');
const cache=new Map(),books=[
  {id:'a',type:'libro',titulo:'La Odisea',autor:'Homero',paginas:430,estado:'pendiente'},
  {id:'b',type:'libro',titulo:'Gilgamesh',autor:'Anónimo',paginas:325,estado:'leyendo',progresoPag:100,readDates:[{date:'2026-12-14',pag:100}]},
  {id:'c',type:'libro',titulo:'Libro leído',autor:'Ejemplo',paginas:100,estado:'leido',progresoPag:100},
  {id:'d',type:'libro',titulo:'Sin datos',estado:'abandonado'},
];
const el={
 'itinerarios-list':{innerHTML:''},'itinerarios-resumen':{innerHTML:''},'itinerarios-vista-year':{value:'2027'},'itinerarios-archivo':{checked:false},
 'desafio-modal-title':{textContent:''},'desafio-year-display':{textContent:''},'desafio-meta':{value:'',dataset:{}},'desafio-meta-paginas':{value:''},'desafio-sugerencias':{innerHTML:''},'itin-admin-button-r1':{setAttribute(k,v){this[k]=v}},'itin-admin-r1':{hidden:true}
};
const ctx={console,Date,Math,Number,JSON,Map,Set,Intl,db:{entries:books},LUMEN_ITINERARIOS_KEY:'lumen_itinerarios_v1',localStorage:{getItem:k=>cache.get(k)||null},safeLocalSetItem:(k,v)=>{cache.set(k,v);return true},queueCloudSyncV178(){},showToast(){},confirm:()=>true,loadInventory:()=>[],paginasRegistradasEnAnio:()=>0,librosLeidosEnAnio:()=>0,escapeHtml:s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),document:{getElementById:k=>el[k]||null,querySelectorAll:()=>[]},currentUser:null,openModal(){},closeModal(){},renderDesafioCard(){},setTimeout,clearTimeout,window:{},navigator:{}};
vm.createContext(ctx);
vm.runInContext(js,ctx);
const route={id:'r1',nombre:'Mitología',anioAporte:2027,libros:books.map(x=>({libroId:x.id})),updatedAt:1};
assert(ctx.saveItinerarios([route]));
vm.runInContext('itinerarioAnioVista=2027',ctx);
ctx.renderItinerarios();
assert.match(el['itinerarios-resumen'].innerHTML,/openDesafioModal\(itinerarioAnioVista\)/);
ctx.itinerarioAbrir('r1');
const markup=el['itinerarios-list'].innerHTML;
assert.equal((markup.match(/class=\"itin-metro-stop/g)||[]).length,4);
assert.match(markup,/itin-metro-leido/);assert.match(markup,/itin-metro-leyendo/);assert.match(markup,/itin-metro-abandonado/);
assert.match(markup,/itinerarioAbrirFicha/);assert.match(markup,/itin-metro-admin-panel/);assert.doesNotMatch(markup,/<img/);
ctx.itinerarioToggleAdmin('r1');assert.equal(el['itin-admin-r1'].hidden,false);
ctx.renderItinerarios();assert.match(el['itinerarios-list'].innerHTML,/id=\"itin-admin-r1\"(?! hidden)/);
// Load original challenge logic, then call the existing form with an explicit future year.
vm.runInContext(home,ctx);
ctx.openDesafioModal(2027);
assert.equal(el['desafio-meta'].dataset.year,2027);
el['desafio-meta'].value='30';el['desafio-meta-paginas'].value='10950';
ctx.saveDesafio();
assert.equal(JSON.parse(cache.get('lumen_desafios_v1'))[2027].metaPaginas,10950);
assert.equal(ctx.itinerarioAnual(2027).metaLibros,30);
assert.match(el['itinerarios-resumen'].innerHTML,/10.950/);
console.log('PASS v239: future-year goals, annual summary refresh, vertical metro states, no covers, persistent admin expansion');
