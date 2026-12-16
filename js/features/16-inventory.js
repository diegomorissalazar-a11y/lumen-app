// ═══════════════════════════════════
// INVENTARIO FÍSICO — LUMEN v165
// ═══════════════════════════════════
const INVENTORY_KEY = 'lumen_inventory_v1';
const INVENTORY_TOMBSTONES_KEY = 'lumen_inventory_removed_v236';
let inventoryImportPending = [];

function invNorm(value) {
  return String(value || '').trim().toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'').replace(/[“”‘’'"`´]/g,'')
    .replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();
}
function loadInventory() {
  try {
    const data = JSON.parse(localStorage.getItem(INVENTORY_KEY) || '[]');
    return Array.isArray(data) ? data.filter(x=>!inventoryTombstones()[x.inventoryId]) : [];
  } catch(e) { return []; }
}
// IDs retirados: se conservan para que el merge de Firebase no resucite registros.
function inventoryTombstones(){
  try { const data=JSON.parse(localStorage.getItem(INVENTORY_TOMBSTONES_KEY)||'{}');return data&&typeof data==='object'&&!Array.isArray(data)?data:{}; }
  catch(e){return {};}
}
function mergeInventoryTombstones(remote){
  const merged={...inventoryTombstones()};
  Object.entries(remote||{}).forEach(([id,stamp])=>{if(id)merged[id]=Math.max(Number(merged[id]||0),Number(stamp||0));});
  safeLocalSetItem(INVENTORY_TOMBSTONES_KEY,JSON.stringify(merged));
  return merged;
}
function retireInventoryRecords(ids){
  const tomb=inventoryTombstones(),now=Date.now();
  ids.filter(Boolean).forEach(id=>{tomb[id]=now;});
  safeLocalSetItem(INVENTORY_TOMBSTONES_KEY,JSON.stringify(tomb));
}
function saveInventory(items, sync=true) {
  safeLocalSetItem(INVENTORY_KEY, JSON.stringify(items.filter(x=>!inventoryTombstones()[x.inventoryId])));
  if (sync) saveDB();
}
function inventoryKey(item, includeEditorial=true) {
  const base = `${invNorm(item.titulo)}||${invNorm(item.autor)}`;
  return includeEditorial ? `${base}||${invNorm(item.editorial)}` : base;
}
function findBookLink(item) {
  const title = invNorm(item.titulo), author = invNorm(item.autor);
  if (!title) return null;
  return db.entries.find(e => e.type === 'libro' && invNorm(e.titulo) === title && (!author || !invNorm(e.autor) || invNorm(e.autor) === author)) || null;
}
function relinkInventory(save=true) {
  const inv=loadInventory();let changed=false;
  inv.forEach(item=>{
    // Nunca sobrescribir una vinculación manual o previa que siga siendo válida.
    const existing=(db.entries||[]).find(e=>e.id===item.linkedEntryId&&e.type==='libro');
    if(existing||item.manualUnlinked===true)return;
    const book=findBookLink(item);
    const next=book?book.id:'';
    if((item.linkedEntryId||'')!==next){item.linkedEntryId=next;item._updatedAt=Date.now();changed=true;}
  });
  if(changed)saveInventory(inv,save);
  return inv;
}

const _renderLibraryBeforeInventory = window.renderLibrary;
window.renderLibrary = function() {
  if (libFilter === 'inventario') { renderInventory(); return; }
  const search=document.getElementById('lib-search'); if(search) search.placeholder='Buscar en mi biblioteca...';
  return _renderLibraryBeforeInventory();
};

function inventoryBooksUnified(){
  const inv=relinkInventory(false),invByBook=new Map(inv.filter(x=>x.linkedEntryId).map(x=>[x.linkedEntryId,x]));
  const books=db.entries.filter(e=>e.type==='libro'&&(e.enInventario||invByBook.has(e.id)));
  const unlinked=inv.filter(x=>!x.linkedEntryId&&!findBookLink(x));
  return {books,unlinked,inventory:inv};
}

let inventorySortMode = (() => {
  try { return sessionStorage.getItem('lumen_inventory_sort_mode') || 'title'; }
  catch(e) { return 'title'; }
})();
let inventoryContentsEditingId = null;
let inventoryContentsPendingIds = null;

function inventoryAuthorLabel(book){
  if(!book) return '';
  return canonicalNameById('aut',book.autorId||'',book.autor||'') || book.autor || '';
}
function inventorySortComparator(a,b){
  const opts={sensitivity:'base',numeric:true};
  const titleA=String(a?.titulo||''), titleB=String(b?.titulo||'');
  if(inventorySortMode==='added'||inventorySortMode==='acquired'){
    const date = e => inventorySortMode==='acquired' ? (e?.fecha_adquisicion||'') : String(e?._createdAt||e?.createdAt||e?.fecha_registro||e?._updatedAt||'');
    return date(b).localeCompare(date(a)) || titleA.localeCompare(titleB,'es',opts);
  }
  if(inventorySortMode==='author'){
    const authorA=String(a?.autorCanonico||inventoryAuthorLabel(a)||a?.autor||'');
    const authorB=String(b?.autorCanonico||inventoryAuthorLabel(b)||b?.autor||'');
    const byAuthor=authorA.localeCompare(authorB,'es',opts);
    if(byAuthor) return byAuthor;
  }
  return titleA.localeCompare(titleB,'es',opts) || String(a?.id||a?.inventoryId||'').localeCompare(String(b?.id||b?.inventoryId||''),'es',opts);
}
function setInventorySortMode(mode){
  inventorySortMode = ['author','added','acquired'].includes(mode) ? mode : 'title';
  try { sessionStorage.setItem('lumen_inventory_sort_mode',inventorySortMode); } catch(e){}
  renderInventory();
}

function inventoryContainedWorks(book){
  const ids=Array.isArray(book?.containedWorkIds)?book.containedWorkIds.filter(Boolean):[];
  return ids.map(id=>(db.entries||[]).find(e=>e.id===id&&e.type==='libro')).filter(Boolean);
}
function inventoryContainerState(book){
  const works=inventoryContainedWorks(book);
  if(!works.length) return {isContainer:false,total:0,read:0,complete:false,partial:false};
  const read=works.filter(w=>w.estado==='leido').length;
  return {isContainer:true,total:works.length,read,complete:read===works.length,partial:read>0&&read<works.length};
}
function inventoryIsRead(book){
  const s=inventoryContainerState(book);
  return s.isContainer ? s.complete : book?.estado==='leido';
}
function inventoryContainerMetaHTML(book){
  const shouldOffer=book?.inventoryContainer || (Array.isArray(book?.containedWorkIds)&&book.containedWorkIds.length) || String(book?.titulo||'').includes('/');
  if(!shouldOffer) return '';
  const s=inventoryContainerState(book);
  const suggested=(!s.isContainer && typeof inventoryContainedWorkCandidates==='function')
    ? inventoryContainedWorkCandidates({titulo:book.titulo,autor:book.autor},{nombreCanonico:inventoryAuthorLabel(book)},book.id).matches
    : [];
  const status=s.isContainer
    ? `${s.read} de ${s.total} obras leídas · ${s.complete?'Completo':(s.partial?'Parcial':'Pendiente')}`
    : (suggested.length ? `${suggested.length} obra(s) coincidente(s) encontradas` : 'Vincular las obras contenidas en este ejemplar');
  const cls=s.complete?'complete':(s.partial?'partial':'pending');
  return `<div class="inventory-contained-bar ${cls}">
    <div class="inventory-contained-status">📚 ${escapeHtml(status)}</div>
    <button class="btn btn-secondary btn-sm" onclick="openInventoryContents('${book.id}')">${s.isContainer?'Editar obras':'Vincular obras'}</button>
  </div>`;
}

function renderInventory(){
  if(typeof updateLibraryFilterButtonVisibility==='function')updateLibraryFilterButtonVisibility();
  const list=document.getElementById('library-list'),search=document.getElementById('lib-search');
  if(search)search.placeholder='Buscar en mi inventario físico...';
  const q=invNorm(search?.value||''),data=inventoryBooksUnified();
  let books=data.books.filter(e=>!q||[e.titulo,e.autor,e.editorial].some(v=>invNorm(v).includes(q)));
  if(typeof libraryFilterCount==='function' && libraryFilterCount()>0 && typeof libraryBookPassesTagFilters==='function') books=books.filter(libraryBookPassesTagFilters);
  books=books.sort(inventorySortComparator);
  let unlinked=data.unlinked.filter(x=>!q||[x.titulo,x.autor,x.editorial].some(v=>invNorm(v).includes(q)));
  unlinked=unlinked.sort(inventorySortComparator);
  const visible=books.length+unlinked.length,total=data.books.length+data.unlinked.length;
  list.innerHTML=`<div class="inventory-toolbar">
    <button class="btn btn-primary btn-sm" onclick="openInventoryImport()">📥 Importar inventario</button>
    <button class="btn btn-secondary btn-sm" onclick="openInventoryData()">📊 Datos del inventario</button>
    <button class="btn btn-secondary btn-sm" onclick="openInventoryReconciliation()">Revisar duplicados</button>
    <button class="btn btn-secondary btn-sm" onclick="openInventoryJsonImport()">📚 + Libro con JSON</button>
    <label class="inventory-sort-control">Ordenar
      <select class="input" onchange="setInventorySortMode(this.value)">
        <option value="title"${inventorySortMode==='title'?' selected':''}>Título A–Z</option>
        <option value="author"${inventorySortMode==='author'?' selected':''}>Autor A–Z</option>
        <option value="added"${inventorySortMode==='added'?' selected':''}>Últimos añadidos</option>
        <option value="acquired"${inventorySortMode==='acquired'?' selected':''}>Adquiridos recientemente</option>
      </select>
    </label>
    <span class="inventory-count">${visible} de ${total}</span>
  </div>
  ${books.length?books.map(e=>entryCardHTML(e)+inventoryContainerMetaHTML(e)).join(''):''}
  ${unlinked.length?`<div style="font-size:10px;color:var(--ink4);font-weight:700;letter-spacing:1.5px;text-transform:uppercase;margin:14px 0 7px;">Pendientes de vincular</div>${unlinked.map(inventoryUnlinkedCardHTML).join('')}`:''}
  ${!visible?'<div class="empty"><div class="empty-icon">📦</div><div class="empty-text">Aún no hay libros en el inventario.</div></div>':''}`;
}

function inventoryUpdateFormContentsButton(){
  const checkbox=document.getElementById('f-inventory-container'),button=document.getElementById('f-inventory-contents-pick');
  if(button)button.style.display=checkbox?.checked?'inline-flex':'none';
}
function inventorySelectContentsFromForm(){
  if(typeof editingId==='undefined'||!editingId){showToast('Guarda primero la nueva ficha y luego selecciona las obras contenidas.');return;}
  if(typeof closeModal==='function')closeModal('modal-add');
  openInventoryContents(editingId);
}
function openInventoryContents(bookId){
  const book=(db.entries||[]).find(e=>e.id===bookId&&e.type==='libro');
  if(!book)return;
  inventoryContentsEditingId=bookId;
  inventoryContentsPendingIds=null;
  const newTitle=document.getElementById('inventory-new-work-title');if(newTitle)newTitle.value='';
  const newState=document.getElementById('inventory-new-work-state');if(newState)newState.value='pendiente';
  const newFinish=document.getElementById('inventory-new-work-finish');if(newFinish)newFinish.value='';
  const title=document.getElementById('inventory-contents-title');
  const search=document.getElementById('inventory-contents-search');
  if(title)title.textContent=book.titulo||'Libro';
  if(search)search.value='';
  renderInventoryContentsPicker();
  openModal('modal-inventory-contents');
}
function renderInventoryContentsPicker(){
  const book=(db.entries||[]).find(e=>e.id===inventoryContentsEditingId&&e.type==='libro');
  const body=document.getElementById('inventory-contents-list');
  if(!book||!body)return;
  const q=invNorm(document.getElementById('inventory-contents-search')?.value||'');
  const currentIds=Array.isArray(book.containedWorkIds)?book.containedWorkIds:[];
  const suggested=(!currentIds.length && typeof inventoryContainedWorkCandidates==='function')
    ? inventoryContainedWorkCandidates({titulo:book.titulo,autor:book.autor},{nombreCanonico:inventoryAuthorLabel(book)},book.id).matches.map(x=>x.book.id)
    : [];
  const current=new Set(inventoryContentsPendingIds===null?(currentIds.length?currentIds:suggested):inventoryContentsPendingIds);
  const author=inventoryAuthorLabel(book);
  let candidates=(db.entries||[]).filter(e=>e.type==='libro'&&e.id!==book.id);
  // Sin búsqueda, priorizar mismo autor; al buscar permitir antologías de varios autores.
  if(author&&!q){
    candidates=candidates.filter(e=>{
      const a=inventoryAuthorLabel(e);
      return !a || entitySimilarity(author,a)>=0.90;
    });
  }
  if(q)candidates=candidates.filter(e=>[e.titulo,e.autor,e.editorial].some(v=>invNorm(v).includes(q)));
  candidates.sort((a,b)=>String(a.titulo||'').localeCompare(String(b.titulo||''),'es',{sensitivity:'base',numeric:true}));
  body.innerHTML=candidates.length?candidates.map(e=>`
    <label class="inventory-work-option">
      <input type="checkbox" value="${escapeHtml(e.id)}" onchange="inventoryRememberContentsSelection()"${current.has(e.id)?' checked':''}>
      <span><strong>${escapeHtml(e.titulo||'Sin título')}</strong><small>${escapeHtml([inventoryAuthorLabel(e),e.estado==='leido'?'Leído':(e.estado||'Pendiente')].filter(Boolean).join(' · '))}</small></span>
    </label>`).join(''):'<div class="empty" style="padding:18px;"><div class="empty-text">No hay obras candidatas.</div></div>';
}
function inventoryRememberContentsSelection(){
  const currentlyVisible=[...document.querySelectorAll('#inventory-contents-list input[type="checkbox"]')];
  if(inventoryContentsPendingIds===null){
    const book=(db.entries||[]).find(e=>e.id===inventoryContentsEditingId);
    const ids=Array.isArray(book?.containedWorkIds)?book.containedWorkIds:[];
    inventoryContentsPendingIds=new Set(ids.length?ids:currentlyVisible.filter(x=>x.checked).map(x=>x.value));
  }
  currentlyVisible.forEach(x=>{if(x.checked)inventoryContentsPendingIds.add(x.value);else inventoryContentsPendingIds.delete(x.value);});
}
function createInventoryContainedWork(){
  return lumenSafeAction('Agregar obra contenida',()=>{
    const parent=(db.entries||[]).find(e=>e.id===inventoryContentsEditingId&&e.type==='libro');
    if(!parent)return;
    const title=document.getElementById('inventory-new-work-title')?.value.trim()||'';
    if(!title){showToast('Ingresa el título de la obra');return;}
    const author=inventoryAuthorLabel(parent);
    const existing=(db.entries||[]).find(e=>e.type==='libro'&&invNorm(e.titulo)===invNorm(title)&&invNorm(inventoryAuthorLabel(e))===invNorm(author));
    if(existing){showToast('La obra ya existe. Selecciónala en la lista.');
      const search=document.getElementById('inventory-contents-search');if(search){search.value=title;renderInventoryContentsPicker();}return;}
    inventoryRememberContentsSelection();
    const now=Date.now();const state=document.getElementById('inventory-new-work-state')?.value||'pendiente';
    const finished=state==='leido'?(document.getElementById('inventory-new-work-finish')?.value||''):'';
    if(finished&&!/^\d{4}-\d{2}-\d{2}$/.test(finished))throw new Error('Fecha de término inválida');
    const work={id:'contained_work_'+now+'_'+Math.random().toString(36).slice(2,8),type:'libro',titulo:title,autor:author,estado:state,progreso:state==='leido'?100:0,paginas:0,generos:[],enInventario:false,mes:finished?['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'][Number(finished.slice(5,7))-1]:'',anio:finished?Number(finished.slice(0,4)):null,finishDate:finished||null,readDates:[],_createdAt:now,_updatedAt:now};
    db.entries.push(work);
    // Explicitly preserve other selected books and update the parent atomically.
    const beforeIds=Array.isArray(parent.containedWorkIds)?parent.containedWorkIds.slice():[];
    const beforeFlag=parent.inventoryContainer;
    const prevUpdated=parent._updatedAt;
    inventoryContentsPendingIds.add(work.id);
    parent.containedWorkIds=[...inventoryContentsPendingIds];parent.inventoryContainer=true;parent._updatedAt=now;
    const saved=saveDB();
    if(saved===false){db.entries.pop();parent.containedWorkIds=beforeIds;parent.inventoryContainer=beforeFlag;parent._updatedAt=prevUpdated;inventoryContentsPendingIds.delete(work.id);throw new Error('No se pudo guardar la nueva obra.');}
    const titleInput=document.getElementById('inventory-new-work-title');if(titleInput)titleInput.value='';
    const finishInput=document.getElementById('inventory-new-work-finish');if(finishInput)finishInput.value='';
    const search=document.getElementById('inventory-contents-search');if(search)search.value='';
    if(typeof invalidateRecommendations==='function')invalidateRecommendations('obra contenida registrada');
    renderInventoryContentsPicker();
    showToast('✓ Obra creada y vinculada');
  });
}
function saveInventoryContents(){
  return lumenSafeAction('Guardar obras del ejemplar',()=>{
    const book=(db.entries||[]).find(e=>e.id===inventoryContentsEditingId&&e.type==='libro');
    if(!book)return;
    inventoryRememberContentsSelection();
    const ids=[...(inventoryContentsPendingIds||new Set())].filter(id=>id!==book.id&&(db.entries||[]).some(e=>e.id===id&&e.type==='libro'));
    if(ids.some(id=>inventoryContainmentWouldCycle(book.id,id)))throw new Error('No se permiten relaciones circulares entre obras.');
    book.containedWorkIds=[...new Set(ids)];
    book.inventoryContainer=true;
    book._updatedAt=Date.now();
    if(typeof invalidateRecommendations==='function') invalidateRecommendations('obras de inventario vinculadas');
    const ok=saveDB();
    if(ok===false)throw new Error('No se pudo persistir la relación de obras.');
    closeModal('modal-inventory-contents');
    inventoryContentsEditingId=null;inventoryContentsPendingIds=null;
    if(currentScreen==='library')renderLibrary();
    showToast(book.containedWorkIds.length?'✓ Obras contenidas vinculadas':'✓ Contenedor guardado sin obras vinculadas');
  });
}

// El contenedor es un ejemplar bibliográfico, no una lectura adicional.
function lumenCountableReadBook(book){
  return !!(book&&book.type==='libro'&&book.estado==='leido'&&!(Array.isArray(book.containedWorkIds)&&book.containedWorkIds.length));
}
function inventoryContainmentWouldCycle(parentId,childId){
  if(parentId===childId)return true;
  const visited=new Set(),stack=[childId];
  while(stack.length){const id=stack.pop();if(id===parentId)return true;if(visited.has(id))continue;visited.add(id);const item=(db.entries||[]).find(e=>e.id===id);if(item)stack.push(...(item.containedWorkIds||[]));}
  return false;
}
function inventoryReviewEsc(value){return escapeHtml(String(value??''));}
function inventoryReviewBackup(){
  // Respaldo independiente para todas las acciones de reconciliación destructivas.
  const blob=new Blob([JSON.stringify({version:'236',createdAt:new Date().toISOString(),entries:db.entries,inventory:loadInventory(),tombstones:inventoryTombstones()},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='LUMEN_v236_respaldo_preconciliacion_'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
}
function inventoryReviewModal(){
  let modal=document.getElementById('modal-inventory-review-v236');
  if(!modal){modal=document.createElement('div');modal.id='modal-inventory-review-v236';modal.className='modal-overlay';modal.style.cssText='display:none;position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.65);align-items:center;justify-content:center;padding:12px';modal.innerHTML=`<div style="max-width:780px;width:100%;max-height:88vh;overflow:auto;background:var(--cream,#fff);color:var(--ink,#222);padding:20px;border-radius:12px"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><h3 id="inventory-review-heading" style="margin:0">Conciliar inventario</h3><button class="btn btn-secondary btn-sm" onclick="closeInventoryReview()">Cerrar</button></div><div id="inventory-review-body" style="margin-top:15px"></div></div>`;document.body.appendChild(modal);}
  modal.style.display='flex';return document.getElementById('inventory-review-body');
}
function closeInventoryReview(){const modal=document.getElementById('modal-inventory-review-v236');if(modal)modal.style.display='none';}
function inventoryVolumeConflict(t1,t2){
  const suffix=t=>{const m=invNorm(t).match(/^(.*?)(?:\s+(?:tomo|volumen|vol|parte|libro))?\s+([ivx]{1,5}|[1-9][0-9]?)$/);return m?{base:m[1],num:m[2]}:null;};
  const a=suffix(t1),b=suffix(t2);
  return !!(a&&b&&a.base===b.base&&a.num!==b.num);
}
function inventoryAuthorOverlap(a,b){
  const x=invNorm(a).split(' ').filter(w=>w.length>2),y=new Set(invNorm(b).split(' ').filter(w=>w.length>2));
  return !x.length||!y.size||x.some(w=>y.has(w));
}
function inventoryBookCandidates(item){
  const title=invNorm(item.titulo),author=invNorm(item.autor),isbn=invNorm(item.isbn);
  return (db.entries||[]).filter(e=>e.type==='libro').map(e=>{
    const t=invNorm(e.titulo),a=invNorm(e.autor),ei=invNorm(e.isbn);
    let score=0,reason='';
    if(inventoryVolumeConflict(title,t))return {book:e,score:0,reason:'Volúmenes distintos'};
    if(isbn&&ei&&isbn===ei){score=110;reason='ISBN coincidente';}
    else if(title&&t&&title===t){score=author&&a&&author===a?100:88;reason='Título coincidente'+(score===88?' (autor distinto o incompleto)':'');}
    else if(title.length>7&&t.length>7&&(t.startsWith(title+' ')||title.startsWith(t+' '))){score=68;reason='Título abreviado o subtítulo';}
    else if(title.length>9&&t.length>9&&(t.includes(title)||title.includes(t))){score=52;reason='Coincidencia parcial; verificar si es recopilación';}
    else if(title.length>12&&t.length>12&&typeof entitySimilarity==='function'&&entitySimilarity(title,t)>=0.87){score=53;reason='Variación menor de escritura';}
    if(score&&author&&a&&author!==a&&!(a.includes(author)||author.includes(a)))score-=inventoryAuthorOverlap(author,a)?8:35;
    return {book:e,score,reason};
  }).filter(x=>x.score>=45).sort((a,b)=>b.score-a.score).slice(0,8);
}
const INVENTORY_REVIEW_DECISIONS_KEY='lumen_inventory_review_decisions_v236';
function inventoryReviewDecisions(){try{return JSON.parse(localStorage.getItem(INVENTORY_REVIEW_DECISIONS_KEY)||'{}')||{};}catch(e){return {};}}
function inventoryReviewPairKey(a,b){return [a,b].sort().join('|');}
function inventoryDismissPair(a,b,reason){
  const decisions=inventoryReviewDecisions();decisions[inventoryReviewPairKey(a,b)]={reason,at:Date.now()};
  safeLocalSetItem(INVENTORY_REVIEW_DECISIONS_KEY,JSON.stringify(decisions));
  openInventoryReconciliation();
}
function inventoryReconcilePairs(){
  const data=inventoryBooksUnified(),all=[...data.inventory.map(x=>({...x,_kind:'physical',_key:x.inventoryId})),...data.books.filter(x=>x.enInventario&&!data.inventory.some(y=>y.linkedEntryId===x.id)).map(x=>({...x,_kind:'flag',_key:x.id}))];
  const seen=new Set(),results=[],decisions=inventoryReviewDecisions();
  for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
    const a=all[i],b=all[j],key=[a._key,b._key].sort().join('|');if(seen.has(key)||decisions[key])continue;
    const at=invNorm(a.titulo),bt=invNorm(b.titulo);if(!at||!bt)continue;
    if(inventoryVolumeConflict(at,bt))continue;
    const aa=invNorm(a.autor),ba=invNorm(b.autor);let score=0,reason='';
    if(a.linkedEntryId&&a.linkedEntryId===b.linkedEntryId){score=105;reason='Misma ficha vinculada';}
    else if(at===bt){score=aa&&ba&&aa===ba?95:85;reason='Título idéntico';}
    else if(at.length>7&&bt.length>7&&(at.startsWith(bt+' ')||bt.startsWith(at+' '))){score=65;reason='Título abreviado / subtítulo';}
    else if(at.length>12&&bt.length>12&&typeof entitySimilarity==='function'&&entitySimilarity(at,bt)>=0.87){score=55;reason='Variación menor de escritura';}
    if(score&&aa&&ba&&aa!==ba&&!(aa.includes(ba)||ba.includes(aa)))score-=inventoryAuthorOverlap(aa,ba)?7:45;
    if(score>=50){seen.add(key);results.push({a,b,score,reason});}
  }
  return results.sort((x,y)=>y.score-x.score);
}
function openInventoryReconciliation(){
  const body=inventoryReviewModal();document.getElementById('inventory-review-heading').textContent='Revisar coincidencias físicas';
  const pairs=inventoryReconcilePairs();
  body.innerHTML=`<p style="font-size:12px">${pairs.length} pares candidatos. Una coincidencia NO significa duplicado físico. No se elimina nada automáticamente.</p><button class="btn btn-secondary btn-sm" onclick="inventoryReviewBackup()">Descargar respaldo previo</button><div style="margin-top:10px">${pairs.slice(0,120).map(p=>`<div style="padding:10px;border-bottom:1px solid var(--border,#ddd)"><strong>${inventoryReviewEsc(p.a.titulo)}</strong> · ${inventoryReviewEsc(p.a.autor)}<br><strong>${inventoryReviewEsc(p.b.titulo)}</strong> · ${inventoryReviewEsc(p.b.autor)}<br><small>${inventoryReviewEsc(p.reason)} · ${p.score} puntos</small><div style="margin-top:6px">${[p.a,p.b].map(v=>v._kind==='physical'?`<button class="btn btn-secondary btn-sm" onclick="openInventoryRecordReview('${inventoryReviewEsc(v.inventoryId)}')">Revisar registro ${inventoryReviewEsc(v.inventoryId)}</button>`:`<button class="btn btn-secondary btn-sm" onclick="closeInventoryReview();editEntry('${inventoryReviewEsc(v.id)}')">Ver ficha</button>`).join(' ')} <button class="btn btn-secondary btn-sm" onclick="inventoryDismissPair('${inventoryReviewEsc(p.a._key)}','${inventoryReviewEsc(p.b._key)}','mantener')">Mantener ambos</button> <button class="btn btn-secondary btn-sm" onclick="inventoryDismissPair('${inventoryReviewEsc(p.a._key)}','${inventoryReviewEsc(p.b._key)}','descartar')">Descartar coincidencia</button></div></div>`).join('')||'<p>No se detectaron pares mediante las reglas actuales.</p>'}</div>`;
}
function openInventoryRecordReview(inventoryId){
  const record=loadInventory().find(x=>x.inventoryId===inventoryId);if(!record)return showToast('Registro físico no encontrado');
  const body=inventoryReviewModal();document.getElementById('inventory-review-heading').textContent='Conciliar registro físico';
  const options=inventoryBookCandidates(record),selected=record.linkedEntryId||options[0]?.book.id||'';
  body.innerHTML=`<div style="font-size:12px;line-height:1.7"><strong>Registro:</strong> ${inventoryReviewEsc(record.inventoryId)}<br><strong>Título:</strong> ${inventoryReviewEsc(record.titulo)}<br><strong>Autor:</strong> ${inventoryReviewEsc(record.autor)}<br><strong>Editorial:</strong> ${inventoryReviewEsc(record.editorial)}<br><strong>Vínculo actual:</strong> ${inventoryReviewEsc(record.linkedEntryId||'Sin vincular')}</div><div style="margin:12px 0"><label>Título <input class="input" id="review-title" value="${inventoryReviewEsc(record.titulo)}"></label><label>Autor <input class="input" id="review-author" value="${inventoryReviewEsc(record.autor)}"></label><label>Editorial <input class="input" id="review-publisher" value="${inventoryReviewEsc(record.editorial)}"></label><button class="btn btn-secondary btn-sm" onclick="inventoryEditPhysical('${inventoryReviewEsc(inventoryId)}')">Guardar datos físicos</button></div><label>Ficha bibliográfica existente<select class="input" id="review-link"><option value="">Sin vincular</option>${options.map(x=>`<option value="${inventoryReviewEsc(x.book.id)}"${x.book.id===selected?' selected':''}>${inventoryReviewEsc(x.book.titulo)} · ${inventoryReviewEsc(x.book.autor)} — ${inventoryReviewEsc(x.reason)}</option>`).join('')}</select></label><button class="btn btn-primary btn-sm" onclick="inventoryLinkPhysical('${inventoryReviewEsc(inventoryId)}')">Vincular con ficha seleccionada</button><p style="font-size:11px">Si la ficha no aparece, corrige el título o autor, guarda y vuelve a revisar. Las coincidencias parciales nunca se vinculan automáticamente.</p><div style="margin-top:12px"><label>Fusionar registro físico en otro (solo si es el mismo ejemplar)<select class="input" id="review-merge-target"><option value="">Elegir destino</option>${loadInventory().filter(x=>x.inventoryId!==inventoryId&&(invNorm(x.titulo)===invNorm(record.titulo)||inventoryBookCandidates(x).some(c=>c.book.id===record.linkedEntryId&&record.linkedEntryId))).slice(0,20).map(x=>`<option value="${inventoryReviewEsc(x.inventoryId)}">${inventoryReviewEsc(x.titulo)} · ${inventoryReviewEsc(x.autor)} (${inventoryReviewEsc(x.inventoryId)})</option>`).join('')}</select></label><button class="btn btn-secondary btn-sm" onclick="inventoryMergePhysical('${inventoryReviewEsc(inventoryId)}',document.getElementById('review-merge-target').value)">Fusionar registros físicos</button></div><div style="margin-top:16px;border-top:1px solid var(--border,#ddd);padding-top:12px"><button class="btn btn-secondary btn-sm" onclick="inventoryRemovePhysical('${inventoryReviewEsc(inventoryId)}')">Retirar registro físico (sin borrar la ficha)</button></div>`;
}
function inventoryEditPhysical(id){return lumenSafeAction('Editar registro físico',()=>{const inv=loadInventory(),item=inv.find(x=>x.inventoryId===id);if(!item)return;item.titulo=document.getElementById('review-title').value.trim();item.autor=document.getElementById('review-author').value.trim();item.editorial=document.getElementById('review-publisher').value.trim();if(!item.titulo)throw Error('El título es obligatorio.');item._updatedAt=Date.now();saveInventory(inv);openInventoryRecordReview(id);renderInventory();showToast('Registro físico actualizado');});}
function inventoryLinkPhysical(id){return lumenSafeAction('Vincular registro físico',()=>{const inv=loadInventory(),item=inv.find(x=>x.inventoryId===id);const bookId=document.getElementById('review-link').value,book=(db.entries||[]).find(x=>x.id===bookId&&x.type==='libro');if(!item||!book)throw Error('Selecciona una ficha válida.');item.linkedEntryId=book.id;item.manualUnlinked=false;item._updatedAt=Date.now();book.enInventario=true;book._updatedAt=Date.now();saveInventory(inv,false);saveDB();closeInventoryReview();renderInventory();showToast('Registro físico vinculado');});}
function inventoryMergePhysical(sourceId,targetId){return lumenSafeAction('Fusionar registros físicos',()=>{
  const inv=loadInventory(),source=inv.find(x=>x.inventoryId===sourceId),target=inv.find(x=>x.inventoryId===targetId);
  if(!source||!target||source.inventoryId===target.inventoryId)throw Error('Selecciona dos registros físicos diferentes.');
  if(source.linkedEntryId&&target.linkedEntryId&&source.linkedEntryId!==target.linkedEntryId)throw Error('Los registros están vinculados con fichas diferentes. Revisa primero sus relaciones.');
  if(!confirm('Confirmas que ambos registros representan EL MISMO EJEMPLAR físico? Se conservará el destino y se retirará solo el registro origen.'))return;
  inventoryReviewBackup();
  ['titulo','autor','editorial','isbn','fecha_adquisicion','sourceId'].forEach(key=>{if(!target[key]&&source[key])target[key]=source[key];});
  if(!target.linkedEntryId&&source.linkedEntryId)target.linkedEntryId=source.linkedEntryId;
  target._updatedAt=Date.now();retireInventoryRecords([sourceId]);saveInventory(inv.filter(x=>x.inventoryId!==sourceId),false);
  const book=db.entries.find(x=>x.id===target.linkedEntryId);if(book){book.enInventario=true;book._updatedAt=Date.now();}
  saveDB();closeInventoryReview();renderInventory();showToast('Registros físicos conciliados; ficha e historial conservados.');
});}
function inventoryRemovePhysical(id){return lumenSafeAction('Retirar registro físico',()=>{const inv=loadInventory(),item=inv.find(x=>x.inventoryId===id);if(!item)return;if(!confirm('¿Este registro representa el mismo ejemplar ya contabilizado, o quieres retirarlo del inventario? La ficha y sus lecturas se conservarán.'))return;inventoryReviewBackup();retireInventoryRecords([id]);saveInventory(inv.filter(x=>x.inventoryId!==id),false);const book=db.entries.find(x=>x.id===item.linkedEntryId);if(book&&!loadInventory().some(x=>x.linkedEntryId===book.id))book.enInventario=false;saveDB();closeInventoryReview();renderInventory();showToast('Registro físico retirado. Respaldo descargado.');});}
function inventoryUnlinkedCardHTML(item){const esc2=s=>String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');return `<div class="inventory-card"><div class="inventory-card-title">${esc2(item.titulo||'Sin título')}</div><div class="inventory-card-sub">${[item.autor,item.editorial].filter(Boolean).map(esc2).join(' · ')||'Información incompleta'}</div><div class="inventory-card-actions"><span class="inventory-status">Sin vincular</span><button class="btn btn-primary btn-sm" onclick="startInventoryReading('${item.inventoryId}')">Crear / comenzar lectura</button><button class="btn btn-secondary btn-sm" onclick="openInventoryRecordReview('${item.inventoryId}')">Vincular / editar / retirar</button></div></div>`;}
function inventoryTopRows(entries,getter,limit=Infinity){const counts=new Map();entries.forEach(e=>{let vals=getter(e);if(!Array.isArray(vals))vals=[vals];vals.filter(Boolean).forEach(v=>{const k=String(v).trim();if(k)counts.set(k,(counts.get(k)||0)+1);});});return[...counts.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,limit);}
function inventoryStatRows(rows,kind=""){if(!rows.length)return'<div style="font-size:12px;color:var(--ink4);font-style:italic;">Sin datos suficientes.</div>';const max=Math.max(...rows.map(x=>x[1]),1);return rows.map(([name,count])=>`<div class="inventory-stat-row" ${kind?`role="button" tabindex="0" onclick="inventorySelectRank(\'${kind}\',decodeURIComponent(\'${encodeURIComponent(name).replace(/'/g,'%27')}\'))" onkeydown="if(event.key===\'Enter\')this.click()" style="cursor:pointer"`:``}><div class="inventory-stat-name">${String(name).replace(/&/g,'&amp;').replace(/</g,'&lt;')}</div><div class="inventory-stat-bar"><div class="inventory-stat-bar-fill" style="width:${Math.round(count/max*100)}%"></div></div><strong>${count}</strong></div>`).join('')+(kind?`<div id="inventory-ranking-books-${kind}" class="inventory-ranking-books"></div>`:'');}
function openInventoryData(){
  const body=document.getElementById('inventory-data-body');if(!body)return;
  const data=inventoryBooksUnified(),books=data.books,total=books.length+data.unlinked.length;
  const read=books.filter(inventoryIsRead).length;
  const reading=books.filter(e=>!inventoryContainerState(e).isContainer&&e.estado==='leyendo').length;
  const partial=books.filter(e=>inventoryContainerState(e).partial).length;
  const abandoned=books.filter(e=>e.estado==='abandonado').length;
  const pending=books.filter(e=>{
    const s=inventoryContainerState(e);
    if(s.isContainer) return !s.complete && !s.partial;
    return e.estado==='pendiente'||!e.estado;
  }).length;
  const ratio=total?Math.round(read/total*100):0;
  body.innerHTML=`<div class="inventory-data-grid">
    <div class="stat-box"><div class="stat-num">${total}</div><div class="stat-label">Libros físicos</div></div>
    <div class="stat-box"><div class="stat-num" style="font-size:28px;">${read} de ${total}</div><div class="stat-label">Leídos · ${ratio}%</div></div>
    <div class="stat-box"><div class="stat-num">${reading}</div><div class="stat-label">Leyendo</div></div>
    <div class="stat-box"><div class="stat-num">${partial}</div><div class="stat-label">Parciales multiobra</div></div>
    <div class="stat-box"><div class="stat-num">${pending}</div><div class="stat-label">No leídos</div></div>
    <div class="stat-box"><div class="stat-num">${abandoned}</div><div class="stat-label">Abandonados</div></div>
    <div class="stat-box"><div class="stat-num">${data.unlinked.length}</div><div class="stat-label">Sin vincular</div></div>
  </div>
  <div class="inventory-stat-section"><div class="chart-section-title" style="margin-bottom:6px;">Autores del inventario</div>${inventoryStatRows(inventoryTopRows(books,e=>inventoryIndividualAuthors(e)),"autores")}</div>
  <div class="inventory-stat-section"><div class="chart-section-title" style="margin-bottom:6px;">Editoriales del inventario</div>${inventoryStatRows(inventoryTopRows(books,e=>e.editorial),"editoriales")}</div>
  <div class="inventory-stat-section"><div class="chart-section-title" style="margin-bottom:6px;">Géneros del inventario</div>${inventoryStatRows(inventoryTopRows(books,e=>e.generos||[]),"generos")}</div>
  <div class="inventory-stat-section"><div class="chart-section-title">Traductores</div>${inventoryStatRows(inventoryTopRows(books,e=>Array.isArray(e.traductores)?e.traductores:(e.traductor||'').split(/\s*(?:;|\s&\s)\s*/)),"traductores")}</div>
  <div class="inventory-stat-section"><div class="chart-section-title">Idiomas originales</div>${inventoryStatRows(inventoryTopRows(books,e=>e.idioma_original||e.idioma),"idiomas")}</div>
  <div class="inventory-stat-section"><div class="chart-section-title">Publicaciones originales del inventario</div><p style="font-size:12px;color:var(--ink3)">Año de publicación original y páginas. Ampliar permite zoom, filtros por editorial, idioma, género y estado de lectura.</p><button type="button" class="btn btn-secondary btn-sm" onclick="openInventoryScatterExpanded()">Ampliar mapa de coordenadas</button><div id="inventory-scatter-summary" style="padding:12px 0;font-size:12px"></div></div>
  <div class="inventory-stat-section"><div class="chart-section-title">Evolución mensual: adquisiciones y lecturas</div><label>Año <select class="input" id="inventory-acq-read-year" style="max-width:150px"></select></label><div style="height:270px;position:relative"><canvas id="inventory-acq-read-chart"></canvas></div><div id="inventory-acq-read-totals" style="font-size:11px;color:var(--ink3)"></div></div>
  <div class="inventory-stat-section"><div class="chart-section-title">Datos curiosos del inventario</div>${inventoryInventoryCuriosities(books,total,read)}</div>
  <div style="font-size:11px;color:var(--ink4);line-height:1.5;margin-top:8px;">Los ejemplares multiobra se consideran leídos en Inventario cuando todas sus obras vinculadas están leídas. Esto no crea un libro leído adicional en las estadísticas generales.</div>`;
  openModal('modal-inventory-data');
  renderInventoryDataNavigation();
  // El gráfico se inicializa al mostrar su pestaña (canvas con dimensiones visibles).
}


function startInventoryReading(id){
  const inv=loadInventory();const item=inv.find(x=>x.inventoryId===id);if(!item)return;
  let book=findBookLink(item);
  if(book && book.estado==='leido'){showToast('Este libro ya está marcado como leído');showDetail(book.id);return;}
  if(!book){book={id:'inv_book_'+Date.now(),type:'libro',titulo:item.titulo,autor:item.autor||'',editorial:item.editorial||'',estado:'leyendo',progreso:0,readDates:[],cover:'',notas:'',enInventario:true,startDate:new Date().toISOString(),_updatedAt:Date.now()};db.entries.push(book);}
  else{book.estado='leyendo';book.enInventario=true;book.startDate=book.startDate||new Date().toISOString();book._updatedAt=Date.now();if(!book.editorial&&item.editorial)book.editorial=item.editorial;}
  item.linkedEntryId=book.id;item._updatedAt=Date.now();
  try{safeLocalSetItem(INVENTORY_KEY,JSON.stringify(inv));saveDB();}catch(err){console.error('[LUMEN v184] Inventario → lectura:',err);showToast('⚠ No se pudo iniciar la lectura: '+(err.message||'error local'),4500);return;}
  renderInventory();renderHome();showToast('✓ Libro agregado a Leyendo ahora');
}
function openInventoryImport(){inventoryImportPending=[];document.getElementById('inventory-import-preview').innerHTML='';document.getElementById('inventory-import-confirm').style.display='none';document.getElementById('inventory-csv-input').value='';openModal('modal-inventory-import');}
function inventoryCol(row,...names){for(const name of names){const key=Object.keys(row).find(k=>invNorm(k)===invNorm(name));if(key&&String(row[key]||'').trim())return String(row[key]).trim();}return '';}
function handleInventoryCSV(event){const file=event.target.files[0];if(!file)return;const reader=new FileReader();reader.onload=ev=>analyzeInventoryCSV(ev.target.result);reader.readAsText(file,'UTF-8');}
function analyzeInventoryCSV(text){const clean=String(text||'').replace(/^\uFEFF/,'');const lines=clean.split(/\r?\n/).filter(x=>x.trim());if(lines.length<2){showToast('CSV vacío');return;}const headers=parseCSVLine(lines[0]);const existing=loadInventory();const exact=new Map(existing.map(x=>[inventoryKey(x,true),x]));const base=new Map();existing.forEach(x=>{const k=inventoryKey(x,false);if(!base.has(k))base.set(k,[]);base.get(k).push(x);});const rows=[];for(let i=1;i<lines.length;i++){const cols=parseCSVLine(lines[i]);const row={};headers.forEach((h,j)=>row[h]=(cols[j]||'').trim());const item={sourceId:inventoryCol(row,'ID','id'),titulo:inventoryCol(row,'Título','Titulo','Nombre'),autor:inventoryCol(row,'Autor'),editorial:inventoryCol(row,'Editorial')};if(!item.titulo){rows.push({...item,status:'incompleto',reason:'Sin título'});continue;}const ek=inventoryKey(item,true),bk=inventoryKey(item,false);if(exact.has(ek)){rows.push({...item,status:'duplicado',existingId:exact.get(ek).inventoryId});}else if(base.has(bk)){rows.push({...item,status:'posible',reason:'Mismo título y autor; editorial distinta o vacía'});}else{const link=findBookLink(item);rows.push({...item,status:link?'vinculado':'nuevo',linkedEntryId:link?.id||''});}}const reviewCount=rows.filter(x=>authorSplitCandidate(x.autor)).length;if(reviewCount){showToast(`${reviewCount} autoría(s) múltiples por revisar en Normalizar → Dividir autores`,5000);}
inventoryImportPending=rows;const counts=rows.reduce((a,x)=>(a[x.status]=(a[x.status]||0)+1,a),{});const labels={nuevo:'Nuevos',vinculado:'Nuevos vinculados',duplicado:'Duplicados exactos',posible:'Posibles ediciones',incompleto:'Incompletos'};document.getElementById('inventory-import-preview').innerHTML=`<div class="card" style="box-shadow:none;"><div style="font-family:var(--font-serif);font-weight:700;margin-bottom:8px;">Resultado del análisis</div>${Object.entries(labels).map(([k,l])=>`<div style="display:flex;justify-content:space-between;padding:4px 0;font-size:12px;"><span>${l}</span><strong>${counts[k]||0}</strong></div>`).join('')}</div><div style="max-height:230px;overflow:auto;">${rows.map(x=>`<div class="inventory-import-row"><strong>${x.titulo||'Sin título'}</strong><br><span style="color:var(--ink4);">${[x.autor,x.editorial].filter(Boolean).join(' · ')}</span><br><span style="color:${x.status==='duplicado'?'var(--red)':x.status==='posible'?'var(--gold)':'var(--green)'};font-weight:700;">${labels[x.status]}</span></div>`).join('')}</div>`;document.getElementById('inventory-import-confirm').style.display=rows.some(x=>['nuevo','vinculado','posible','incompleto'].includes(x.status))?'block':'none';}
function confirmInventoryImport(){return lumenSafeAction('Importar inventario',()=>{let inv=loadInventory();const exact=new Set(inv.map(x=>inventoryKey(x,true)));let added=0,skipped=0,createdBooks=0,linkedBooks=0;inventoryImportPending.forEach((x,i)=>{if(x.status==='duplicado'){skipped++;return;}const k=inventoryKey(x,true);if(exact.has(k)){skipped++;return;}const hadLink=!!(x.linkedEntryId||findBookLink(x));const book=ensureInventoryBookFromBasicItem(x);if(book){if(hadLink)linkedBooks++;else createdBooks++;x.linkedEntryId=book.id;}const item={inventoryId:'inv_'+Date.now()+'_'+i,sourceId:x.sourceId||'',titulo:x.titulo||'',autor:book?.autor||x.autor||'',editorial:book?.editorial||x.editorial||'',linkedEntryId:book?.id||'',inCart:false,_updatedAt:Date.now()};inv.push(item);exact.add(k);added++;});saveInventory(inv,false);if(typeof invalidateRecommendations==='function')invalidateRecommendations('inventario importado');const ok=saveDB();if(ok===false)throw new Error('No se pudo persistir el inventario localmente.');closeModal('modal-inventory-import');renderInventory();showToast(`✓ ${added} libros agregados · ${createdBooks} fichas nuevas · ${skipped} omitidos`,4500);});}

function inventoryIndividualAuthors(book){
  const names=String(book.autor||'').split(/\s*;\s*/).map(x=>x.trim()).filter(Boolean);
  if(names.length>1)return [...new Set(names)];
  if(Array.isArray(book.autores)&&book.autores.length)return [...new Set(book.autores.map(x=>typeof x==='string'?x:x.nombre||'').filter(Boolean))];
  return names;
}
function inventorySelectRank(kind,name){
  const box=document.getElementById('inventory-ranking-books-'+kind);if(!box)return;
  const selected=box.dataset.selected===name;
  if(selected){box.dataset.selected='';box.innerHTML='';return;}
  box.dataset.selected=name;
  const entries=inventoryBooksUnified().books.filter(e=>{
    const vals=kind==='autores'?inventoryIndividualAuthors(e):kind==='editoriales'?[e.editorial]:kind==='generos'?(e.generos||[]):kind==='idiomas'?[e.idioma_original||e.idioma]:(Array.isArray(e.traductores)?e.traductores:String(e.traductor||'').split(/\s*(?:;|\s&\s)\s*/));
    return vals.some(v=>String(v).trim()===name);
  });
  box.innerHTML=`<div style="padding:12px;background:var(--cream2);margin-top:10px"><strong>${escapeHtml(name)} · ${entries.length} libro(s)</strong><button class="btn btn-secondary btn-sm" style="float:right" onclick="inventorySelectRank('${kind}',decodeURIComponent('${encodeURIComponent(name).replace(/'/g,'%27')}'))">Cerrar</button>${entries.map(e=>`<div style="padding:8px 0;border-bottom:1px solid var(--border)"><b>${escapeHtml(e.titulo||'Sin título')}</b><div style="font-size:12px">${escapeHtml(inventoryIndividualAuthors(e).join('; '))} · ${escapeHtml(e.editorial||'Sin editorial')} · Original ${Number(getBookOriginalPublicationYear(e))||'—'} · ${Number(e.paginas)||'—'} págs.</div></div>`).join('')}</div>`;
}
function inventoryInventoryCuriosities(books,total,read){
  const authors=inventoryTopRows(books,inventoryIndividualAuthors);
  const pub=inventoryTopRows(books,e=>e.editorial);
  const langs=inventoryTopRows(books,e=>e.idioma_original||e.idioma);
  const genres=inventoryTopRows(books,e=>e.generos||[]);
  const dated=books.filter(e=>/^\d{4}-\d{2}/.test(e.fecha_adquisicion||''));
  const months=inventoryTopRows(dated,e=>e.fecha_adquisicion.slice(5,7));
  const oldest=books.filter(e=>Number(getBookOriginalPublicationYear(e))>0).sort((a,b)=>Number(getBookOriginalPublicationYear(a))-Number(getBookOriginalPublicationYear(b)))[0];
  const pages=books.filter(e=>Number(e.paginas)>0);
  const avg=pages.length?Math.round(pages.reduce((s,e)=>s+Number(e.paginas),0)/pages.length):0;
  const cell=(name,value)=>`<div class="stat-box"><div class="stat-label">${name}</div><div style="font-weight:700;padding:8px">${escapeHtml(String(value))}</div></div>`;
  return `<div class="inventory-data-grid">${cell('Autor con más libros',authors[0]?.join(' · ')||'—')}${cell('Editorial más frecuente',pub[0]?.join(' · ')||'—')}${cell('Idioma predominante',langs[0]?.join(' · ')||'—')}${cell('Promedio de páginas',avg||'Sin datos')}${cell('Libros pendientes',Math.max(0,total-read))}${cell('Género principal',genres[0]?.join(' · ')||'—')}${cell('Mes con más compras',months[0]?.join(' · ')||'Sin fechas')}${cell('Publicación original más antigua',oldest?oldest.titulo+' ('+getBookOriginalPublicationYear(oldest)+')':'—')}</div><div class="chart-section-title">Distribución por género</div>${inventoryStatRows(genres)}`;
}

const INVENTORY_DATA_SECTIONS=[['Resumen',0],['Autores',1],['Editoriales',2],['Géneros',3],['Traductores',4],['Idiomas',5],['Publicaciones',6],['Evolución mensual',7],['Datos curiosos',8]];
let _inventoryDataTab=0;
function renderInventoryDataNavigation(){
  const body=document.getElementById('inventory-data-body'),nav=document.getElementById('inventory-data-tabs');if(!body||!nav)return;
  const groups=[...body.children].filter(e=>e.matches('.inventory-data-grid,.inventory-stat-section'));
  groups.forEach((el,i)=>{el.dataset.inventoryGroup=String(i);});
  const last=body.querySelector(':scope > div:last-child');if(last&&!last.dataset.inventoryGroup)last.style.display='none';
  nav.innerHTML=INVENTORY_DATA_SECTIONS.map(([label,n])=>`<button type="button" class="btn btn-secondary btn-sm" data-inv-tab="${n}" onclick="selectInventoryDataTab(${n})">${label}</button>`).join('');
  selectInventoryDataTab(0);
}
function selectInventoryDataTab(tab){
  _inventoryDataTab=tab;
  document.querySelectorAll('#inventory-data-body [data-inventory-group]').forEach(el=>el.style.display=Number(el.dataset.inventoryGroup)===tab?'':'none');
  document.querySelectorAll('#inventory-data-tabs [data-inv-tab]').forEach(btn=>btn.classList.toggle('active',Number(btn.dataset.invTab)===tab));
  if(tab===7){const data=inventoryBooksUnified();inventoryReadAcquisitionChart(data.books||[]);}
}

function filterInventoryDataCatalog(query){const q=invNorm(query);document.querySelectorAll('#inventory-data-catalog-list .inventory-catalog-item').forEach(el=>{el.style.display=(!q||el.dataset.search.includes(q))?'':'none';});}

function inventoryReadAcquisitionChart(books){
  const yearSelector=document.getElementById('inventory-acq-read-year'),canvas=document.getElementById('inventory-acq-read-chart');if(!yearSelector||!canvas||typeof Chart==='undefined')return;
  const months=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const readDate=e=>{const exact=String(e.fecha_fin||e.fechaFin||e.fecha_lectura||'');if(/^\d{4}-\d{2}/.test(exact))return exact;const month=months.indexOf(e.mes);return e.estado==='leido'&&Number(e.anio)>0&&month>=0?`${e.anio}-${String(month+1).padStart(2,'0')}`:'';};
  const dates=books.flatMap(e=>[String(e.fecha_adquisicion||''),readDate(e)].filter(s=>/^\d{4}-\d{2}/.test(s)));
  const years=[...new Set(dates.map(s=>s.slice(0,4)))].sort((a,b)=>b.localeCompare(a));
  if(!years.length){canvas.parentElement.innerHTML='<p>Sin suficientes fechas de adquisición y término de lectura para construir el gráfico.</p>';return;}
  yearSelector.replaceChildren();years.forEach(y=>{const op=document.createElement('option');op.value=y;op.textContent=y;yearSelector.append(op);});
  const update=()=>{
    const year=yearSelector.value;
    const acquisition=Array(12).fill(0),reading=Array(12).fill(0);
    for(const e of books){
      const bought=String(e.fecha_adquisicion||''),finished=readDate(e);
      if(bought.startsWith(year+'-')){const m=Number(bought.slice(5,7));if(m>=1&&m<=12)acquisition[m-1]++;}
      if(e.estado==='leido'&&finished.startsWith(year+'-')){const m=Number(finished.slice(5,7));if(m>=1&&m<=12)reading[m-1]++;}
    }
    const old=Chart.getChart(canvas);if(old)old.destroy();
    new Chart(canvas,{type:'line',data:{labels:['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'],datasets:[{label:'Adquisiciones',data:acquisition,borderColor:'#bd8d25',backgroundColor:'#bd8d25',tension:.25},{label:'Lecturas',data:reading,borderColor:'#315d46',backgroundColor:'#315d46',tension:.25}]},options:{responsive:true,maintainAspectRatio:false,scales:{y:{beginAtZero:true,ticks:{precision:0}}}}});
    const note=document.getElementById('inventory-acq-read-totals');if(note)note.textContent=`${acquisition.reduce((a,b)=>a+b,0)} adquiridos · ${reading.reduce((a,b)=>a+b,0)} leídos en ${year} (según fechas y meses de lectura registrados)`;
  };
  yearSelector.onchange=update;update();
}

// LUMEN v228 — Exportación de texto del inventario físico, sin modificar registros.
function textoInventarioCompleto() {
  const items = loadInventory();
  const linked = new Map((db.entries || []).filter(e => e.type === 'libro').map(e => [String(e.id),e]));
  const physical = new Map();
  (db.entries || []).filter(e => e.type === 'libro' && e.enInventario).forEach(e => physical.set(String(e.id),e));
  const unlinked = [];
  const seenUnlinked = new Set();
  items.forEach(item => {
    const linkedBook = linked.get(String(item.linkedEntryId || '')) || findBookLink(item);
    if (linkedBook) { physical.set(String(linkedBook.id),linkedBook); return; }
    const key = String(item.inventoryId || inventoryKey(item,true));
    if (!seenUnlinked.has(key)) { seenUnlinked.add(key); unlinked.push(item); }
  });
  const books = [...physical.values()].sort((a,b)=>String(a.titulo||'').localeCompare(String(b.titulo||''),'es',{sensitivity:'base'}));
  const columns = ['Título','Autor','Editorial','Páginas','Año edición','Año original','Estado lectura','Géneros','Etiquetas','ISBN','Adquisición','ID ficha'];
  const clean = value => String(value ?? '').replace(/[\t\r\n]+/g,' ').replace(/\s+/g,' ').trim();
  const asText = value => Array.isArray(value) ? value.map(clean).filter(Boolean).join('; ') : clean(value);
  const readStatus = book => {
    const s = inventoryContainerState(book);
    if (s.isContainer) return s.complete ? 'Leído' : s.partial ? 'Parcial multiobra' : 'Pendiente';
    const status = String(book.estado||'pendiente').toLowerCase();
    return ({leido:'Leído',leyendo:'En curso',abandonado:'Abandonado',pendiente:'Pendiente'})[status] || clean(book.estado);
  };
  const rows = books.map(e => [e.titulo, inventoryAuthorLabel(e) || e.autor, e.editorial, e.paginas, e.anio_edicion || e.anioEdicion || e.anio_ed || '', typeof getBookOriginalPublicationYear==='function' ? getBookOriginalPublicationYear(e) : (e.publicacion_original||''), readStatus(e), asText(e.generos), asText(e.etiquetas || e.tags || e.labels), e.isbn, e.fecha_adquisicion, e.id]);
  unlinked.forEach(e => rows.push([e.titulo,e.autor,e.editorial,'','','','Sin vincular','','','','',e.inventoryId||'']));
  return [`INVENTARIO FÍSICO — LUMEN`, `Libros físicos: ${books.length+unlinked.length} (${books.length} fichas; ${unlinked.length} sin vincular)`, '', columns.join('\t'), ...rows.map(row=>row.map(clean).join('\t'))].join('\n');
}

async function copiarInventarioCompleto() {
  const text = textoInventarioCompleto();
  const ok = await copiarTextoLumen(text);
  showToast(ok ? '✓ Inventario copiado al portapapeles' : 'No se pudo copiar. Revisa los permisos del navegador.');
}
