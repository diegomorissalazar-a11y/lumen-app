// LUMEN v234 — Itinerarios continuos, disponibilidad, capacidad y páginas.
'use strict';
let itinerarioEditando = null;
let itinerarioAbierto = null;
let itinerarioBuscarLibro = '';
let itinerarioAnioVista = new Date().getFullYear();
function itinerarioCambiarAnio(value){
  const y=Number(value);if(!Number.isInteger(y)||y<1900||y>2200){showToast('Año inválido');return;}
  itinerarioAnioVista=y;renderItinerarios();
}
const LUMEN_ITINERARIOS_SUGERIDOS = [
  'Mitología y pensamiento mítico', 'Historia universal y Eurasia',
  'Novela y cuento en español', 'Clásicos universales',
  'Literatura policial y norteamericana', 'Poesía chilena y memoria literaria'
];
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
  const nuevo={id:itinerarioId(),nombre:base+' — Parte '+part,serieId:root,anteriorId:it.id,parte:part,libros:[],archivado:false,estadoRuta:'activo',createdAt:Date.now(),updatedAt:Date.now()};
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
  const yearNum=Number(year), routes=loadItinerarios().filter(r=>!r.deletedAt&&Number(r.anioAporte)===yearNum);
  const ids=new Set();
  routes.forEach(r=>(r.libros||[]).forEach(l=>{
    ids.add(String(l.libroId));
  }));
  let pagesPlanned=0,unknown=0,finished=0,remaining=0;
  ids.forEach(id=>{const b=itinerarioBook(id);if(!b)return;
    if(Number(b.paginas)>0){pagesPlanned+=Number(b.paginas);remaining+=Math.max(0,Number(b.paginas)-itinerarioPageProgress(b));}else unknown++;
    if(b.estado==='leido'&&Number(b.anio)===yearNum)finished++;
  });
  const challenge=typeof loadDesafios==='function'?loadDesafios()[yearNum]:null;
  // La lectura total anual proviene de la biblioteca/historial global: no sumar rutas.
  const totalPages=typeof paginasRegistradasEnAnio==='function'?paginasRegistradasEnAnio(yearNum):0;
  const totalFinished=typeof librosLeidosEnAnio==='function'?librosLeidosEnAnio(yearNum):0;
  return {rutas:routes.length,libros:ids.size,paginasPlanificadas:pagesPlanned,sinPaginas:unknown,
    terminadosEnRutas:finished,paginasPendientes:remaining,totalPages,totalFinished,metaLibros:Number(challenge?.meta)||0,metaPaginas:Number(challenge?.metaPaginas)||0};
}
function itinerarioPlantillas(){
  const a=loadItinerarios(),existing=new Set(a.filter(x=>!x.deletedAt).map(x=>String(x.nombre||'').trim().toLocaleLowerCase('es')));
  const now=Date.now();let created=0;
  LUMEN_ITINERARIOS_SUGERIDOS.forEach(nombre=>{if(existing.has(nombre.toLocaleLowerCase('es')))return;
    a.push({id:itinerarioId(),nombre,archivado:false,libros:[],createdAt:now,updatedAt:now});created++;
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
  </div>
  <div class="itinerario-muted itinerario-created">Fecha de creación: ${itinerarioFechaCreacion(it)}</div>
  <div class="itinerario-actions"><button class="btn btn-primary btn-sm" onclick="itinerarioGuardar()">Guardar</button><button class="btn btn-secondary btn-sm" onclick="itinerarioCancelar()">Cancelar</button></div></div>`;
  host.scrollIntoView({behavior:'smooth',block:'nearest'});
}
function itinerarioGuardar(){
  const nombre=document.getElementById('itin-name')?.value.trim();
  if(!nombre){showToast('Indica un nombre');return;}
  const a=loadItinerarios(),idx=a.findIndex(x=>x.id===itinerarioEditando),old=idx>=0?a[idx]:null;
  // Preservar campos antiguos como metadatos compatibles, sin mostrarlos ni usarlos para planificar.
  const next={...old,id:old?.id||itinerarioId(),nombre,archivado:old?.archivado||false,
    libros:old?.libros||[],createdAt:old?.createdAt||Date.now(),updatedAt:Date.now()};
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
function itinerarioDetalle(it){
  const m=itinerarioMetrics(it),links=itinerarioBooks(it),uniqueId=itinerarioEsc(it.id);
  const yr=Number(itinerarioAnioVista), plan=itinerarioPlanAnualRuta(it,yr);
  const annual=itinerarioAnual(yr);
  const weight=annual.metaPaginas?Math.round(100*plan.pages/annual.metaPaginas):null;
  const readonly=itinerarioEstado(it)!=='activo';
  const rows=links.map((l,i)=>{
    const b=l.book,missing=!b,pages=Number(b?.paginas),p=itinerarioPageProgress(b);
    return `<div class="itinerario-book-row"><div class="itinerario-book-head"><div><div class="itinerario-book-name">${i+1}. ${itinerarioEsc(b?.titulo||'Ficha no encontrada')}</div><div class="itinerario-book-meta">${itinerarioEsc(b?.autor||'')}${missing?' · Falta ficha':` · ${b.estado==='leido'?'Leído':b.estado==='leyendo'?'En curso':b.estado==='abandonado'?'Abandonado':'Pendiente'} · ${pages>0?`${p} / ${pages} págs.`:'Páginas sin registrar'}`}</div></div>
    ${pages>0?'':!missing?`<button class="btn btn-secondary btn-sm itinerario-mini" onclick="itinerarioAbrirPaginas('${itinerarioEsc(l.libroId)}')">Completar páginas</button>`:''}
    ${missing?'':`<label class="itinerario-availability-label">Disponibilidad <select class="input" onchange="itinerarioCambiarDisponibilidad('${itinerarioEsc(l.libroId)}',this.value)">
      ${[['sin_especificar','Sin especificar'],['fisico','Físico'],['digital','PDF / EPUB'],['por_adquirir','Por adquirir']].map(([v,t])=>`<option value="${v}" ${itinerarioDisponibilidad(b)===v?'selected':''}>${t}</option>`).join('')}</select></label>`}
    ${readonly?'':`<div class="itinerario-actions" style="margin:0"><button class="btn btn-secondary btn-sm itinerario-mini" onclick="itinerarioMoverLibro('${uniqueId}','${itinerarioEsc(l.libroId)}',-1)" ${i===0?'disabled':''} title="Subir">↑</button><button class="btn btn-secondary btn-sm itinerario-mini" onclick="itinerarioMoverLibro('${uniqueId}','${itinerarioEsc(l.libroId)}',1)" ${i===links.length-1?'disabled':''} title="Bajar">↓</button><button class="btn btn-secondary btn-sm itinerario-mini" onclick="itinerarioQuitarLibro('${uniqueId}','${itinerarioEsc(l.libroId)}')" title="Quitar solo de este itinerario">Quitar</button></div>`}</div>`;
  }).join('');
  return `<div class="itinerario-metrics">
    ${[['Libros',m.total],['Pendientes',m.pendientes],['En curso',m.leyendo],['Terminados',m.leidos],['Páginas conocidas',m.paginasTotales],['Páginas leídas',m.paginasLeidas],['Páginas restantes',m.paginasRestantes],['En inventario',m.disponibles],['Digital',m.digitales],['Por adquirir',m.porAdquirir],['Sin especificar',m.sinDisponibilidad]].map(([label,n])=>`<div class="itinerario-metric"><b>${Number(n).toLocaleString('es-CL')}</b><span>${label}</span></div>`).join('')}
  </div><div class="itinerario-muted">Avance: ${m.pctLibros}% por libros · ${m.pctPaginas===null?'Sin extensión conocida':m.pctPaginas+'% por páginas'}${m.sinPaginas?` · ${m.sinPaginas} ficha(s) sin páginas`:''}${m.missing?` · ${m.missing} referencia(s) sin ficha`:''}</div>
  <div class="itinerario-status">Primera lectura registrada: ${m.inicioLectura||'sin fecha'} · Último avance: ${m.ultimoAvance||'sin fecha'}</div>
  <div class="itinerario-progress"><div style="width:${Math.min(100,m.pctLibros)}%"></div></div>
  <div class="itinerario-annual">Libros del itinerario: ${plan.books} · ${plan.pages.toLocaleString('es-CL')} páginas conocidas${plan.unknown?` · ${plan.unknown} sin extensión`:''}${weight!==null?` · equivalen al ${weight}% de la meta anual de páginas`:''}.</div>
  ${rows||'<p class="itinerario-muted">No hay libros asignados. Puedes añadir una ficha del catálogo.</p>'}
  ${readonly?'':`<div class="itinerario-book-picker"><label>Buscar título o autor<input class="input" type="search" placeholder="Escribe para filtrar el catálogo" oninput="itinerarioFiltrarLibros('${uniqueId}',this.value)"></label><label>Agregar libro del catálogo<select class="input" id="itin-pick-${uniqueId}">${itinerarioSelectOptions(it)}</select></label>
  <button class="btn btn-secondary btn-sm" style="width:auto;" onclick="itinerarioAgregar('${uniqueId}')">+ Agregar</button>
  <button class="btn btn-secondary btn-sm" style="width:auto;" onclick="openAddModal();showToast('Crea la ficha en Biblioteca y luego vuelve a vincularla')">+ Crear ficha</button></div>
  `}
  <div id="itin-status-${uniqueId}" class="itinerario-status"></div>`;
}
function renderItinerarios(){
  const list=document.getElementById('itinerarios-list'),summary=document.getElementById('itinerarios-resumen');if(!list||!summary)return;
  const a=loadItinerarios(),showArchived=document.getElementById('itinerarios-archivo')?.checked||false;
  const yearField=document.getElementById('itinerarios-vista-year');if(yearField && Number(yearField.value)!==itinerarioAnioVista)yearField.value=String(itinerarioAnioVista);
  const y=Number(itinerarioAnioVista),annual=itinerarioAnual(y);
  const pct=annual.metaPaginas?Math.round(100*annual.paginasPlanificadas/annual.metaPaginas):null;
  const global=itinerarioGlobalKpis(a);
  const cargaAnual=annual.totalPages+annual.paginasPendientes;
  const free=annual.metaPaginas?annual.metaPaginas-cargaAnual:null;
  summary.innerHTML=`<div class="itinerario-top-kpis"><div class="itinerario-stat-card"><strong>${global.books.toLocaleString('es-CL')}</strong><span>Libros únicos · todos los itinerarios</span></div><div class="itinerario-stat-card"><strong>${global.pages.toLocaleString('es-CL')}</strong><span>Páginas totales conocidas</span>${global.missing?`<small>${global.missing} libros sin páginas</small>`:''}</div></div>
  <div class="itinerario-annual"><b>Capacidad lectora ${y}</b> · ${annual.rutas} itinerarios asignados · ${annual.libros} libros únicos · ${annual.paginasPlanificadas.toLocaleString('es-CL')} páginas completas de libros vinculados.
  <div>Por leer en esas rutas: <b>${annual.paginasPendientes.toLocaleString('es-CL')}</b> páginas. Compromiso total (ya leídas en el año + pendientes en rutas): <b>${cargaAnual.toLocaleString('es-CL')}</b> páginas${annual.sinPaginas?` · ${annual.sinPaginas} sin extensión` :''}. Capacidad anual: ${annual.metaPaginas?annual.metaPaginas.toLocaleString('es-CL'):'sin meta configurada'} páginas.</div>
  ${free===null?'<div>Configura la meta anual de páginas en el Desafío lector para comparar la capacidad.</div>':`<div class="${free<0?'itinerario-warning':''}">${free<0?'Capacidad prevista excedida por '+Math.abs(free).toLocaleString('es-CL')+' páginas':free.toLocaleString('es-CL')+' páginas de capacidad estimada disponibles.'}</div>`}
  <div>Lectura efectiva en ${y}: ${annual.totalFinished} / ${annual.metaLibros||'—'} libros terminados · ${annual.totalPages.toLocaleString('es-CL')} / ${annual.metaPaginas?annual.metaPaginas.toLocaleString('es-CL'):'—'} páginas registradas.</div>
  <div class="itinerario-muted">Asigna cada parte a un año desde su tarjeta. El cálculo elimina duplicaciones entre rutas y considera las páginas ya registradas en el año, también fuera de los itinerarios. Una extensión desconocida impide considerar completa la estimación.</div></div>`;
  const visible=a.filter(it=>!it.deletedAt&&(showArchived||!it.archivado));
  list.innerHTML=visible.length?visible.map(it=>{
    const m=itinerarioMetrics(it),open=itinerarioAbierto===it.id,status=itinerarioEstado(it);
    const group=it.serieId||it.id;
    const members=a.filter(x=>!x.deletedAt&&(x.id===group||x.serieId===group)).sort((x,y)=>(Number(x.parte)||1)-(Number(y.parte)||1));
    const groupStats=itinerarioGlobalKpis(members);
    const hasNext=a.some(x=>!x.deletedAt&&x.anteriorId===it.id);
    return `<article class="itinerario-card"><div class="itinerario-book-head"><h3>${itinerarioEsc(it.nombre)} ${it.archivado?'<span class="itinerario-muted">(Archivado)</span>':''}</h3><span class="itinerario-muted">Creado: ${itinerarioFechaCreacion(it)} · ${status==='activo'?'Activo':status==='completado'?'Completado':'Cerrado'}${it.fechaCierre?' · '+itinerarioFechaCreacion({createdAt:it.fechaCierre}):''}</span></div>
    <p>${m.leidos} / ${m.total} libros leídos · ${m.paginasLeidas} / ${m.paginasTotales} páginas conocidas</p>
    <div class="itinerario-progress"><div style="width:${m.pctLibros}%"></div></div>
    ${members.length>1?`<div class="itinerario-series"><b>Serie continua:</b> ${members.map(x=>`<a href="#" onclick="itinerarioAbrir('${itinerarioEsc(x.id)}');return false">${itinerarioEsc(x.nombre)}</a>`).join(' · ')}<br>${groupStats.books} libros únicos · ${groupStats.pages.toLocaleString('es-CL')} páginas conocidas</div>`:''}
    <div class="itinerario-assign-year"><label>Aporte a Mi Año <input class="input" type="number" min="1900" max="2200" placeholder="Sin año asignado" value="${it.anioAporte||''}" onchange="itinerarioAsignarAnio('${itinerarioEsc(it.id)}',this.value)"></label></div>
    <div class="itinerario-actions" style="margin-top:12px;"><button class="btn btn-secondary btn-sm itinerario-mini" onclick="itinerarioAbrir('${itinerarioEsc(it.id)}')">${open?'Ocultar libros':'Ver libros'}</button>${status==='activo'?`<button class="btn btn-secondary btn-sm itinerario-mini" onclick="itinerarioEditor('${itinerarioEsc(it.id)}')">Editar</button>`:''}<button class="btn btn-secondary btn-sm itinerario-mini" onclick="itinerarioArchivar('${itinerarioEsc(it.id)}')">${it.archivado?'Reactivar':'Archivar'}</button><button class="btn btn-secondary btn-sm itinerario-mini" onclick="itinerarioEliminar('${itinerarioEsc(it.id)}')">Eliminar</button></div>
    <div class="itinerario-actions">${status==='activo'?(m.total&&m.leidos===m.total&&!m.missing?`<button class="btn btn-primary btn-sm itinerario-mini" onclick="itinerarioCambiarEstado('${itinerarioEsc(it.id)}','completado')">Marcar completado</button>`:'')+`<button class="btn btn-secondary btn-sm itinerario-mini" onclick="itinerarioCambiarEstado('${itinerarioEsc(it.id)}','cerrado')">Cerrar itinerario</button>`:`<button class="btn btn-secondary btn-sm itinerario-mini" onclick="itinerarioCambiarEstado('${itinerarioEsc(it.id)}','activo')">Reabrir</button>${!hasNext?`<button class="btn btn-primary btn-sm itinerario-mini" onclick="itinerarioContinuar('${itinerarioEsc(it.id)}')">Crear continuación</button>`:''}`}</div>
    ${open?itinerarioDetalle(it):''}</article>`;
  }).join(''):'<div class="itinerario-card"><p>No tienes itinerarios activos. Puedes crear uno o añadir las seis plantillas sugeridas.</p></div>';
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
