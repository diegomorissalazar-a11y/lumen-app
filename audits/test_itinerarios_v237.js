'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync('github/js/features/17-itineraries.js','utf8');
const map=new Map(),toasts=[];
const books=[
  {id:'a',type:'libro',titulo:'Libro 1',paginas:500,estado:'leyendo',progresoPag:180,readDates:[{date:'2026-12-01',pag:180}]},
  {id:'b',type:'libro',titulo:'Libro 2',paginas:300,estado:'pendiente'},
  {id:'c',type:'libro',titulo:'Libro previo',paginas:200,estado:'leido',anio:2026,progresoPag:200},
  {id:'d',type:'libro',titulo:'Sin extensión',estado:'pendiente'}
];
const el={'itinerarios-list':{innerHTML:''},'itinerarios-resumen':{innerHTML:''},'itinerarios-form':{hidden:true,scrollIntoView(){},innerHTML:''},'itinerarios-vista-year':{value:'2027'},'itinerarios-archivo':{checked:false},'itin-name':{value:'Policial'},'itin-year':{value:'2027'},'itin-color':{value:'#66756C'},'itin-icon':{value:'search'}};
const ctx={console,Date,Math,Number,JSON,Map,Set,Intl,db:{entries:books},LUMEN_ITINERARIOS_KEY:'lumen_itinerarios_v1',localStorage:{getItem:k=>map.get(k)||null},safeLocalSetItem:(k,v)=>{map.set(k,v);return true},queueCloudSyncV178(){},showToast:s=>toasts.push(s),confirm:()=>true,loadInventory:()=>[],loadDesafios:()=>({2027:{meta:30,metaPaginas:10950},2028:{meta:30,metaPaginas:10950}}),paginasRegistradasEnAnio:()=>0,librosLeidosEnAnio:()=>0,escapeHtml:s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),document:{getElementById:k=>el[k]||null,querySelectorAll:()=>[]}};
vm.createContext(ctx);vm.runInContext(source,ctx);
vm.runInContext('itinerarioAnioVista=2027',ctx);
const one={id:'r1',nombre:'Historia universal y Eurasia',anioAporte:2027,libros:[{libroId:'a'},{libroId:'b'},{libroId:'c'},{libroId:'d'}],updatedAt:1},two={id:'r2',nombre:'Clásicos universales',anioAporte:2027,libros:[{libroId:'a'}],updatedAt:2},future={id:'r3',nombre:'Historia universal y Eurasia — Parte 2',anioAporte:2028,libros:[],updatedAt:3},legacy={id:'legacy',nombre:'Sin año',libros:[],updatedAt:4};
assert(ctx.saveItinerarios([one,two,future,legacy]));
let annual=ctx.itinerarioAnual(2027);
assert.equal(annual.libros,4,'compartido solo una vez');
assert.equal(annual.paginasPendientes,620,'320 parciales + 300 pendientes; libro anterior no consume páginas');
assert.equal(annual.sinPaginas,1);
assert.equal(annual.margen,10950-620);
ctx.renderItinerarios();
assert.match(el['itinerarios-resumen'].innerHTML,/Viabilidad del año/);
assert.match(el['itinerarios-list'].innerHTML,/itin-sandwich/);
assert.match(el['itinerarios-list'].innerHTML,/Itinerarios sin año asignado/);
assert.doesNotMatch(el['itinerarios-list'].innerHTML,/img src/);
ctx.itinerarioToggleMenu('r1');assert.match(el['itinerarios-list'].innerHTML,/Administrar libros/);
ctx.itinerarioTrasladarLibro('r1','b','r3');
assert.equal(ctx.loadItinerarios().find(r=>r.id==='r1').libros.length,3);
assert.equal(ctx.loadItinerarios().find(r=>r.id==='r3').libros.length,1);
assert.equal(ctx.itinerarioAnual(2027).paginasPendientes,320);
assert.equal(ctx.itinerarioAnual(2028).paginasPendientes,300);
assert.equal(books.length,4,'no duplica fichas');
assert.equal(books[0].readDates.length,1,'no altera historial');
ctx.itinerarioGuardar();
assert(ctx.loadItinerarios().some(r=>r.nombre==='Policial'&&r.anioAporte===2027&&r.color==='#66756C'));
assert(ctx.itinerarioDiasRestantes(2020)>=0,'no días negativos');
console.log('PASS v237: presupuesto único, fechas, lectura previa, tarjetas sin portadas, menú, sin año, traslado y persistencia visual');
