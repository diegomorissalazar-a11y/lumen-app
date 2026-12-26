// LUMEN v237 — Itinerarios anuales, tarjetas editoriales y presupuesto dinámico.
'use strict';
let itinerarioEditando = null;
let itinerarioAbierto = null;
let itinerarioBuscarLibro = '';
let itinerarioAnioVista = new Date().getFullYear();
let itinerarioMenuAbierto = null;
let itinerarioAdminAbierto = null;
const ITINERARIO_COLORES = ['#8C7298','#A28043','#9D5D50','#5C788A','#66756C','#A56D83'];
const ITINERARIO_ICONOS = ['landmark','globe','book-open','library','search','feather','book','compass','graduation-cap'];
function itinerarioCambiarAnio(value){
  const y=Number(value);if(!Number.isInteger(y)||y<1900||y>2200){showToast('Año inválido');return;}
  itinerarioAnioVista=y;renderItinerarios();
}
const LUMEN_ITINERARIOS_SUGERIDOS = [
  'Mitología y pensamiento mítico', 'Historia universal y Eurasia',
  'Novela y cuento en español', 'Clásicos universales',
  'Literatura policial y norteamericana', 'Poesía chilena y memoria literaria'
];
function itinerarioIdentidad(it){
  const name=String(it.nombre||'').toLocaleLowerCase('es');
  const suggested=LUMEN_ITINERARIOS_SUGERIDOS.findIndex(n=>name.includes(n.toLocaleLowerCase('es')));
  const ix=suggested>=0?suggested:Math.max(0,[...String(it.id||it.nombre||'')].reduce((n,c)=>n+c.charCodeAt(0),0))%ITINERARIO_COLORES.length;
  const icon=it.icono||['landmark','globe','book-open','library','search','feather'][ix];
  const color=/^#[0-9a-f]{6}$/i.test(String(it.color||''))?it.color:ITINERARIO_COLORES[ix];
  const codigo=String(it.codigo||it.nombre||'ITN').normalize('NFD').replace(/[\u0300-\u036f]/g,'').split(/\s+/).filter(Boolean).slice(0,3).map(w=>w[0]).join('').toUpperCase().slice(0,4)||'ITN';
  return {color,icon:ITINERARIO_ICONOS.includes(icon)?icon:'book',codigo};
}
function itinerarioIconSvg(icon){
  const paths={landmark:'<path d="M3 10h18M5 10V20M9 10V20M15 10V20M19 10V20M2 20h20M12 3 2 9h20z"/>',globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18"/>','book-open':'<path d="M12 7C8 4 5 4 2 5v14c4-1 7-1 10 2M12 7c4-3 7-3 10-2v14c-4-1-7-1-10 2zM12 7v14"/>',library:'<path d="M3 4h4v16H3zM9 4h4v16H9zM15 6l4-1 3 14-4 1z"/>',search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',feather:'<path d="M20 3C9 3 3 10 3 21c5-9 9-12 17-18M3 21l10-10"/>',book:'<path d="M4 3h16v18H4zM8 3v18"/>',compass:'<circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6z"/>','graduation-cap':'<path d="m2 9 10-5 10 5-10 5zM6 11v6c4 3 8 3 12 0v-6M22 9v8"/>'};
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[icon]||paths.book}</svg>`;
}
function itinerarioSetVisual(id,field,value){
  const all=loadItinerarios(),it=all.find(x=>x.id===id);if(!it)return;
  if(field==='color'&&!/^#[0-9a-f]{6}$/i.test(String(value)))return;
  if(field==='icono'&&!ITINERARIO_ICONOS.includes(value))return;
  it[field]=value;it.updatedAt=Date.now();if(saveItinerarios(all))renderItinerarios();
}
function itinerarioToggleMenu(id){itinerarioMenuAbierto=itinerarioMenuAbierto===id?null:id;renderItinerarios();}
function itinerarioIrAdministrar(id){itinerarioMenuAbierto=null;itinerarioAbierto=id;itinerarioAdminAbierto=id;renderItinerarios();const panel=document.getElementById('itin-admin-'+id);if(panel){panel.hidden=false;document.getElementById('itin-admin-button-'+id)?.setAttribute('aria-expanded','true');panel.scrollIntoView?.({behavior:'smooth',block:'nearest'});}else document.getElementById('itinerarios-list')?.scrollIntoView?.({behavior:'smooth',block:'nearest'});}
function itinerarioLocalHoy(){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santiago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const get=x=>Number(parts.find(p=>p.type===x)?.value);
  return {year:get('year'),month:get('month'),day:get('day')};
}
function itinerarioDiasRestantes(year){
  const today=itinerarioLocalHoy(),current=Date.UTC(today.year,today.month-1,today.day),start=Date.UTC(year-1+1,0,1),end=Date.UTC(year,11,31);
  if(current>end)return 0;
  return Math.round((end-Math.max(current,start))/86400000)+1;
}
function itinerarioProgresoAlCierre(book,year){
  if(!book)return 0;
  const total=Number(book.paginas), dates=(Array.isArray(book.readDates)?book.readDates:[])
    .filter(r=>r&&typeof r==='object'&&/^\d{4}-\d{2}-\d{2}$/.test(String(r.date))&&String(r.date).slice(0,4)<=String(year))
    .sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const latest=dates.length?Number(dates[dates.length-1].pag):NaN;
  if(Number.isFinite(latest)&&latest>=0)return total>0?Math.min(total,latest):latest;
  if(book.estado==='leido'&&Number(book.anio)<=year&&Number(book.anio)>0)return total>0?total:0;
  if(year>=itinerarioLocalHoy().year)return itinerarioPageProgress(book);
  return 0;
}
function itinerarioPendientesLibro(book,year){
  if(!book||!(Number(book.paginas)>0))return null;
  const today=itinerarioLocalHoy(),total=Number(book.paginas);
  // Para años pasados, el corte es el 31 de diciembre; para los futuros se utiliza el avance actual.
  const progress=year<today.year?itinerarioProgresoAlCierre(book,year):itinerarioPageProgress(book);
  if(book.estado==='abandonado')return 0;
  if(book.estado==='leido'&&Number(book.anio)>0&&Number(book.anio)<year)return 0;
  return Math.max(0,total-Math.min(total,progress));
}
function itinerarioTrasladarLibro(id,bookId,destId){
  const all=loadItinerarios(),origin=all.find(x=>x.id===id),dest=all.find(x=>x.id===destId);
  if(!origin||!dest||origin.id===dest.id||!itinerarioMutable(origin)||!itinerarioMutable(dest))return;
  const b=itinerarioBook(bookId);if(!b||b.estado==='leido'){showToast('Solo se trasladan libros sin terminar');return;}
  if(!(Number(dest.anioAporte)>Number(origin.anioAporte||0))){showToast('Selecciona un itinerario de un año posterior');return;}
  if((dest.libros||[]).some(x=>String(x.libroId)===String(bookId))){showToast('El libro ya está en el destino');return;}
  const row=origin.libros.find(x=>String(x.libroId)===String(bookId));if(!row)return;
  origin.libros=origin.libros.filter(x=>String(x.libroId)!==String(bookId));dest.libros=Array.isArray(dest.libros)?dest.libros:[];
  dest.libros.push({...row,anio:Number(dest.anioAporte),trimestre:null,mes:null});
  const now=Date.now();origin.updatedAt=now;dest.updatedAt=now;
  if(saveItinerarios(all)){renderItinerarios();showToast('Lectura trasladada; la ficha y el historial permanecen intactos');}
}
function loadItinerarios(){
  try { const a=JSON.parse(localStorage.getItem(LUMEN_ITINERARIOS_KEY)||'[]');return Array.isArray(a)?a.filter(x=>x&&typeof x==='object'):[]; }
  catch(e){ console.warn('Itinerarios: datos locales ilegibles',e);return []; }
}
function saveItinerarios(a, sync=true){
  if(!safeLocalSetItem(LUMEN_ITINERARIOS_KEY,JSON.stringify(a))) {showToast('No se pudo guardar el itinerario localmente');return false;}
  if(sync && typeof queueCloudSyncV178==='function')queueCloudSyncV178(900);
  return true;
}
function mergeItinerarios(local,remote){
  const byId=new Map();
  [...(Array.isArray(local)?local:[]),...(Array.isArray(remote)?remote:[])].forEach(x=>{
    if(!x?.id)return;
    const prior=byId.get(x.id);
    if(!prior || Number(x.updatedAt||x.createdAt||0)>Number(prior.updatedAt||prior.createdAt||0))byId.set(x.id,x);
  });
  return [...byId.values()];
}
function itinerarioEsc(s){return escapeHtml(String(s==null?'':s));}
function itinerarioId(){return 'itin_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,9);}
function itinerarioBook(id){return (db.entries||[]).find(e=>e.type==='libro'&&String(e.id)===String(id))||null;}
function itinerarioBooks(it){return (it.libros||[]).map(l=>({...l,book:itinerarioBook(l.libroId)}));}
function itinerarioEstado(it){return it.estadoRuta==='completado'||it.estadoRuta==='cerrado'?it.estadoRuta:'activo';}
function itinerarioMutable(it){if(itinerarioEstado(it)!=='activo'){showToast('Reabre el itinerario antes de modificar sus libros');return false;}return true;}
function itinerarioDisponibilidad(book){
  if(!book)return 'sin_especificar';
  const raw=String(book.disponibilidadLectura||'');
  if(['digital','por_adquirir','fisico','sin_especificar'].includes(raw) && raw!=='sin_especificar')return raw;
  const inventoryIds=new Set((typeof loadInventory==='function'?loadInventory():[]).map(x=>String(x.linkedEntryId||'')));
  return book.enInventario||inventoryIds.has(String(book.id))?'fisico':'sin_especificar';
}
function itinerarioCambiarDisponibilidad(bookId,status){
  if(!['fisico','digital','por_adquirir','sin_especificar'].includes(status))return;
  const b=itinerarioBook(bookId);if(!b)return;
  // Nunca crear inventario físico ficticio: indicar físico sin inventario solo requiere revisar la ficha física.
  if(status==='fisico' && itinerarioDisponibilidad(b)!=='fisico'){
    showToast('Para marcar físico, añade primero el ejemplar en Inventario');renderItinerarios();return;
  }
  b.disponibilidadLectura=status;b._updatedAt=Date.now();
  if(saveDB()) {renderItinerarios();showToast('Disponibilidad actualizada en la ficha');}
}
function itinerarioAbrirPaginas(bookId){
  const b=itinerarioBook(bookId);if(!b)return;
  const dialog=document.getElementById('itinerario-pages-dialog');if(!dialog)return;
  document.getElementById('itinerario-pages-book').textContent=(b.titulo||'Libro')+(b.editorial?' · '+b.editorial:'');
  document.getElementById('itinerario-pages-id').value=String(b.id);
  document.getElementById('itinerario-pages-value').value=Number(b.paginas)>0?String(b.paginas):'';
  if(typeof dialog.showModal==='function')dialog.showModal();else dialog.hidden=false;
}
function itinerarioCerrarPaginas(){const d=document.getElementById('itinerario-pages-dialog');if(!d)return;if(d.open&&d.close)d.close();else d.hidden=true;}
function itinerarioGuardarPaginas(){
  const id=document.getElementById('itinerario-pages-id')?.value;
  const raw=document.getElementById('itinerario-pages-value')?.value?.trim();
  const pages=Number(raw),b=itinerarioBook(id);
  if(!b||!raw||!Number.isSafeInteger(pages)||pages<=0||pages>100000){showToast('Indica un número válido de páginas');return;}
  // La página total se registra en la ficha canónica, nunca en la vinculación del itinerario.
  b.paginas=pages;b._updatedAt=Date.now();
  if(saveDB()){itinerarioCerrarPaginas();renderItinerarios();showToast('Páginas guardadas en la ficha bibliográfica');}
}
function itinerarioCambiarEstado(id,estado){
  if(!['completado','cerrado','activo'].includes(estado))return;
  const all=loadItinerarios(),it=all.find(x=>x.id===id);if(!it)return;
  const m=itinerarioMetrics(it);
  if(estado==='completado'&&(!m.total||m.leidos!==m.total||m.missing)){showToast('Completa la lectura de todos los libros antes de marcarlo como completado');return;}
  if(estado==='cerrado' && m.total!==m.leidos && !confirm('¿Cerrar este itinerario con lecturas pendientes? Podrás reabrirlo después.'))return;
  if(estado==='completado'&&!confirm('¿Marcar este itinerario como completado? Se conservará su historia y sus libros.'))return;
  it.estadoRuta=estado;it.updatedAt=Date.now();
  if(estado==='activo'){delete it.fechaCierre;delete it.fechaCompletado;}
  else{it.fechaCierre=Date.now();if(estado==='completado')it.fechaCompletado=it.fechaCierre;}
  if(saveItinerarios(all)){renderItinerarios();showToast(estado==='activo'?'Itinerario reabierto':'Itinerario '+estado);}
}
function itinerarioContinuar(id){
  const all=loadItinerarios(),it=all.find(x=>x.id===id);if(!it||itinerarioEstado(it)==='activo'){showToast('Cierra o completa la parte anterior primero');return;}
  if(all.some(x=>x.anteriorId===it.id&&!x.deletedAt)){showToast('Ya existe una continuación directa de esta parte');return;}
  const root=it.serieId||it.id;
  const family=all.filter(x=>!x.deletedAt&&(x.id===root||x.serieId===root));
  const part=Math.max(1,...family.map(x=>Number(x.parte)||1))+1;
  const base=String(all.find(x=>x.id===root)?.nombre||it.nombre).replace(/\s*[—-]?\s*(?:parte\s*)?(?:[IVXLCDM]+|\d+)\s*$/i,'').trim();
  const nuevo={id:itinerarioId(),nombre:base+' — Parte '+part,serieId:root,anteriorId:it.id,parte:part,anioAporte:Number(it.anioAporte)?Number(it.anioAporte)+1:itinerarioAnioVista+1,color:it.color||itinerarioIdentidad(it).color,icono:it.icono||itinerarioIdentidad(it).icon,libros:[],archivado:false,estadoRuta:'activo',createdAt:Date.now(),updatedAt:Date.now()};
  all.push(nuevo);
  if(saveItinerarios(all)){itinerarioAbierto=nuevo.id;renderItinerarios();showToast('Continuación creada sin duplicar libros');}
}
function itinerarioAsignarAnio(id,value){
  const all=loadItinerarios(),it=all.find(x=>x.id===id);if(!it)return;
  const y=value===''?null:Number(value);
  if(y!==null&&(!Number.isInteger(y)||y<1900||y>2200)){showToast('Año de aporte inválido');return;}
  it.anioAporte=y;it.updatedAt=Date.now();if(saveItinerarios(all))renderItinerarios();
}
function itinerarioGlobalKpis(itineraries){
  const ids=new Set();for(const it of itineraries.filter(x=>!x.deletedAt))for(const row of it.libros||[])ids.add(String(row.libroId));
  let pages=0,missing=0;for(const id of ids){const b=itinerarioBook(id);if(!b||!(Number(b.paginas)>0))missing++;else pages+=Number(b.paginas);}
  return {books:ids.size,pages,missing};
}
function itinerarioPageProgress(book){
  if(!book)return 0;
  const total=Number(book.paginas);
  if(book.estado==='leido' && Number.isFinite(total) && total>0)return total;
  const prog=Number(book.progresoPag);
  if(Number.isFinite(prog)&&prog>=0)return Number.isFinite(total)&&total>0?Math.min(prog,total):prog;
  if(Array.isArray(book.readDates)&&book.readDates.length){
    const valid=book.readDates.map(x=>typeof x==='object'?Number(x.pag):NaN).filter(n=>Number.isFinite(n)&&n>=0);
    if(valid.length)return Math.min(Math.max(...valid),Number.isFinite(total)&&total>0?total:Infinity);
  }
  return 0;
}
function itinerarioMetrics(it){
  const links=itinerarioBooks(it), unique=new Set(), books=[];
  links.forEach(l=>{if(l.book&&!unique.has(l.book.id)){unique.add(l.book.id);books.push(l.book);}});
  const total=links.length, leidos=books.filter(b=>b.estado==='leido').length;
  const leyendo=books.filter(b=>b.estado==='leyendo').length;
  const missing=links.filter(x=>!x.book).length;
  const inventoryIds=new Set((typeof loadInventory==='function'?loadInventory():[]).map(x=>x.linkedEntryId).filter(Boolean));
  const disponibles=books.filter(b=>b.enInventario||inventoryIds.has(b.id)).length;
  const digitales=books.filter(b=>itinerarioDisponibilidad(b)==='digital').length;
  const porAdquirir=books.filter(b=>itinerarioDisponibilidad(b)==='por_adquirir').length;
  const sinDisponibilidad=books.filter(b=>itinerarioDisponibilidad(b)==='sin_especificar').length;
  const fechas=books.flatMap(b=>(Array.isArray(b.readDates)?b.readDates:[]).map(r=>typeof r==='string'?r:r?.date).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d)))).sort();
  const conocidos=books.filter(b=>Number(b.paginas)>0),paginasTotales=conocidos.reduce((s,b)=>s+Number(b.paginas),0);
  const paginasLeidas=conocidos.reduce((s,b)=>s+itinerarioPageProgress(b),0);
  return {total,leidos,leyendo,pendientes:Math.max(0,total-leidos-leyendo),missing,disponibles,digitales,porAdquirir,sinDisponibilidad,
    paginasTotales,paginasLeidas,paginasRestantes:Math.max(0,paginasTotales-paginasLeidas),sinPaginas:books.length-conocidos.length,
    inicioLectura:fechas[0]||null,ultimoAvance:fechas[fechas.length-1]||null,
    pctLibros:total?Math.round(leidos/total*100):0,pctPaginas:paginasTotales?Math.round(paginasLeidas/paginasTotales*100):null};
}
function itinerarioAnual(year){
  const yearNum=Number(year),routes=loadItinerarios().filter(r=>!r.deletedAt&&!r.archivado&&Number(r.anioAporte)===yearNum);
  const ids=new Set();routes.forEach(r=>(r.libros||[]).forEach(l=>ids.add(String(l.libroId))));
  let pagesPlanned=0,unknown=0,finished=0,remaining=0,knownBooks=0,missingReferences=0;
  ids.forEach(id=>{const b=itinerarioBook(id);if(!b){missingReferences++;return;}
    if(Number(b.paginas)>0){knownBooks++;pagesPlanned+=Number(b.paginas);remaining+=itinerarioPendientesLibro(b,yearNum);}
    else unknown++;
    if(b.estado==='leido'&&Number(b.anio)===yearNum)finished++;
  });
  const challenge=typeof loadDesafios==='function'?loadDesafios()[yearNum]:null;
  const totalPages=typeof paginasRegistradasEnAnio==='function'?paginasRegistradasEnAnio(yearNum):0;
  const totalFinished=typeof librosLeidosEnAnio==='function'?librosLeidosEnAnio(yearNum):0;
  const days=itinerarioDiasRestantes(yearNum),daily=days?remaining/days:null;
  // La capacidad restante tiene en cuenta toda lectura real del año, incluso fuera de itinerarios.
  const metaPaginas=Number(challenge?.metaPaginas)||0;
  return {rutas:routes.length,libros:ids.size,paginasPlanificadas:pagesPlanned,sinPaginas:unknown,knownBooks,missingReferences,
    terminadosEnRutas:finished,paginasPendientes:remaining,totalPages,totalFinished,metaLibros:Number(challenge?.meta)||0,metaPaginas,
    diasRestantes:days,paginasDia:daily,paginasSemana:daily===null?null:daily*7,margen:metaPaginas?metaPaginas-totalPages-remaining:null};
}
function itinerarioPlantillas(){
  const a=loadItinerarios(),existing=new Set(a.filter(x=>!x.deletedAt).map(x=>String(x.nombre||'').trim().toLocaleLowerCase('es')));
  const now=Date.now();let created=0;
  LUMEN_ITINERARIOS_SUGERIDOS.forEach(nombre=>{if(existing.has(nombre.toLocaleLowerCase('es')))return;
    a.push({id:itinerarioId(),nombre,anioAporte:itinerarioAnioVista,archivado:false,libros:[],createdAt:now,updatedAt:now});created++;
  });
  if(created&&saveItinerarios(a))showToast(`${created} itinerarios creados sin libros asignados`);
  else if(!created)showToast('Las seis plantillas ya existen');
  renderItinerarios();
}
function itinerarioEditorNuevo(){itinerarioEditando='new';renderItinerarioForm(null);}
function itinerarioEditor(id){const it=loadItinerarios().find(x=>x.id===id);if(!it||!itinerarioMutable(it))return;itinerarioEditando=id;renderItinerarioForm(it);}
function itinerarioCancelar(){itinerarioEditando=null;document.getElementById('itinerarios-form').hidden=true;}
function itinerarioFechaCreacion(it){
  const raw=it?.createdAt;
  if(!raw)return 'Se asignará al guardar';
  const date=new Date(raw);
  return Number.isFinite(date.getTime())?date.toLocaleDateString('es-CL',{day:'2-digit',month:'2-digit',year:'numeric'}):'No disponible';
}
function renderItinerarioForm(it){
  const host=document.getElementById('itinerarios-form');if(!host)return;host.hidden=false;
  host.innerHTML=`<div class="itinerario-form-card"><h3>${it?'Editar itinerario':'Nuevo itinerario'}</h3>
  <div class="itinerario-fields">
    <label class="itinerario-wide">Nombre<input id="itin-name" class="input" maxlength="180" value="${itinerarioEsc(it?.nombre||'')}"></label>
    <label>Año del plan<input id="itin-year" class="input" type="number" min="1900" max="2200" value="${it?.anioAporte||itinerarioAnioVista}"></label>
  </div>
  <div class="itinerario-visual-fields"><label>Color<input id="itin-color" type="color" value="${itinerarioIdentidad(it||{nombre:document.getElementById('itin-name')?.value||'Nuevo itinerario'}).color}"></label><label>Icono<select id="itin-icon" class="input">${ITINERARIO_ICONOS.map(k=>`<option value="${k}" ${(it?.icono||itinerarioIdentidad(it||{nombre:'Nuevo itinerario'}).icon)===k?'selected':''}>${{landmark:'Templo',globe:'Globo','book-open':'Libro abierto',library:'Biblioteca',search:'Lupa',feather:'Pluma',book:'Libro',compass:'Brújula','graduation-cap':'Estudios'}[k]}</option>`).join('')}</select></label></div>
  <div class="itinerario-muted itinerario-created">Fecha de creación: ${itinerarioFechaCreacion(it)}</div>
  <div class="itinerario-actions"><button class="btn btn-primary btn-sm" onclick="itinerarioGuardar()">Guardar</button><button class="btn btn-secondary btn-sm" onclick="itinerarioCancelar()">Cancelar</button></div></div>`;
  host.scrollIntoView({behavior:'smooth',block:'nearest'});
}
function itinerarioGuardar(){
  const nombre=document.getElementById('itin-name')?.value.trim();
  if(!nombre){showToast('Indica un nombre');return;}
  const year=Number(document.getElementById('itin-year')?.value||itinerarioAnioVista);if(!Number.isInteger(year)||year<1900||year>2200){showToast('Indica un año válido');return;}
  const a=loadItinerarios(),idx=a.findIndex(x=>x.id===itinerarioEditando),old=idx>=0?a[idx]:null;
  // Preservar campos antiguos como metadatos compatibles, sin mostrarlos ni usarlos para planificar.
  const next={...old,id:old?.id||itinerarioId(),nombre,archivado:old?.archivado||false,
    libros:old?.libros||[],anioAporte:year,color:document.getElementById('itin-color')?.value||old?.color||itinerarioIdentidad({nombre}).color,icono:document.getElementById('itin-icon')?.value||old?.icono||itinerarioIdentidad({nombre}).icon,createdAt:old?.createdAt||Date.now(),updatedAt:Date.now()};
  if(idx>=0)a[idx]=next;else a.push(next);
  if(saveItinerarios(a)){itinerarioEditando=null;itinerarioAbierto=next.id;renderItinerarios();showToast('Itinerario guardado');}
}
function itinerarioAbrir(id){itinerarioAbierto=itinerarioAbierto===id?null:id;itinerarioBuscarLibro='';renderItinerarios();}
function itinerarioArchivar(id){const a=loadItinerarios(),it=a.find(x=>x.id===id);if(!it)return;
  it.archivado=!it.archivado;it.updatedAt=Date.now();if(saveItinerarios(a))renderItinerarios();
}
function itinerarioEliminar(id){const a=loadItinerarios(),it=a.find(x=>x.id===id);if(!it)return;
  if(!confirm(`Eliminar el itinerario «${it.nombre}»? Los libros y su historial permanecerán intactos.`))return;
  it.deletedAt=Date.now();it.updatedAt=it.deletedAt;
  if(saveItinerarios(a)){if(itinerarioAbierto===id)itinerarioAbierto=null;renderItinerarios();showToast('Itinerario eliminado; libros conservados');}
}
function itinerarioAgregar(id){
  const select=document.getElementById('itin-pick-'+id);
  const bookId=select?.value;const book=itinerarioBook(bookId);if(!book){showToast('Selecciona un libro del catálogo');return;}
  const a=loadItinerarios(),it=a.find(x=>x.id===id);if(!it||!itinerarioMutable(it))return;
  it.libros=Array.isArray(it.libros)?it.libros:[];
  if(it.libros.some(x=>String(x.libroId)===String(bookId))){showToast('Ese libro ya pertenece al itinerario');return;}
  it.libros.push({libroId:bookId});it.updatedAt=Date.now();
  if(saveItinerarios(a)){renderItinerarios();showToast('Libro añadido al itinerario');}
}
function itinerarioModificarLibro(id,bookId,field,value){
  const a=loadItinerarios(),it=a.find(x=>x.id===id),item=it?.libros?.find(x=>String(x.libroId)===String(bookId));if(!item||!itinerarioMutable(it))return;
  if(field==='anio')value=value?Number(value):null;
  if(field==='trimestre'||field==='mes')value=value?Number(value):null;
  if(field==='anio'&&value!==null&&(!Number.isInteger(value)||value<1900||value>2200)){showToast('Año inválido');renderItinerarios();return;}
  item[field]=value;it.updatedAt=Date.now();saveItinerarios(a);
  // No re-render al cambiar un selector: conservar el foco del usuario.
  const status=document.getElementById('itin-status-'+id);if(status)status.textContent='Cambios guardados';
}
function itinerarioMoverLibro(id,bookId,direction){
  const a=loadItinerarios(),it=a.find(x=>x.id===id);if(!it)return;
  if(!itinerarioMutable(it))return;
  const i=it.libros.findIndex(x=>String(x.libroId)===String(bookId)),j=i+direction;
  if(i<0||j<0||j>=it.libros.length)return;
  [it.libros[i],it.libros[j]]=[it.libros[j],it.libros[i]];it.updatedAt=Date.now();if(saveItinerarios(a))renderItinerarios();
}
function itinerarioQuitarLibro(id,bookId){
  const a=loadItinerarios(),it=a.find(x=>x.id===id);if(!it||!itinerarioMutable(it))return;
  it.libros=(it.libros||[]).filter(x=>String(x.libroId)!==String(bookId));it.updatedAt=Date.now();if(saveItinerarios(a))renderItinerarios();
}
function itinerarioTrasladarPendientes(id,fromYear){
  const a=loadItinerarios(),it=a.find(x=>x.id===id);if(!it)return;
  if(!itinerarioMutable(it))return;
  const target=Number(fromYear)+1;let moved=0;
  for(const item of it.libros||[]){
    const b=itinerarioBook(item.libroId);
    if(b?.estado==='leido')continue;
    if(Number(item.anio)===Number(fromYear)){
      item.anio=target;item.trimestre=null;item.mes=null;moved++;
    }
  }
  if(!moved){showToast('No hay libros pendientes planificados en ese año');return;}
  it.updatedAt=Date.now();if(saveItinerarios(a)){renderItinerarios();showToast(`${moved} libro(s) trasladados a ${target}`);}
}
function itinerarioPlanAnualRuta(it,year){
  const yr=Number(year),seen=new Set(),selected=[];
  for(const row of it.libros||[]){
    // Todos los libros del itinerario cuentan como insumos; no hay calendario por libro.
    const b=itinerarioBook(row.libroId);
    if(b&&!seen.has(String(b.id))){seen.add(String(b.id));selected.push(b);}
  }
  return {books:selected.length,pages:selected.reduce((sum,b)=>sum+(Number(b.paginas)>0?Number(b.paginas):0),0),unknown:selected.filter(b=>!(Number(b.paginas)>0)).length};
}
function itinerarioSelectOptions(it,filter=''){
  const used=new Set((it.libros||[]).map(x=>String(x.libroId)));
  const allBooks=(db.entries||[]).filter(b=>b.type==='libro'&&!used.has(String(b.id)));
  const query=String(filter||'').trim().toLocaleLowerCase('es');
  const books=allBooks.filter(b=>!query||`${b.titulo||''} ${b.autor||''}`.toLocaleLowerCase('es').includes(query))
    .sort((a,b)=>String(a.titulo||'').localeCompare(String(b.titulo||''),'es')).slice(0,100);
  return `<option value="">${query?`${allBooks.length} en catálogo · ${books.length} coincidencias (máx. 100)`:`Buscar o seleccionar entre ${allBooks.length} libros (primeros 100)`}</option>`+books.map(b=>`<option value="${itinerarioEsc(b.id)}">${itinerarioEsc(b.titulo||'Sin título')} — ${itinerarioEsc(b.autor||'Autor pendiente')}</option>`).join('');
}
function itinerarioFiltrarLibros(id,query){
  const it=loadItinerarios().find(x=>x.id===id);
  const el=document.getElementById('itin-pick-'+id);
  if(!it||!el)return;
  el.innerHTML=itinerarioSelectOptions(it,query);
}
function itinerarioAbrirFicha(bookId){
  const book=itinerarioBook(bookId);
  if(!book){showToast('La ficha del libro no está disponible');return;}
  if(typeof showDetail==='function')showDetail(book.id);
}
function itinerarioToggleAdmin(id){
  itinerarioAdminAbierto=itinerarioAdminAbierto===id?null:id;
  const el=document.getElementById('itin-admin-'+id);
  if(!el)return;
  el.hidden=itinerarioAdminAbierto!==id;
  const btn=document.getElementById('itin-admin-button-'+id);
  if(btn)btn.setAttribute('aria-expanded',String(!el.hidden));
}
function itinerarioDetalle(it){
  const m=itinerarioMetrics(it),links=itinerarioBooks(it),uniqueId=itinerarioEsc(it.id);
  const yr=Number(itinerarioAnioVista),plan=itinerarioPlanAnualRuta(it,yr),annual=itinerarioAnual(yr);
  const readonly=itinerarioEstado(it)!=='activo';
  const identity=itinerarioIdentidad(it);
  const fmt=n=>Number(n||0).toLocaleString('es-CL');
  const rows=links.map((l,i)=>{
    const b=l.book,missing=!b,pages=Number(b?.paginas),p=b?itinerarioPageProgress(b):0;
    const state=missing?'sin-vincular':b.estado==='leido'?'leido':b.estado==='leyendo'?'leyendo':b.estado==='abandonado'?'abandonado':'pendiente';
    const status={leido:'Leído',leyendo:'En curso',abandonado:'Abandonado',pendiente:'Pendiente','sin-vincular':'Sin vincular'}[state];
    const symbol={leido:'✓',leyendo:'◐',abandonado:'×',pendiente:String(i+1),'sin-vincular':'!'}[state];
    const pct=pages>0?Math.min(100,Math.round(100*p/pages)):null;
    const rest=pages>0?Math.max(0,pages-p):null;
    return `<div class="itin-metro-stop itin-metro-${state}">
      <div class="itin-metro-track"><span class="itin-metro-node" aria-label="Estación ${i+1}, ${status}">${symbol}</span></div>
      <div class="itin-metro-book">
        <button type="button" class="itin-metro-book-link" ${missing?'disabled':`onclick="itinerarioAbrirFicha('${itinerarioEsc(l.libroId)}')"`}><strong>${itinerarioEsc(b?.titulo||'Ficha bibliográfica no encontrada')}</strong><span class="itin-metro-book-arrow">${missing?'':'↗'}</span></button>
        <div class="itin-metro-author">${itinerarioEsc(b?.autor||'Autor no registrado')}</div>
        <div class="itin-metro-meta"><span class="itin-metro-state">${status}</span><span>${pages>0?`${fmt(p)} / ${fmt(pages)} págs. · ${fmt(rest)} pendientes`:'Extensión no registrada'}</span>${pct!==null?`<strong>${pct}%</strong>`:''}</div>
        ${pct!==null?`<div class="itin-metro-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Progreso del libro"><span style="width:${pct}%"></span></div>`:''}
        ${missing?'':`<div class="itin-metro-compact-actions">${pages>0?'':`<button type="button" onclick="itinerarioAbrirPaginas('${itinerarioEsc(l.libroId)}')">Registrar páginas</button>`}${readonly?'':`<button type="button" onclick="itinerarioMoverLibro('${uniqueId}','${itinerarioEsc(l.libroId)}',-1)" ${i===0?'disabled':''} aria-label="Mover libro arriba">↑</button><button type="button" onclick="itinerarioMoverLibro('${uniqueId}','${itinerarioEsc(l.libroId)}',1)" ${i===links.length-1?'disabled':''} aria-label="Mover libro abajo">↓</button>`}</div>`}
      </div>
    </div>`;
  }).join('');
  const adminRows=links.map(l=>{const b=l.book;return `<div class="itin-metro-admin-row"><span>${itinerarioEsc(b?.titulo||'Ficha sin vincular')}</span>${b?`<label>Disponibilidad <select class="input" onchange="itinerarioCambiarDisponibilidad('${itinerarioEsc(l.libroId)}',this.value)">${[['sin_especificar','Sin especificar'],['fisico','Físico'],['digital','PDF / EPUB'],['por_adquirir','Por adquirir']].map(([v,t])=>`<option value="${v}" ${itinerarioDisponibilidad(b)===v?'selected':''}>${t}</option>`).join('')}</select></label>`:''}${readonly?'':`<button class="btn btn-secondary btn-sm" onclick="itinerarioQuitarLibro('${uniqueId}','${itinerarioEsc(l.libroId)}')">Quitar</button>`}</div>`}).join('');
  return `<section class="itin-metro-detail" style="--itin-color:${identity.color}">
    <header class="itin-metro-heading"><span class="itin-metro-label">RECORRIDO · ${yr}</span><h3>${itinerarioEsc(it.nombre)}</h3><p>${fmt(m.leidos)} de ${fmt(m.total)} libros terminados · ${fmt(m.paginasRestantes)} páginas pendientes conocidas</p><div class="itin-metro-summary"><span>${m.pctPaginas===null?'Avance de páginas sin determinar':`${m.pctPaginas}% de avance por páginas`}</span><span>${fmt(m.leyendo)} en curso</span><span>${fmt(m.pendientes)} pendientes</span></div></header>
    <div class="itin-metro-line">${rows||'<p class="itinerario-muted">Aún no hay estaciones. Agrega libros desde Administrar.</p>'}</div>
    ${m.sinPaginas||m.missing?`<p class="itinerario-warning">Estimación incompleta: ${m.sinPaginas} libros sin extensión, ${m.missing} referencias sin ficha.</p>`:''}
    <div class="itin-metro-admin-wrap"><button type="button" class="itin-metro-admin-toggle" id="itin-admin-button-${uniqueId}" aria-expanded="${itinerarioAdminAbierto===it.id}" onclick="itinerarioToggleAdmin('${uniqueId}')">Administrar libros y disponibilidad <span>⌄</span></button>
    <div class="itin-metro-admin-panel" id="itin-admin-${uniqueId}" ${itinerarioAdminAbierto===it.id?'':'hidden'}><div class="itinerario-status">Primera lectura: ${m.inicioLectura||'sin fecha'} · Último avance: ${m.ultimoAvance||'sin fecha'}</div>${adminRows}
    ${readonly?'':`<div class="itinerario-book-picker"><label>Buscar título o autor<input class="input" type="search" placeholder="Filtrar el catálogo" oninput="itinerarioFiltrarLibros('${uniqueId}',this.value)"></label><label>Agregar libro<select class="input" id="itin-pick-${uniqueId}">${itinerarioSelectOptions(it)}</select></label><button class="btn btn-secondary btn-sm" onclick="itinerarioAgregar('${uniqueId}')">+ Agregar</button><button class="btn btn-secondary btn-sm" onclick="openAddModal();showToast('Crea la ficha en Biblioteca y luego vuelve a vincularla')">+ Crear ficha</button></div>`}
    ${readonly?'':`<div class="itinerario-transfer-block"><strong>Traslado manual entre años</strong><div class="itinerario-transfer-controls"><select class="input" id="itin-transfer-book-${uniqueId}" aria-label="Libro para trasladar"><option value="">Seleccionar libro pendiente</option>${links.filter(l=>l.book&&l.book.estado!=='leido').map(l=>`<option value="${itinerarioEsc(l.libroId)}">${itinerarioEsc(l.book.titulo)}</option>`).join('')}</select><select class="input" id="itin-transfer-dest-${uniqueId}" aria-label="Itinerario de destino"><option value="">Elegir itinerario futuro</option>${loadItinerarios().filter(x=>!x.deletedAt&&itinerarioEstado(x)==='activo'&&x.id!==it.id&&Number(x.anioAporte)>Number(it.anioAporte||0)).map(x=>`<option value="${itinerarioEsc(x.id)}">${itinerarioEsc(x.nombre)} · ${x.anioAporte}</option>`).join('')}</select><button class="btn btn-secondary btn-sm" onclick="itinerarioTrasladarLibro('${uniqueId}',document.getElementById('itin-transfer-book-${uniqueId}').value,document.getElementById('itin-transfer-dest-${uniqueId}').value)">Trasladar</button></div><small>El libro mantiene su ficha y su historial.</small></div>`}
    <div id="itin-status-${uniqueId}" class="itinerario-status"></div></div></div>
  </section>`;
}
function renderItinerarios(){
  const list=document.getElementById('itinerarios-list'),summary=document.getElementById('itinerarios-resumen');if(!list||!summary)return;
  const a=loadItinerarios(),showArchived=document.getElementById('itinerarios-archivo')?.checked||false;
  const yearField=document.getElementById('itinerarios-vista-year');if(yearField&&Number(yearField.value)!==itinerarioAnioVista)yearField.value=String(itinerarioAnioVista);
  const y=Number(itinerarioAnioVista),annual=itinerarioAnual(y);
  const fmt=n=>Number(n||0).toLocaleString('es-CL');
  const routes=a.filter(it=>!it.deletedAt&&Number(it.anioAporte)===y&&(showArchived||!it.archivado));
  const days=annual.diasRestantes;
  const rail=routes.map(it=>({it,color:itinerarioIdentidad(it).color,pages:(it.libros||[]).reduce((acc,l)=>{const b=itinerarioBook(l.libroId);return acc+(b&&Number(b.paginas)>0?itinerarioPendientesLibro(b,y):0);},0)}));
  // Una misma ficha puede tener dos colores en la representación, pero cuenta una vez en los totales.
  const sumRails=rail.reduce((n,x)=>n+x.pages,0);
  summary.innerHTML=`<section class="itin-hero"><div class="itin-eyebrow">LUMEN · PLAN LECTOR ${y}</div><div class="itin-hero-title"><h2>Itinerarios de lectura</h2><button type="button" class="itin-configure-meta" onclick="openDesafioModal(itinerarioAnioVista)" aria-label="Configurar metas del año seleccionado">Configurar metas ${y}</button></div><div class="itin-hero-kpis">${[['Meta de libros',annual.metaLibros||'—'],['Meta de páginas',annual.metaPaginas?fmt(annual.metaPaginas):'—'],['Itinerarios',annual.rutas],['Libros planificados',annual.libros]].map(([l,v])=>`<div><strong>${v}</strong><span>${l}</span></div>`).join('')}</div></section>
    <section class="itin-budget"><div class="itin-budget-head"><h3>Viabilidad del año</h3><span>${days?`${days} días disponibles`:'Año finalizado'}</span></div><div class="itin-budget-numbers"><div><strong>${fmt(annual.paginasPendientes)}</strong><span>Páginas pendientes conocidas</span></div><div><strong>${annual.paginasDia===null?'—':annual.paginasDia.toLocaleString('es-CL',{maximumFractionDigits:1})}</strong><span>Páginas necesarias por día</span></div><div><strong>${annual.paginasSemana===null?'—':annual.paginasSemana.toLocaleString('es-CL',{maximumFractionDigits:0})}</strong><span>Páginas necesarias por semana</span></div></div>
    <div class="itin-budget-bar" role="img" aria-label="Distribución orientativa por itinerario, puede incluir libros compartidos">${annual.metaPaginas?rail.map(r=>`<span style="width:${Math.min(100,r.pages/Math.max(annual.metaPaginas,sumRails)*100)}%;background:${r.color}"></span>`).join(''):''}</div>
    <div class="itin-budget-foot"><span>${fmt(annual.totalPages)} páginas leídas en ${y} · ${annual.totalFinished} libros terminados</span><strong class="${annual.margen!==null&&annual.margen<0?'itinerario-warning':''}">${annual.margen===null?'Meta de páginas sin configurar':annual.margen<0?`${fmt(-annual.margen)} páginas sobre la meta`:`${fmt(annual.margen)} páginas de capacidad estimada disponibles`}</strong></div>
    ${annual.sinPaginas||annual.missingReferences?`<p class="itinerario-warning">Estimación incompleta: ${annual.sinPaginas} libros sin extensión y ${annual.missingReferences} referencias sin ficha.</p>`:''}
    ${sumRails>annual.paginasPendientes?'<p class="itinerario-muted">La franja por colores puede mostrar libros compartidos en varias líneas. El total anual deduplica esas fichas.</p>':''}
    <p class="itinerario-muted">Libros únicos del año: ${annual.libros}. Planificación dinámica basada en páginas pendientes y días restantes. Las lecturas fuera de itinerarios también aportan a la meta anual.</p></section>`;
  list.innerHTML=routes.length?routes.map(it=>{
    const m=itinerarioMetrics(it),open=itinerarioAbierto===it.id,status=itinerarioEstado(it),identity=itinerarioIdentidad(it);
    const id=itinerarioEsc(it.id),color=identity.color,code=itinerarioEsc(identity.codigo),icon=itinerarioIconSvg(identity.icon);
    const group=it.serieId||it.id,members=a.filter(x=>!x.deletedAt&&(x.id===group||x.serieId===group)).sort((x,y)=>(Number(x.parte)||1)-(Number(y.parte)||1));
    const hasNext=a.some(x=>!x.deletedAt&&x.anteriorId===it.id);
    const menu=itinerarioMenuAbierto===it.id;
    const option=(label,action)=>`<button type="button" role="menuitem" onclick="itinerarioMenuAbierto=null;${action}">${label}</button>`;
    const controls=`${status==='activo'?option('Editar nombre, año y estilo',`itinerarioEditor('${id}')`):''}
      ${option('Administrar libros',`itinerarioIrAdministrar('${id}')`)}
      ${option(it.archivado?'Desarchivar':'Archivar',`itinerarioArchivar('${id}')`)}
      ${status==='activo'?option('Cerrar itinerario',`itinerarioCambiarEstado('${id}','cerrado')`):option('Reabrir itinerario',`itinerarioCambiarEstado('${id}','activo')`)}
      ${status==='activo'&&m.total&&m.leidos===m.total&&!m.missing?option('Marcar completado',`itinerarioCambiarEstado('${id}','completado')`):''}
      ${status!=='activo'&&!hasNext?option('Continuar temática',`itinerarioContinuar('${id}')`):''}
      ${option('Eliminar itinerario',`itinerarioEliminar('${id}')`)}`;
    const stops=(it.libros||[]).slice(0,12).map(l=>{const b=itinerarioBook(l.libroId);return `<i class="${b?.estado==='leido'?'done':b?.estado==='leyendo'?'reading':b?.estado==='abandonado'?'abandoned':''}" title="${itinerarioEsc(b?.titulo||'Sin vincular')}"></i>`;}).join('');
    return `<article class="itinerario-card itin-sandwich" style="--itin-color:${color}">
      <div class="itin-card-top"><button class="itin-card-open" onclick="itinerarioAbrir('${id}')" aria-expanded="${open}" type="button"><span class="itin-card-icon">${icon}</span><span class="itin-card-name"><strong>${itinerarioEsc(it.nombre)}</strong><small>${y} · ${status==='activo'?'Activo':status==='completado'?'Completado':'Cerrado'}${it.archivado?' · Archivado':''}</small></span></button>
      <div class="itin-card-menu-wrap"><button type="button" class="itin-card-dots" onclick="itinerarioToggleMenu('${id}')" aria-label="Administrar ${itinerarioEsc(it.nombre)}" aria-expanded="${menu}" title="Opciones">⋯</button>${menu?`<div class="itin-menu" role="menu">${controls}</div>`:''}</div></div>
      <button class="itin-card-content" type="button" onclick="itinerarioAbrir('${id}')" aria-label="${open?'Cerrar':'Abrir'} libros de ${itinerarioEsc(it.nombre)}"><div class="itin-card-stats"><span><b>${m.leidos} / ${m.total}</b> libros</span><span><b>${fmt(m.paginasLeidas)} / ${fmt(m.paginasTotales)}</b> págs.</span><span><b>${fmt(m.paginasRestantes)}</b> pendientes</span><strong>${m.pctPaginas===null?'—':m.pctPaginas+'%'}</strong></div><div class="itin-card-progress"><span style="width:${m.pctPaginas??0}%"></span></div><div class="itin-card-bottom"><span class="itin-rail">${stops||'<i></i>'}</span><b>${code}</b>${m.sinPaginas||m.missing?`<small>Datos incompletos: ${m.sinPaginas+m.missing}</small>`:''}</div></button>
      ${members.length>1?`<div class="itin-family">Continuación temática: ${members.map(x=>`<a href="#" onclick="itinerarioAbrir('${itinerarioEsc(x.id)}');return false">${itinerarioEsc(x.nombre)}</a>`).join(' · ')}</div>`:''}
      ${open?`<div class="itin-card-detail">${itinerarioDetalle(it)}</div>`:''}</article>`;
  }).join(''):'<div class="itinerario-card"><p>No hay itinerarios asociados a este año. Crea uno o asigna un año a un itinerario existente.</p></div>';
  const unassigned=a.filter(it=>!it.deletedAt&&(it.anioAporte===null||it.anioAporte===undefined||it.anioAporte==='')&&(showArchived||!it.archivado));
  if(unassigned.length)list.innerHTML+=`<section class="itin-unassigned"><h3>Itinerarios sin año asignado</h3><p>Se mantienen sin alterar. Asigna un año para incorporarlos al plan y a sus indicadores.</p>${unassigned.map(it=>`<div class="itin-unassigned-row"><span>${itinerarioEsc(it.nombre)}</span><input class="input" type="number" min="1900" max="2200" placeholder="Año" aria-label="Año de ${itinerarioEsc(it.nombre)}" id="itin-assign-${itinerarioEsc(it.id)}"><button class="btn btn-secondary btn-sm" onclick="itinerarioAsignarAnio('${itinerarioEsc(it.id)}',document.getElementById('itin-assign-${itinerarioEsc(it.id)}').value)">Asignar año</button><button class="btn btn-secondary btn-sm" onclick="itinerarioEditor('${itinerarioEsc(it.id)}')">Editar</button></div>`).join('')}</section>`;
  if(itinerarioEditando){const current=a.find(x=>x.id===itinerarioEditando);renderItinerarioForm(current||null);}
}
function gotoItinerarios(){
  document.querySelectorAll('.screen').forEach(x=>x.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(x=>x.classList.remove('active'));
  document.getElementById('screen-itinerarios')?.classList.add('active');
  document.getElementById('nav-year')?.classList.add('active');
  currentScreen='itinerarios';
  if(typeof currentYear!=='undefined' && Number.isInteger(Number(currentYear)))itinerarioAnioVista=Number(currentYear);
  renderItinerarios();
}
