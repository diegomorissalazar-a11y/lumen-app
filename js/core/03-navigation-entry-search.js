// ═══════════════════════════════════
//  NAVIGATION
// ═══════════════════════════════════
let currentScreen = 'home';
let currentYear = new Date().getFullYear();
let libFilter = 'todos';
let currentRating = 0;
let currentType = 'libro';
let searchTimeout = null;
let editingId = null;

function gotoScreen(s) {
  document.querySelectorAll('.screen').forEach(x => x.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(x => x.classList.remove('active'));
  document.getElementById('screen-' + s).classList.add('active');
  document.getElementById('nav-' + s).classList.add('active');
  currentScreen = s;
  if (s === 'home') renderHome();
  if (s === 'library') renderLibrary();
  if (s === 'year') renderYear();
  if (s === 'stats') renderStats();
  if (s === 'habitos') initHabitos();
  if (s === 'mapas') switchMapaTab('influencias');
}

function openGeneroQuick(entryId) {
  const e = db.entries.find(x => x.id === entryId); if(!e) return;
  document.getElementById('genero-quick-id').value = entryId;
  document.getElementById('genero-quick-title').textContent = e.titulo;
  const current = e.generos || [];
  const generos = [
    'Novela','Cuento','Poesía','Ensayo','Historia','Biografía',
    'Crónica','Ciencia ficción','Filosofía','Teatro','Infantil',
    'Entrevista','Religión','Mitología',...storedCustomBookGenres()
  ];
  document.getElementById('genero-quick-chips').innerHTML = generos.map(g => `
    <button type="button" class="genero-chip${current.includes(g)?' active':''}"
      data-g="${escapeHtml(g)}" onclick="toggleGeneroQuickMeta(this)"
      style="padding:7px 14px;font-size:12px;">${escapeHtml(g)}</button>
  `).join('') + `<button type="button" class="genero-chip" onclick="addCanonicalQuickGenre()">+ Otro género</button>`;
  if(typeof populateQuickLiteraryMetadata==='function') populateQuickLiteraryMetadata(e);
  openModal('modal-genero-quick');
}

async function addCanonicalQuickGenre(){
  const value=await requestCustomGenreName();if(value===null)return;
  const name=normalizeCustomBookGenre(value);if(!name)return;
  const list=storedCustomBookGenres();
  if(!list.some(g=>g.toLocaleLowerCase('es')===name.toLocaleLowerCase('es'))){list.push(name);safeLocalSetItem(LUMEN_CUSTOM_BOOK_GENRES_KEY,JSON.stringify(list));}
  if(typeof taxonomyResolve==='function')taxonomyResolve('genre',name,{create:true});
  const host=document.getElementById('genero-quick-chips');
  const existing=[...host.querySelectorAll('[data-g]')].find(e=>e.dataset.g.toLocaleLowerCase('es')===name.toLocaleLowerCase('es'));
  const btn=existing||document.createElement('button');
  if(!existing){btn.type='button';btn.className='genero-chip';btn.dataset.g=name;btn.textContent=name;btn.onclick=()=>toggleGeneroQuickMeta(btn);host.insertBefore(btn,host.lastElementChild);}
  btn.classList.add('active');showToast('✓ Género disponible: '+name);
}
function saveGeneroQuick() {
  const entryId = document.getElementById('genero-quick-id').value;
  const e = db.entries.find(x => x.id === entryId); if(!e) return;
  const hadHistoria=!!e.historia;
  e.generos = [...document.querySelectorAll('#genero-quick-chips .genero-chip.active')].map(b=>b.dataset.g);
  if(typeof saveQuickLiteraryMetadata==='function') saveQuickLiteraryMetadata(e);
  const shouldOfferPoetryPropagation=(e.generos||[]).includes('Poesía')&&typeof offerPoetryMetadataPropagation==='function';
  e._updatedAt = Date.now();
  if(typeof invalidateRecommendations==='function') invalidateRecommendations('género/categoría modificada');
  saveDB();
  closeModal('modal-genero-quick');
  showToast('✓ Etiquetas guardadas');
  renderLibrary();
  if(typeof renderIncompleteBibliographyBooks==='function')renderIncompleteBibliographyBooks();
  if(shouldOfferPoetryPropagation)setTimeout(()=>offerPoetryMetadataPropagation(e),180);
  if(e.generos.includes('Historia')&&!hadHistoria&&typeof openHistoriaQuick==='function') setTimeout(()=>openHistoriaQuick(e.id),140);
}

function openAddModal() {
  editingId = null;
  _pendingFormBibliography = null;
  openModal('modal-add');
}

function openModal(id) {
  document.getElementById(id).classList.add('open');
  if (id === 'modal-add' && !editingId) {
    resetForm();
    if(typeof inventoryUpdateFormContentsButton==='function')inventoryUpdateFormContentsButton();
    document.getElementById('f-anio-lect').value = ''; // v245: no anticipar año de lectura pendiente
    document.getElementById('fp-anio-visto').value = new Date().getFullYear();
    document.getElementById('fs-anio-visto').value = new Date().getFullYear();
    const fdYear = document.getElementById('fd-anio-escuchado'); if (fdYear) fdYear.value = new Date().getFullYear();
  }
  if (id === 'modal-add') {
    // Pre-poblar datalists con datos de la biblioteca
    setTimeout(() => { fillMainAutorList(); fillMainEditorialList(); }, 50);
  }
  if (id === 'modal-add-watching') {
    setTimeout(() => {
      const sug = document.getElementById('watching-title-suggestions');
      if (sug) { sug.innerHTML = ''; sug.style.display = 'none'; }
    }, 50);
  }
}
function closeModal(id) { document.getElementById(id).classList.remove('open'); }
document.querySelectorAll('.modal-overlay').forEach(el => {
  el.addEventListener('click', function(e) { if (e.target === this) closeModal(this.id); });
});

// ═══════════════════════════════════
//  TYPE SELECTOR
// ═══════════════════════════════════
function selectType(type, btn) {
  currentType = type;
  document.querySelectorAll('.type-btn').forEach(b => {
    b.style.borderColor = 'var(--border)';
    b.style.background = '#fff';
    b.style.color = 'var(--ink3)';
  });
  const colors = { libro: 'var(--green)', pelicula: 'var(--red)', serie: 'var(--blue)', disco: 'var(--gold)' };
  const bgs = { libro: '#e8f0e8', pelicula: '#f0e8e8', serie: '#e8eef5', disco: '#f7f0df' };
  btn.style.borderColor = colors[type];
  btn.style.background = bgs[type];
  btn.style.color = colors[type];
  ['form-libro','form-pelicula','form-serie','form-disco'].forEach(f => { const el=document.getElementById(f); if(el) el.style.display = 'none'; });
  document.getElementById('form-' + (type === 'pelicula' ? 'pelicula' : type === 'serie' ? 'serie' : type === 'disco' ? 'disco' : 'libro')).style.display = 'block';
  const labels = { libro: 'Buscar libro en Google Books', pelicula: 'Buscar película (OMDB/TMDB)', serie: 'Buscar serie', disco: 'Registrar disco manualmente' };
  document.getElementById('search-label').textContent = labels[type];
  document.getElementById('add-search').value = '';
  document.getElementById('add-search-results').style.display = 'none';
}

function resetForm() {
  ['f-titulo','f-autor','f-editorial','f-paginas','f-anio-pub','f-edicion','f-ciudad-pub','f-traductor','f-idioma','f-cover','f-notas','f-origen-adq','f-fecha-adq','f-finish-date',
   'fp-titulo','fp-director','fp-anio-est','fp-duracion','fp-foto','fp-musica','fp-protagonista','fp-guionista','fp-cover','fp-elenco','fp-productora',
   'fs-titulo','fs-director','fs-anio-est','fs-duracion','fs-caps-por-temp','fs-min-episodio','fs-musica','fs-protagonista','fs-guionista','fs-cover','fs-elenco',
   'fd-titulo','fd-artista','fd-anio-pub','fd-productor','fd-discografica','fd-musicos','fd-colaboraciones','fd-mes','fd-anio-escuchado','fd-cover']
    .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  // Limpiar previews de portada
  ['f-cover-preview','fp-cover-preview','fs-cover-preview','fd-cover-preview'].forEach(id => {
    const el = document.getElementById(id); if (el) el.innerHTML = '';
  });
  const calcEl = document.getElementById('fs-duracion-calc');
  if (calcEl) calcEl.textContent = '';
  document.getElementById('f-estado').value = 'pendiente';
  document.getElementById('f-mes').value = '';
  document.getElementById('f-anio-lect').value = '';
  document.getElementById('f-progreso').value = 0;
  document.getElementById('prog-pct').textContent = '0';
  document.getElementById('abandono-field').style.display = 'none';
  document.getElementById('f-abandono').value = '';
  populateIdiomaSelect('');
  document.getElementById('f-idioma-otro').style.display = 'none';
  document.getElementById('f-idioma-otro').value = '';
  const origenAdqEl = document.getElementById('f-origen-adq'); if (origenAdqEl) origenAdqEl.value = '';
  const fechaAdqEl = document.getElementById('f-fecha-adq'); if (fechaAdqEl) fechaAdqEl.value = '';
  const invFlagEl = document.getElementById('f-en-inventario'); if (invFlagEl) invFlagEl.checked = false; syncInventoryChipState();
  const containerFlag=document.getElementById('f-inventory-container'); if(containerFlag)containerFlag.checked=false;
  resetHistoriaFields();
  if (typeof resetLiteraryMetadataFields === 'function') resetLiteraryMetadataFields();
  resetGeneros();
  updateHistoriaFieldsVisibility();
  if (typeof updateLiteraryMetadataVisibility === 'function') updateLiteraryMetadataVisibility();
  setGenerosCineSeleccionados([]);
  document.getElementById('fp-pais').value = '';
  document.getElementById('fp-basada').value = '';
  ['fp-autor-original','fp-obra-original','fs-autor-original','fs-obra-original'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  const fpOrig=document.getElementById('fp-autor-original-field'); if(fpOrig) fpOrig.style.display='none';
  document.getElementById('fs-basada').value = '';
  const fsOrig=document.getElementById('fs-autor-original-field'); if(fsOrig) fsOrig.style.display='none';
  selectType('libro', document.querySelector('.type-btn[data-type="libro"]'));
}

function calcSeriesDuracion() {
  const caps    = parseInt(document.getElementById('fs-caps-por-temp')?.value) || 0;
  const minEp   = parseInt(document.getElementById('fs-min-episodio')?.value) || 0;
  const totalMin  = caps * minEp;
  const durInput  = document.getElementById('fs-duracion');
  const calcEl    = document.getElementById('fs-duracion-calc');
  if (totalMin > 0 && durInput) {
    durInput.value = totalMin;
    if (calcEl) calcEl.textContent = `${caps} caps × ${minEp} min = ${fmtMin(totalMin)} esta temporada`;
  } else if (calcEl) {
    calcEl.textContent = '';
  }
}

document.getElementById('fp-basada').addEventListener('change', function() {
  document.getElementById('fp-autor-original-field').style.display = this.value ? 'grid' : 'none';
});
document.getElementById('fs-basada').addEventListener('change', function() {
  const panel=document.getElementById('fs-autor-original-field'); if(panel) panel.style.display=this.value?'grid':'none';
});
document.getElementById('f-estado').addEventListener('change', function() {
  document.getElementById('progreso-field').style.display  = this.value === 'leyendo'   ? 'block' : 'none';
  document.getElementById('abandono-field').style.display  = this.value === 'abandonado' ? 'block' : 'none';
});

function toggleGenero(btn) {
  btn.classList.toggle('active');
  if (btn.closest && btn.closest('#generos-chips')) {
    updateHistoriaFieldsVisibility();
    if (typeof updateLiteraryMetadataVisibility === 'function') updateLiteraryMetadataVisibility();
  }
}

function updateHistoriaFieldsVisibility(){const panel=document.getElementById('historia-fields');if(!panel)return;const active=!!document.querySelector('#generos-chips .genero-chip[data-g="Historia"].active');panel.style.display=active?'block':'none';if(active){const current=selectedHistoricalLineIds('hist-line-flags');renderHistoricalLineFlags('hist-line-flags',current);}}
function getHistoriaFromForm(){const lineaIds=selectedHistoricalLineIds('hist-line-flags'),lineas=historicalLineNamesFromIds(lineaIds),ri=document.getElementById('hist-fecha-inicio')?.value,rf=document.getElementById('hist-fecha-fin')?.value,inicio=ri===''||ri==null?null:Number(ri),fin=rf===''||rf==null?null:Number(rf),lineKey=lineaIds.slice().sort().join('+')||'sin_linea';return{schema:'lumen_historia_v5',lineaIds,lineas,lineaPrincipalId:lineaIds[0]||'',lineaPrincipal:lineas[0]||'',lineasRelacionadasIds:lineaIds.slice(1),lineasRelacionadas:lineas.slice(1),fechaInicio:inicio,fechaFin:fin,periodos:(inicio!==null||fin!==null)?[{nombre:'',tema:'',inicio:inicio??fin,fin:fin??inicio,precision:'aproximada',cobertura:'periodo',periodoId:canonicalEntityId('histperiod',`${lineKey}|${inicio??fin}_${fin??inicio}`)}]:[]}}
function resetHistoriaFields(){['hist-fecha-inicio','hist-fecha-fin'].forEach(id=>{const el=document.getElementById(id);if(el)el.value=''});renderHistoricalLineFlags('hist-line-flags',[])}
function setHistoriaFields(historia){const h=historia||{},b=historyBounds(h),set=(id,v)=>{const el=document.getElementById(id);if(el)el.value=v??''},tmp={type:'libro',historia:{...h}};ensureHistoriaCanonicalRefs(tmp);set('hist-fecha-inicio',b.inicio);set('hist-fecha-fin',b.fin);updateHistoriaFieldsVisibility();renderHistoricalLineFlags('hist-line-flags',historyLineIdsForEntry(tmp))}
function formatHistoriaYear(y) { const n=Number(y); if(!Number.isFinite(n)) return ''; return n<0?`${Math.abs(n)} a. C.`:`${n} d. C.`; }

// Modal independiente para alta de género; no usa window.prompt y confirma antes de crear.
function requestCustomGenreName() {
  return new Promise(resolve => {
    const backdrop=document.createElement('div');
    backdrop.style.cssText='position:fixed;inset:0;background:rgba(20,16,12,.65);display:flex;align-items:center;justify-content:center;z-index:99999;padding:18px;';
    backdrop.innerHTML='<div role="dialog" aria-modal="true" aria-labelledby="custom-genre-title" style="background:#f5efe6;border:1px solid #cdbda5;border-radius:9px;padding:20px;width:min(420px,100%);box-shadow:0 12px 35px #0004;"><h3 id="custom-genre-title" style="margin:0 0 13px;">Agregar género</h3><label for="custom-genre-input" style="display:block;margin-bottom:8px;">Nombre del género</label><input id="custom-genre-input" type="text" maxlength="100" placeholder="Ej.: Memorias" style="width:100%;padding:11px;border:1px solid #cdbda5;border-radius:4px;box-sizing:border-box;"><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:15px;"><button type="button" data-action="cancel" style="padding:10px;">Cancelar</button><button type="button" data-action="save" style="padding:10px;background:#241b17;color:white;border-radius:4px;">Guardar género</button></div></div>';
    document.body.appendChild(backdrop);
    const input=backdrop.querySelector('input');
    const close=(v)=>{document.removeEventListener('keydown',onKey,true);backdrop.remove();resolve(v);};
    const onKey=e=>{if(e.key==='Escape'){e.preventDefault();close(null);}else if(e.key==='Enter'){e.preventDefault();close(input.value);}};
    document.addEventListener('keydown',onKey,true);
    backdrop.querySelector('[data-action="cancel"]').onclick=()=>close(null);
    backdrop.querySelector('[data-action="save"]').onclick=()=>close(input.value);
    backdrop.onclick=e=>{if(e.target===backdrop)close(null);};
    input.focus();
  });
}
// Géneros personalizados: catálogo canónico reutilizable, respaldado por taxonomía.
const LUMEN_CUSTOM_BOOK_GENRES_KEY = 'lumen_custom_book_genres_v1';
function normalizeCustomBookGenre(value) {
  const cleaned=String(value||'').trim().replace(/\s+/g,' ');
  return cleaned ? cleaned.charAt(0).toLocaleUpperCase('es')+cleaned.slice(1).toLocaleLowerCase('es') : '';
}
function storedCustomBookGenres() {
  try { const saved=JSON.parse(localStorage.getItem(LUMEN_CUSTOM_BOOK_GENRES_KEY)||'[]'); const canon=typeof taxonomyConcepts==='function'?taxonomyConcepts('genre').map(c=>c.preferredLabel):[]; return [...new Set([...(Array.isArray(saved)?saved:[]),...canon])]; } catch (_) { return []; }
}
function refreshCustomBookGenres() {
  const host=document.getElementById('generos-chips'); if(!host)return;
  const names=new Set([...storedCustomBookGenres(),...(db.entries||[]).flatMap(e=>e.type==='libro'?(e.generos||[]):[])]);
  for(const name of names){
    const normalized=normalizeCustomBookGenre(name);if(!normalized)continue;
    const existing=[...host.querySelectorAll('.genero-chip[data-g]')].find(b=>b.dataset.g.toLocaleLowerCase('es')===normalized.toLocaleLowerCase('es'));
    if(existing)continue;
    const btn=document.createElement('button');btn.type='button';btn.className='genero-chip';btn.dataset.g=normalized;btn.textContent=normalized;btn.onclick=()=>toggleGenero(btn);
    const other=document.getElementById('f-genero-otro');host.insertBefore(btn,other||null);
  }
}
async function addCanonicalBookGenre() {
  const input=await requestCustomGenreName();if(input===null)return;
  const normalized=normalizeCustomBookGenre(input);if(!normalized){showToast('Ingresa un género válido');return;}
  const names=storedCustomBookGenres();
  const all=[...names,...(db.entries||[]).flatMap(e=>e.generos||[])];
  const existing=all.find(g=>normalizeCustomBookGenre(g).toLocaleLowerCase('es')===normalized.toLocaleLowerCase('es'));
  const canonical=existing||normalized;
  if(!existing){names.push(canonical);safeLocalSetItem(LUMEN_CUSTOM_BOOK_GENRES_KEY,JSON.stringify(names));}
  if(typeof taxonomyResolve==='function')taxonomyResolve('genre',canonical,{create:true});
  refreshCustomBookGenres();
  const btn=[...document.querySelectorAll('#generos-chips .genero-chip[data-g]')].find(b=>b.dataset.g.toLocaleLowerCase('es')===canonical.toLocaleLowerCase('es'));
  if(btn&&!btn.classList.contains('active'))toggleGenero(btn);
  showToast('✓ Género disponible: '+canonical);
}
function getGenerosSeleccionados() {
  return [...document.querySelectorAll('#generos-chips .genero-chip.active')].map(b => b.dataset.g);
}

function setGenerosSeleccionados(generos) {
  refreshCustomBookGenres();
  document.querySelectorAll('#generos-chips .genero-chip').forEach(b => {
    b.classList.toggle('active', (generos||[]).includes(b.dataset.g));
  });
  updateHistoriaFieldsVisibility();
  if (typeof updateLiteraryMetadataVisibility === 'function') updateLiteraryMetadataVisibility();
}

function resetGeneros() {
  document.querySelectorAll('#generos-chips .genero-chip').forEach(b => b.classList.remove('active'));
}

// ═══════════════════════════════════
//  SEARCH (Google Books + OMDB)
// ═══════════════════════════════════
function debounceSearch() {
  clearTimeout(searchTimeout);
  const q = document.getElementById('add-search').value.trim();
  if (q.length < 3) { document.getElementById('add-search-results').style.display = 'none'; return; }
  searchTimeout = setTimeout(() => doSearch(q), 500);
}

async function doSearch(q) {
  const resultsEl = document.getElementById('add-search-results');
  resultsEl.innerHTML = '<div style="padding:12px 14px;font-size:13px;color:var(--ink3);">Buscando...</div>';
  resultsEl.style.display = 'block';
  try {
    if (currentType === 'disco') {
      resultsEl.innerHTML = '<div style="padding:12px 14px;font-size:13px;color:var(--ink3);">Los discos se registran manualmente por ahora.</div>';
      return;
    }
    if (currentType === 'libro') {
      const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=5&langRestrict=`);
      const data = await res.json();
      if (!data.items || data.items.length === 0) { resultsEl.innerHTML = '<div style="padding:12px 14px;font-size:13px;color:var(--ink3);">Sin resultados.</div>'; return; }
      resultsEl.innerHTML = data.items.map(item => {
        const v = item.volumeInfo;
        const cover = v.imageLinks ? v.imageLinks.thumbnail : '';
        const authors = v.authors ? v.authors.join(', ') : '—';
        return `<div class="search-result-item" onclick='fillBookForm(${JSON.stringify({
          title: v.title || '',
          authors: authors,
          publisher: v.publisher || '',
          pages: v.pageCount || '',
          pubYear: v.publishedDate ? v.publishedDate.slice(0,4) : '',
          language: v.language || '',
          cover: cover,
          description: v.description || ''
        }).replace(/'/g,"&#39;")})'>
          ${cover ? `<img src="${cover}" class="sr-cover">` : '<div class="sr-cover"></div>'}
          <div>
            <div class="sr-title">${v.title || ''}</div>
            <div class="sr-sub">${authors} · ${v.publisher || ''} · ${v.publishedDate ? v.publishedDate.slice(0,4) : ''}</div>
          </div>
        </div>`;
      }).join('');
    } else {
      // OMDB free API (open, no key needed for basic search)
      const res = await fetch(`https://www.omdbapi.com/?s=${encodeURIComponent(q)}&type=${currentType === 'pelicula' ? 'movie' : 'series'}&apikey=trilogy`);
      const data = await res.json();
      if (data.Response === 'False' || !data.Search) {
        // Fallback: manual entry notice
        resultsEl.innerHTML = `<div style="padding:12px 14px;font-size:13px;color:var(--ink3);">Búsqueda automática disponible con API key de OMDB (omdbapi.com). Rellena manualmente.</div>`;
        return;
      }
      resultsEl.innerHTML = data.Search.slice(0,5).map(item => `
        <div class="search-result-item" onclick="fillMovieFromOMDB('${item.imdbID}')">
          ${item.Poster !== 'N/A' ? `<img src="${item.Poster}" class="sr-cover">` : '<div class="sr-cover"></div>'}
          <div>
            <div class="sr-title">${item.Title}</div>
            <div class="sr-sub">${item.Year} · ${item.Type}</div>
          </div>
        </div>`).join('');
    }
  } catch(e) {
    resultsEl.innerHTML = '<div style="padding:12px 14px;font-size:13px;color:var(--ink3);">Error de búsqueda. Rellena manualmente.</div>';
  }
}

function fillBookForm(data) {
  document.getElementById('f-titulo').value = data.title;
  document.getElementById('f-autor').value = data.authors;
  document.getElementById('f-editorial').value = data.publisher;
  document.getElementById('f-paginas').value = data.pages;
  document.getElementById('f-anio-pub').value = data.pubYear;
  populateIdiomaSelect(normalizeIdioma(data.language));
  document.getElementById('f-cover').value = data.cover;
  document.getElementById('add-search-results').style.display = 'none';
  document.getElementById('add-search').value = data.title;
  showToast('✓ Datos importados de Google Books');
}

async function fillMovieFromOMDB(imdbId) {
  try {
    const res = await fetch(`https://www.omdbapi.com/?i=${imdbId}&apikey=trilogy`);
    const d = await res.json();
    if (currentType === 'pelicula') {
      document.getElementById('fp-titulo').value = d.Title || '';
      document.getElementById('fp-director').value = d.Director || '';
      document.getElementById('fp-anio-est').value = d.Year ? d.Year.slice(0,4) : '';
      const dur = d.Runtime ? parseInt(d.Runtime) : '';
      document.getElementById('fp-duracion').value = dur;
      document.getElementById('fp-protagonista').value = d.Actors ? d.Actors.split(',')[0].trim() : '';
      document.getElementById('fp-guionista').value = d.Writer || '';
      document.getElementById('fp-cover').value = d.Poster !== 'N/A' ? d.Poster : '';
    } else {
      document.getElementById('fs-titulo').value = d.Title || '';
      document.getElementById('fs-director').value = d.Director || '';
      document.getElementById('fs-anio-est').value = d.Year ? d.Year.slice(0,4) : '';
      document.getElementById('fs-protagonista').value = d.Actors ? d.Actors.split(',')[0].trim() : '';
      document.getElementById('fs-guionista').value = d.Writer || '';
      document.getElementById('fs-cover').value = d.Poster !== 'N/A' ? d.Poster : '';
    }
    document.getElementById('add-search-results').style.display = 'none';
    showToast('✓ Datos importados');
  } catch { showToast('Error al obtener detalles'); }
}

// ═══════════════════════════════════
//  WIKIPEDIA IMPORT
// ═══════════════════════════════════
async function importFromWikipedia() {
  const urlInput = document.getElementById('fp-wiki-url');
  const status   = document.getElementById('fp-wiki-status');
  const raw = urlInput.value.trim();
  if (!raw) { status.textContent = 'Pega la URL de una página de Wikipedia.'; return; }

  // Extract article title from URL
  // Supports: https://es.wikipedia.org/wiki/TITULO or https://en.wikipedia.org/wiki/TITULO
  const match = raw.match(/wikipedia\.org\/wiki\/([^?#]+)/i);
  if (!match) { status.textContent = '⚠ URL de Wikipedia no válida.'; return; }

  const articleTitle = decodeURIComponent(match[1]);
  // Detect language
  const langMatch = raw.match(/\/\/([\w-]+)\.wikipedia/);
  const lang = langMatch ? langMatch[1] : 'es';

  status.textContent = '⏳ Cargando desde Wikipedia...';

  try {
    // Use Wikipedia REST API to get page summary + infobox via action API
    const apiUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(articleTitle)}&prop=revisions&rvprop=content&rvslots=main&format=json&origin=*`;
    const res = await fetch(apiUrl);
    const json = await res.json();
    const pages = json.query?.pages || {};
    const page = Object.values(pages)[0];
    if (!page || page.missing) throw new Error('Página no encontrada');

    const wikitext = page.revisions?.[0]?.slots?.main?.['*'] || '';
    const fields = parseWikipediaInfobox(wikitext);

    // Fill form fields
    if (fields.titulo)       document.getElementById('fp-titulo').value = fields.titulo;
    if (fields.director)     document.getElementById('fp-director').value = fields.director;
    if (fields.anio)         document.getElementById('fp-anio-est').value = fields.anio;
    if (fields.duracion)     document.getElementById('fp-duracion').value = fields.duracion;
    if (fields.protagonista) document.getElementById('fp-protagonista').value = fields.protagonista;
    if (fields.guionista)    document.getElementById('fp-guionista').value = fields.guionista;
    if (fields.musica)       document.getElementById('fp-musica').value = fields.musica;
    if (fields.fotografia)   document.getElementById('fp-foto').value = fields.fotografia;
    if (fields.cover)        document.getElementById('fp-cover').value = fields.cover;
    if (fields.pais)         document.getElementById('fp-pais').value = fields.pais;
    if (fields.productora)   document.getElementById('fp-productora').value = fields.productora;
    if (fields.generos_cine) setGenerosCineSeleccionados(fields.generos_cine);

    const filled = Object.keys(fields).length;
    status.textContent = `✓ ${filled} campo${filled!==1?'s':''} importado${filled!==1?'s':''}. Revisa y edita si es necesario.`;
    status.style.color = 'var(--green)';
    showToast('✓ Datos importados de Wikipedia');
  } catch(e) {
    status.textContent = '⚠ Error al cargar. Verifica la URL e intenta de nuevo.';
    status.style.color = 'var(--red)';
  }
}

function parseWikipediaInfobox(wikitext) {
  const fields = {};
  // Extract infobox block (between {{ and }})
  const infoboxMatch = wikitext.match(/\{\{[Ff]icha de película[\s\S]*?(?=\n\}\})/i)
    || wikitext.match(/\{\{[Ii]nfobox film[\s\S]*?(?=\n\}\})/i)
    || wikitext.match(/\{\{[Ff]ilm[\s\S]*?(?=\n\}\})/i)
    || wikitext.match(/\{\{[Ii]nfobox[\s\S]*?(?=\n\}\})/i);

  const text = infoboxMatch ? infoboxMatch[0] : wikitext;

  // Helper: extract field value, stripping wiki markup
  const getField = (patterns) => {
    for (const pat of patterns) {
      const r = new RegExp(`\\|\\s*${pat}\\s*=\\s*([^\\n|\\}]+)`, 'i');
      const m = text.match(r);
      if (m) return cleanWikiText(m[1]);
    }
    return null;
  };

  const t = getField(['título','titulo','title','nombre','name']);
  if (t) fields.titulo = t;

  const d = getField(['dirección','director','directed_by','dirección']);
  if (d) fields.director = d;

  // Year: try to extract from release_date or año
  const yr = getField(['año','year','release_date','fecha de lanzamiento','fecha_de_lanzamiento']);
  if (yr) { const ym = yr.match(/\d{4}/); if(ym) fields.anio = parseInt(ym[0]); }

  const dur = getField(['duración','runtime','running_time','duracion']);
  if (dur) { const dm = dur.match(/\d+/); if(dm) fields.duracion = parseInt(dm[0]); }

  const stars = getField(['protagonista','starring','reparto','actores']);
  if (stars) fields.protagonista = stars.split(/[,·]/)[0].trim();

  const scr = getField(['guión','screenplay','guion','written_by','writer']);
  if (scr) fields.guionista = scr.split(/[,·]/)[0].trim();

  const mus = getField(['música','music','composer','musica']);
  if (mus) fields.musica = mus.split(/[,·]/)[0].trim();

  const cin = getField(['fotografía','cinematography','cinematógrafo','fotografia']);
  if (cin) fields.fotografia = cin;

  // País de producción → código ISO
  const paisRaw = getField(['país','country','pais','país_de_producción','nation']);
  if (paisRaw) {
    const PAIS_MAP = {
      'argentina':'AR','australia':'AU','austria':'AT','bélgica':'BE','belgium':'BE',
      'brasil':'BR','brazil':'BR','canadá':'CA','canada':'CA','chile':'CL','china':'CN',
      'colombia':'CO','croacia':'HR','república checa':'CZ','czech':'CZ',
      'dinamarca':'DK','denmark':'DK','egipto':'EG','egypt':'EG','finlandia':'FI','finland':'FI',
      'francia':'FR','france':'FR','alemania':'DE','germany':'DE','grecia':'GR','greece':'GR',
      'hong kong':'HK','hungría':'HU','hungary':'HU','india':'IN','indonesia':'ID',
      'irán':'IR','iran':'IR','irlanda':'IE','ireland':'IE','israel':'IL',
      'italia':'IT','italy':'IT','japón':'JP','japan':'JP','corea del sur':'KR',
      'south korea':'KR','mexico':'MX','méxico':'MX','marruecos':'MA','morocco':'MA',
      'países bajos':'NL','netherlands':'NL','nueva zelanda':'NZ','new zealand':'NZ',
      'noruega':'NO','norway':'NO','pakistan':'PK','perú':'PE','peru':'PE',
      'polonia':'PL','poland':'PL','portugal':'PT','rumanía':'RO','romania':'RO',
      'rusia':'RU','russia':'RU','sudáfrica':'ZA','south africa':'ZA',
      'españa':'ES','spain':'ES','suecia':'SE','sweden':'SE','suiza':'CH','switzerland':'CH',
      'taiwán':'TW','taiwan':'TW','tailandia':'TH','thailand':'TH',
      'turquía':'TR','turkey':'TR','ucrania':'UA','ukraine':'UA',
      'reino unido':'GB','united kingdom':'GB','gran bretaña':'GB','uk':'GB',
      'estados unidos':'US','united states':'US','usa':'US','ee. uu.':'US',
      'venezuela':'VE','vietnam':'VN','yugoslavia':'YU'
    };
    const paisLower = paisRaw.toLowerCase().replace(/['']/g,"'");
    for (const [nombre, codigo] of Object.entries(PAIS_MAP)) {
      if (paisLower.includes(nombre)) { fields.pais = codigo; break; }
    }
  }

  // Productora — preservar múltiples separadas por coma
  const prod = getField(['productora','production_company','producer','empresa_productora','distribución','production']);
  if (prod) fields.productora = cleanWikiTextList(prod);

  // Género → mapear a lista controlada
  const genRaw = getField(['género','genre','genero']);
  if (genRaw) {
    const GENERO_MAP = {
      'drama':'Drama','comedia':'Comedia','comedy':'Comedia','thriller':'Thriller',
      'terror':'Terror','horror':'Terror','ciencia ficción':'Ciencia ficción',
      'science fiction':'Ciencia ficción','sci-fi':'Ciencia ficción','animación':'Animación',
      'animation':'Animación','documental':'Documental','documentary':'Documental',
      'romance':'Romance','romantic':'Romance','acción':'Acción','action':'Acción',
      'aventura':'Aventura','adventure':'Aventura','histórico':'Histórico',
      'historical':'Histórico','historia':'Histórico','crimen':'Crimen','crime':'Crimen',
      'misterio':'Misterio','mystery':'Misterio','musical':'Musical','fantasía':'Fantasía',
      'fantasy':'Fantasía','bélico':'Bélico','war':'Bélico','guerra':'Bélico',
      'biográfico':'Biográfico','biography':'Biográfico','biographical':'Biográfico',
      'western':'Western'
    };
    const genLower = genRaw.toLowerCase();
    const generos = [];
    for (const [key, val] of Object.entries(GENERO_MAP)) {
      if (genLower.includes(key) && !generos.includes(val)) generos.push(val);
      if (generos.length >= 2) break;
    }
    if (generos.length) fields.generos_cine = generos;
  }

  // Try to get cover from image field
  const img = getField(['imagen','image','image_name','poster']);
  if (img) {
    const imgClean = img.replace(/\[\[.*?\]\]/g,'').replace(/File:|Archivo:/gi,'').trim();
    if (imgClean) {
      // Construct Wikimedia Commons thumbnail URL
      const encoded = encodeURIComponent(imgClean.replace(/ /g,'_'));
      fields.cover = `https://commons.wikimedia.org/wiki/Special:FilePath/${encoded}?width=300`;
    }
  }

  return fields;
}

function cleanWikiText(str) {
  return str
    // Plainlist / unbulleted list: extraer contenido y separar ítems con coma
    .replace(/\{\{(?:plainlist|unbulleted list|ubl|hlist)[^}]*\|([\s\S]*?)\}\}/gi, (_, inner) => {
      return inner.split(/\*|\n/).map(s => s.trim()).filter(Boolean).join(', ');
    })
    // Flatlist similar
    .replace(/\{\{flatlist\|([\s\S]*?)\}\}/gi, (_, inner) => {
      return inner.split(/\*|\n/).map(s => s.trim()).filter(Boolean).join(', ');
    })
    // Saltos de línea entre ítems (ej: líneas con * al inicio) → coma
    .replace(/\n\s*\*/g, ', ')
    // [[link|text]] → text
    .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2')
    // {{template}} → '' (después de los especiales de lista)
    .replace(/\{\{[^}]*\}\}/g, '')
    // HTML tags
    .replace(/<[^>]+>/g, '')
    // bold/italic
    .replace(/'''?/g, '')
    // Comas duplicadas
    .replace(/,\s*,/g, ',')
    .replace(/\s+/g, ' ')
    .trim();
}

// Versión especial para campos de lista (productora, país) — preserva múltiples valores
function cleanWikiTextList(str) {
  const clean = cleanWikiText(str);
  // Separar por coma, punto, &, newline y retornar primeros 3 máximo
  return clean.split(/[,&\n·]/).map(s => s.trim()).filter(s => s.length > 1).slice(0, 3).join(', ');
}
function setRating(n) { currentRating = n; updateStars(n); }
function updateStars(n) {
  document.querySelectorAll('#rating-stars .star').forEach((s, i) => s.classList.toggle('filled', i < n));
}


// ═══════════════════════════════════
//  SAFE EDIT MERGE — v154
// ═══════════════════════════════════
function mergeEntryForSafeEdit(prev, next) {
  if (!prev) return next;

  const merged = { ...prev, ...next };

  // Al editar metadatos desde el formulario general no se deben perder
  // campos operativos que no aparecen en ese formulario. El caso crítico son
  // los libros en curso: readDates/progresoPag/readingMode alimentan Control
  // de Plan, heatmaps, rachas y exportador de lectura.
  const protectedFields = [
    'readDates',
    'progresoPag',
    'readingMode',
    'notas_lista',
    'capActual',
    'capTotal',
    'temporadaActual',
    'rutas',
    'influencias',
    'historia',
    'enInventario'
  ];

  protectedFields.forEach(k => {
    const prevVal = prev[k];
    const nextVal = next[k];
    const nextMissing = nextVal === undefined || nextVal === null ||
      (Array.isArray(nextVal) && nextVal.length === 0 && Array.isArray(prevVal) && prevVal.length > 0);

    if (nextMissing && prevVal !== undefined && prevVal !== null) {
      merged[k] = prevVal;
    }
  });

  // Si un libro tiene historial diario, la última marca manda sobre una
  // edición general de metadatos. Esto evita que cambiar fecha de adquisición
  // convierta todo el avance acumulado en lectura de hoy.
  if (prev.type === 'libro' && next.type === 'libro' && Array.isArray(prev.readDates) && prev.readDates.length) {
    const ordered = prev.readDates
      .filter(r => r && (r.date || r.fecha) && Number.isFinite(Number(r.pag)))
      .sort((a, b) => String(a.date || a.fecha).localeCompare(String(b.date || b.fecha)));

    if (ordered.length) {
      const lastPag = Number(ordered[ordered.length - 1].pag);
      if (Number.isFinite(lastPag) && lastPag >= 0) {
        merged.readDates = prev.readDates;
        merged.progresoPag = lastPag;
        merged.readingMode = prev.readingMode || 'pag';
        if (merged.paginas && Number(merged.paginas) > 0) {
          merged.progreso = Math.max(0, Math.min(100, Math.round((lastPag / Number(merged.paginas)) * 100)));
        }
      }
    }
  }

  merged._updatedAt = next._updatedAt || Date.now();
  return merged;
}

// ═══════════════════════════════════
//  INVENTARIO ↔ BIBLIOTECA (v165)
// ═══════════════════════════════════
function bookHasInventoryRecord(bookId) { return loadInventory().some(x => x.linkedEntryId === bookId); }
function toggleBookInventoryQuick(bookId) {
  const book=(db.entries||[]).find(e=>e&&e.id===bookId&&e.type==='libro');
  if(!book){showToast('Libro no encontrado');return;}
  const inv=loadInventory();
  const linked=inv.filter(x=>x.linkedEntryId===bookId);
  const active=!!book.enInventario||linked.length>0;
  if(active){
    if(!confirm('¿Quitar este libro de tu inventario físico?')) return;
    book.enInventario=false;
    const nextInv=inv.filter(x=>x.linkedEntryId!==bookId);
    try{saveInventory(nextInv,false);book._updatedAt=Date.now();saveDB();}
    catch(err){console.error('[LUMEN v184] Quitar inventario:',err);showToast('⚠ No se pudo actualizar el inventario',4000);return;}
    showToast('✓ Quitado del inventario');
  }else{
    book.enInventario=true;
    book._updatedAt=Date.now();
    try{saveDB();}
    catch(err){console.error('[LUMEN v184] Agregar inventario:',err);book.enInventario=false;showToast('⚠ No se pudo actualizar el inventario',4000);return;}
    showToast('✓ Agregado al inventario');
  }
  if(typeof invalidateRecommendations==='function') invalidateRecommendations('inventario modificado');
  if(currentScreen==='library') renderLibrary();
}

function syncInventoryChipState(){const cb=document.getElementById('f-en-inventario'),chip=document.getElementById('f-inventory-chip');if(!cb||!chip)return;chip.classList.toggle('active',!!cb.checked);chip.setAttribute('aria-pressed',cb.checked?'true':'false');chip.title=cb.checked?'Quitar del inventario físico':'Agregar al inventario físico';}
function toggleInventoryChip(){const cb=document.getElementById('f-en-inventario');if(!cb)return;cb.checked=!cb.checked;syncInventoryChipState();}

function syncInventoryFromBook(book) {
  if (!book || book.type !== 'libro') return;
  let inv = loadInventory();
  const linked = inv.filter(x => x.linkedEntryId === book.id);
  let changed = false;
  if (book.enInventario) {
    if (!linked.length) {
      inv.push({inventoryId:'inv_flag_'+Date.now(),sourceId:'library_flag',titulo:book.titulo||'',autor:book.autor||'',editorial:book.editorial||'',linkedEntryId:book.id,inCart:false,_updatedAt:Date.now()});
      changed = true;
    } else {
      linked.forEach(x => {
        const titulo=book.titulo||x.titulo, autor=book.autor||x.autor, editorial=book.editorial||x.editorial;
        if (x.titulo!==titulo || x.autor!==autor || x.editorial!==editorial) {
          x.titulo=titulo; x.autor=autor; x.editorial=editorial; x._updatedAt=Date.now(); changed=true;
        }
      });
    }
  } else if (linked.length) {
    inv = inv.filter(x => x.linkedEntryId !== book.id);
    changed=true;
  }
  if (changed) saveInventory(inv,false);
}


function readingFieldsFromFinishDate(value) {
  const raw = String(value || '').split('T')[0];
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]), month = Number(m[2]);
  const names = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  if (!year || month < 1 || month > 12) return null;
  return { finishDate: raw, anio: year, mes: names[month - 1] };
}

function syncReadingMonthYearFromFinishDate(value) {
  const d = readingFieldsFromFinishDate(value);
  if (!d) {
    document.getElementById('f-mes').value='';
    document.getElementById('f-anio-lect').value='';
    return;
  }
  const mesEl = document.getElementById('f-mes');
  const anioEl = document.getElementById('f-anio-lect');
  const estadoEl = document.getElementById('f-estado');
  const progresoEl = document.getElementById('f-progreso');
  if (mesEl) mesEl.value = d.mes;
  if (anioEl) anioEl.value = d.anio;
  if (estadoEl) estadoEl.value = 'leido';
  if (progresoEl) progresoEl.value = 100;
  const pct = document.getElementById('prog-pct'); if (pct) pct.textContent = '100';
  const progressField = document.getElementById('progreso-field'); if (progressField) progressField.style.display = 'none';
}

let _jsonBookDefaultsResolver = null;
let _jsonBookDefaultsState = null;

function jsonBookDefaultsToday() {
  return typeof todaySantiagoStr === 'function' ? todaySantiagoStr() : new Date().toISOString().slice(0,10);
}

function jsonBookDefaultsShowStep(step) {
  ['language','date','origin'].forEach(name => {
    const el = document.getElementById(`json-defaults-${name}-step`);
    if (el) el.style.display = name === step ? 'block' : 'none';
  });
}

function jsonBookDefaultsFinish() {
  const result = {
    idioma: _jsonBookDefaultsState?.idioma || '',
    acquisitionDate: _jsonBookDefaultsState?.acquisitionDate || '',
    acquisitionOrigin: _jsonBookDefaultsState?.acquisitionOrigin || ''
  };
  closeModal('modal-json-book-defaults');
  const resolve = _jsonBookDefaultsResolver;
  _jsonBookDefaultsResolver = null;
  _jsonBookDefaultsState = null;
  if (resolve) resolve(result);
}

function jsonBookDefaultsNextAfterLanguage() {
  if (_jsonBookDefaultsState?.needsDate) jsonBookDefaultsShowStep('date');
  else jsonBookDefaultsFinish();
}

// Compatibilidad v199: conserva el nombre histórico, pero delega al flujo modal asíncrono de v200.
function confirmJsonBookDefaults(options = {}) {
  const onlyIfMissingLanguage = options.onlyIfMissingLanguage !== false;
  const languageMissing = !String(options.currentLanguage || '').trim();
  void onlyIfMissingLanguage; void languageMissing;
  return requestJsonBookDefaults(options);
}

function requestJsonBookDefaults(options = {}) {
  const idioma = String(options.currentLanguage || '').trim();
  const acquisitionDate = String(options.currentAcquisitionDate || '').trim();
  const acquisitionOrigin = String(options.currentAcquisitionOrigin || '').trim();
  const needsLanguage = !idioma;
  const needsDate = !acquisitionDate;
  if (!needsLanguage && !needsDate) return Promise.resolve({ idioma, acquisitionDate, acquisitionOrigin });

  return new Promise(resolve => {
    _jsonBookDefaultsResolver = resolve;
    _jsonBookDefaultsState = { idioma, acquisitionDate, acquisitionOrigin, needsLanguage, needsDate };
    openModal('modal-json-book-defaults');
    jsonBookDefaultsShowStep(needsLanguage ? 'language' : 'date');
  });
}

function bindJsonBookDefaultsModal() {
  const yesLang = document.getElementById('json-defaults-language-yes');
  const noLang = document.getElementById('json-defaults-language-no');
  const yesDate = document.getElementById('json-defaults-date-yes');
  const noDate = document.getElementById('json-defaults-date-no');
  const buy = document.getElementById('json-defaults-origin-buy');
  const gift = document.getElementById('json-defaults-origin-gift');
  if (yesLang && !yesLang.dataset.bound) {
    yesLang.dataset.bound='1'; yesLang.addEventListener('click',()=>{ if(_jsonBookDefaultsState)_jsonBookDefaultsState.idioma='Español'; jsonBookDefaultsNextAfterLanguage(); });
    noLang.addEventListener('click',()=>{ if(_jsonBookDefaultsState)_jsonBookDefaultsState.idioma=''; jsonBookDefaultsNextAfterLanguage(); });
    yesDate.addEventListener('click',()=>{ if(_jsonBookDefaultsState)_jsonBookDefaultsState.acquisitionDate=jsonBookDefaultsToday(); jsonBookDefaultsShowStep('origin'); });
    noDate.addEventListener('click',()=>{ if(_jsonBookDefaultsState){_jsonBookDefaultsState.acquisitionDate='';_jsonBookDefaultsState.acquisitionOrigin='';} jsonBookDefaultsFinish(); });
    buy.addEventListener('click',()=>{ if(_jsonBookDefaultsState)_jsonBookDefaultsState.acquisitionOrigin='compra'; jsonBookDefaultsFinish(); });
    gift.addEventListener('click',()=>{ if(_jsonBookDefaultsState)_jsonBookDefaultsState.acquisitionOrigin='regalo'; jsonBookDefaultsFinish(); });
  }
}

setTimeout(bindJsonBookDefaultsModal, 0);


// ═══════════════════════════════════
//  v204 · FECHA DE VISUALIZACIÓN DE PELÍCULAS
//  Flujo: hoy → ayer → fecha personalizada. La fecha exacta alimenta
//  también mes/año para conservar compatibilidad con estadísticas.
// ═══════════════════════════════════
function lumenLocalISODate(offsetDays=0) {
  const d = new Date();
  d.setHours(12,0,0,0);
  d.setDate(d.getDate()+offsetDays);
  const y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,'0'), day=String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}
function lumenDisplayDate(iso) {
  const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(iso||'');
}
function movieDateParts(iso) {
  const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})$/); if(!m)return null;
  const months=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  return {fecha_vista:iso, mes:months[Number(m[2])-1], anio:Number(m[1])};
}
function askMovieViewingDate() {
  return new Promise(resolve=>{
    const old=document.getElementById('lumen-movie-date-modal'); if(old)old.remove();
    const today=lumenLocalISODate(0), yesterday=lumenLocalISODate(-1);
    const wrap=document.createElement('div'); wrap.id='lumen-movie-date-modal';
    wrap.style.cssText='position:fixed;inset:0;z-index:10050;background:rgba(20,16,12,.72);display:flex;align-items:flex-end;justify-content:center;padding:0;';
    wrap.innerHTML=`<div style="width:min(680px,100%);background:var(--cream,#f7f2e8);border-top:4px solid var(--red,#8b2020);padding:26px 22px 28px;box-shadow:0 -10px 35px rgba(0,0,0,.25);font-family:var(--font-sans);">
      <div style="font-family:var(--font-serif);font-size:30px;font-weight:700;color:var(--ink);margin-bottom:8px;">Fecha de visualización</div>
      <div id="lumen-movie-date-question" style="font-size:17px;color:var(--ink2);margin-bottom:20px;line-height:1.45;"></div>
      <div id="lumen-movie-date-actions" style="display:grid;gap:10px;"></div>
    </div>`;
    document.body.appendChild(wrap);
    const q=wrap.querySelector('#lumen-movie-date-question'), a=wrap.querySelector('#lumen-movie-date-actions');
    const done=v=>{wrap.remove();resolve(v);};
    const btn=(label,fn,primary=false)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.className=primary?'btn btn-primary':'btn btn-secondary';b.style.cssText='width:100%;min-height:52px;font-size:14px;letter-spacing:1.5px;';b.onclick=fn;a.appendChild(b);};
    const custom=()=>{q.innerHTML='Selecciona la fecha en que viste la película.';a.innerHTML='';const input=document.createElement('input');input.type='date';input.className='input';input.max=today;input.value=yesterday;input.style.cssText='width:100%;margin-bottom:10px;';a.appendChild(input);btn('GUARDAR FECHA',()=>{if(!input.value){showToast('Selecciona una fecha');return;}done(input.value);},true);btn('CANCELAR · DEJAR SIN FECHA',()=>done(null));};
    const yesterdayStep=()=>{q.innerHTML=`¿La viste ayer, <strong>${lumenDisplayDate(yesterday)}</strong>?`;a.innerHTML='';btn('SÍ · GUARDAR AYER',()=>done(yesterday),true);btn('NO · ELEGIR OTRA FECHA',custom);btn('CANCELAR · DEJAR SIN FECHA',()=>done(null));};
    q.innerHTML=`¿La viste hoy, <strong>${lumenDisplayDate(today)}</strong>?`;btn('SÍ · GUARDAR HOY',()=>done(today),true);btn('NO',yesterdayStep);btn('CANCELAR · DEJAR SIN FECHA',()=>done(null));
  });
}

// ═══════════════════════════════════
//  SAVE ENTRY
// ═══════════════════════════════════
function saveEntry() {
  return lumenSafeAction("Guardar ficha", async () => {
  const lumenSaveStarted = performance.now();
  const lumenSavePhases = [];
  const lumenSaveMark = label => lumenSavePhases.push({phase:label,ms:Math.round((performance.now()-lumenSaveStarted)*10)/10});
  let entry = { id: editingId || 'e_' + Date.now(), type: currentType, notas: document.getElementById('f-notas').value };
  if (currentType === 'libro') {
    const titulo = document.getElementById('f-titulo').value.trim();
    if (!titulo) { showToast('Ingresa el título del libro'); return; }
    const submittedAuthor=document.getElementById('f-autor').value;
    const authorCheck=confirmAuthorSplitInput(submittedAuthor,titulo);
    entry = { ...entry, titulo, autor: authorCheck.author, editorial: document.getElementById('f-editorial').value,
      paginas: parseInt(document.getElementById('f-paginas').value) || 0,
      anio_pub: parseInt(document.getElementById('f-anio-pub').value) || (editingId ? (db.entries.find(e=>e.id===editingId)||{}).anio_pub||null : null),
      edicion: document.getElementById('f-edicion')?.value?.trim() || '',
      ciudad_publicacion: document.getElementById('f-ciudad-pub')?.value?.trim() || '',
      traductor: document.getElementById('f-traductor').value,
      idioma: getIdiomaValueFromForm(),
      mes: document.getElementById('f-mes').value,
      anio: parseInt(document.getElementById('f-anio-lect').value) || new Date().getFullYear(),
      finishDate: document.getElementById('f-finish-date')?.value || null,
      origen_adquisicion: document.getElementById('f-origen-adq')?.value || null,
      fecha_adquisicion: document.getElementById('f-fecha-adq')?.value || null,
      estado: document.getElementById('f-estado').value,
      progreso: parseInt(document.getElementById('f-progreso').value),
      abandono: document.getElementById('f-abandono').value.trim() || null,
      generos: getGenerosSeleccionados(),
      enInventario: !!document.getElementById('f-en-inventario')?.checked,
      inventoryContainer: !!document.getElementById('f-inventory-container')?.checked,
      historia: getGenerosSeleccionados().includes('Historia') ? getHistoriaFromForm() : null,
      poesia: getGenerosSeleccionados().includes('Poesía') && typeof getPoetryMetadataFromForm==='function' ? getPoetryMetadataFromForm() : null,
      collectionMetadata: (getGenerosSeleccionados().includes('Cuento')||getGenerosSeleccionados().includes('Poesía')) && typeof getCollectionMetadataFromForm==='function' ? getCollectionMetadataFromForm() : null,
      cuentos: getGenerosSeleccionados().includes('Cuento') && typeof getStoryCollectionMetadataFromForm==='function' ? getStoryCollectionMetadataFromForm() : null,
      cover: document.getElementById('f-cover').value };
    if(authorCheck.reviewed){entry.autorOriginalCredito=submittedAuthor;authorSplitPostcheck(entry);}
    // v203: los datos cargados por JSON siguen siendo editables. El valor visible/manual gana al guardar.
    const manualIsbn=document.getElementById('f-isbn')?.value?.trim()||'';
    const manualOriginalYear=parseInt(document.getElementById('f-anio-original')?.value)||null;
    const manualOriginalTitle=document.getElementById('f-titulo-original')?.value?.trim()||'';
    const manualOriginalPeriod=document.getElementById('f-periodo-original')?.value?.trim()||'';
    const oldBook=editingId?(db.entries||[]).find(x=>x.id===editingId&&x.type==='libro'):null;
    const finished = readingFieldsFromFinishDate(entry.finishDate);
    if(finished) {
      entry.finishDate=finished.finishDate;
      entry.mes=finished.mes;
      entry.anio=finished.anio;
      // Una fecha de término explícita implica cierre, salvo corrección manual posterior de estado.
      entry.estado='leido';entry.progreso=100;
    } else if(oldBook?.estado==='leido'&&!entry.finishDate&&entry.estado==='leido') {
      if(oldBook.finishDate){showToast('La fecha de finalización no puede quedar vacía. Selecciona una fecha para rectificarla.');return false;}
      // Compatibilidad: no inventar fechas a los libros históricos que sólo tienen mes/año.
      entry.mes=oldBook.mes||'';entry.anio=oldBook.anio||null;
    } else if(entry.estado==='leido') {
      showToast('Indica la fecha de finalización para marcar el libro como leído');return false;
    } else {
      entry.mes='';entry.anio=null;
    }
    if (editingId) { const prev=db.entries.find(e=>e.id===editingId); if(Array.isArray(prev?.containedWorkIds)&&prev.containedWorkIds.length){entry.containedWorkIds=prev.containedWorkIds.slice();entry.inventoryContainer=true;} if(prev?.bibliografia) entry.bibliografia=prev.bibliografia; if(prev?.isbn)entry.isbn=prev.isbn; if(prev?.anio_publicacion_original!=null)entry.anio_publicacion_original=prev.anio_publicacion_original; if(prev?.periodo_publicacion_inicio!=null)entry.periodo_publicacion_inicio=prev.periodo_publicacion_inicio; if(prev?.periodo_publicacion_fin!=null)entry.periodo_publicacion_fin=prev.periodo_publicacion_fin; }
    if (_pendingFormBibliography) { entry.bibliografia=_pendingFormBibliography; const bo=_pendingFormBibliography.obraOriginal||{},be=_pendingFormBibliography.edicionConsultada||{}; if(be.isbn)entry.isbn=be.isbn;if(be.editorialId)entry.editorialId=be.editorialId;if(be.traductorIds)entry.traductorIds=be.traductorIds;if(bo.anioPublicacionOriginal!=null)entry.anio_publicacion_original=Number(bo.anioPublicacionOriginal);if(bo.periodoInicio!=null)entry.periodo_publicacion_inicio=Number(bo.periodoInicio);if(bo.periodoFin!=null)entry.periodo_publicacion_fin=Number(bo.periodoFin); _pendingFormBibliography=null; }
    entry.bibliografia=entry.bibliografia||{}; entry.bibliografia.edicionConsultada=entry.bibliografia.edicionConsultada||{}; entry.bibliografia.obraOriginal=entry.bibliografia.obraOriginal||{};
    if(manualIsbn){entry.isbn=manualIsbn;entry.bibliografia.edicionConsultada.isbn=manualIsbn;}
    if(entry.anio_pub){entry.anio_edicion=entry.anio_pub;entry.bibliografia.edicionConsultada.anio=entry.anio_pub;}
    if(entry.edicion){entry.bibliografia.edicionConsultada.descripcionEdicion=entry.edicion;}
    if(entry.editorial){entry.bibliografia.edicionConsultada.editorial=entry.editorial;}
    if(entry.ciudad_publicacion){entry.bibliografia.edicionConsultada.ciudad=entry.ciudad_publicacion;}
    if(manualOriginalYear){entry.anio_publicacion_original=manualOriginalYear;entry.bibliografia.obraOriginal.anioPublicacionOriginal=manualOriginalYear;}
    if(manualOriginalTitle)entry.bibliografia.obraOriginal.tituloOriginal=manualOriginalTitle;
    if(manualOriginalPeriod){const m=manualOriginalPeriod.match(/(-?\d{1,4})\s*[–—-]\s*(-?\d{1,4})/);if(m){entry.periodo_publicacion_inicio=Number(m[1]);entry.periodo_publicacion_fin=Number(m[2]);entry.bibliografia.obraOriginal.periodoInicio=Number(m[1]);entry.bibliografia.obraOriginal.periodoFin=Number(m[2]);}}
  } else if (currentType === 'pelicula') {
    const titulo = document.getElementById('fp-titulo').value.trim();
    if (!titulo) { showToast('Ingresa el título'); return; }
    entry = { ...entry, titulo, director: document.getElementById('fp-director').value,
      anio_est: parseInt(document.getElementById('fp-anio-est').value) || null,
      duracion: parseInt(document.getElementById('fp-duracion').value) || 0,
      fotografia: document.getElementById('fp-foto').value,
      musica: document.getElementById('fp-musica').value,
      protagonista: document.getElementById('fp-protagonista').value,
      guionista: document.getElementById('fp-guionista').value,
      elenco: document.getElementById('fp-elenco').value.split('\n').map(s=>s.trim()).filter(Boolean),
      pais: document.getElementById('fp-pais').value || null,
      productora: document.getElementById('fp-productora').value.trim() || null,
      generos_cine: getGenerosCineSeleccionados(),
      autor_original: document.getElementById('fp-autor-original').value.trim(),
      obra_original: document.getElementById('fp-obra-original').value.trim(),
      mes: document.getElementById('fp-mes').value,
      anio: parseInt(document.getElementById('fp-anio-visto').value) || new Date().getFullYear(),
      cover: document.getElementById('fp-cover').value };
    // v204: sólo al crear una película nueva y sin fecha exacta previa, confirmar hoy/ayer/personalizada.
    if (!editingId) {
      const pickedDate = await askMovieViewingDate();
      const parts = movieDateParts(pickedDate);
      if (parts) { entry.fecha_vista=parts.fecha_vista; entry.mes=parts.mes; entry.anio=parts.anio; }
      else { entry.fecha_vista=null; }
    } else {
      const prevMovie=db.entries.find(e=>e.id===editingId);
      if (prevMovie?.fecha_vista) entry.fecha_vista=prevMovie.fecha_vista;
    }
  } else if (currentType === 'disco') {
    const titulo = document.getElementById('fd-titulo').value.trim();
    if (!titulo) { showToast('Ingresa el nombre del disco'); return; }
    entry = { ...entry, titulo,
      artista: document.getElementById('fd-artista').value.trim(),
      anio_pub: parseInt(document.getElementById('fd-anio-pub').value) || null,
      productor: document.getElementById('fd-productor').value.trim() || null,
      discografica: document.getElementById('fd-discografica').value.trim() || null,
      musicos: document.getElementById('fd-musicos').value.split('\n').map(s=>s.trim()).filter(Boolean),
      colaboraciones: document.getElementById('fd-colaboraciones').value.split('\n').map(s=>s.trim()).filter(Boolean),
      mes: document.getElementById('fd-mes').value,
      anio: parseInt(document.getElementById('fd-anio-escuchado').value) || new Date().getFullYear(),
      cover: document.getElementById('fd-cover').value };
  } else {
    const titulo = document.getElementById('fs-titulo').value.trim();
    if (!titulo) { showToast('Ingresa el título'); return; }
    entry = { ...entry, titulo, director: document.getElementById('fs-director').value,
      anio_est: parseInt(document.getElementById('fs-anio-est').value) || null,
      temporadas: parseInt(document.getElementById('fs-temporadas').value) || 1,
      capsPorTemp: parseInt(document.getElementById('fs-caps-por-temp').value) || null,
      minEpisodio: parseInt(document.getElementById('fs-min-episodio').value) || null,
      duracion: parseInt(document.getElementById('fs-duracion').value) || 0,
      musica: document.getElementById('fs-musica').value,
      protagonista: document.getElementById('fs-protagonista').value,
      guionista: document.getElementById('fs-guionista').value,
      elenco: document.getElementById('fs-elenco').value.split('\n').map(s=>s.trim()).filter(Boolean),
      estado: document.getElementById('fs-estado').value,
      basada: document.getElementById('fs-basada').value,
      autor_original: document.getElementById('fs-autor-original')?.value.trim() || '',
      obra_original: document.getElementById('fs-obra-original')?.value.trim() || '',
      mes: document.getElementById('fs-mes').value,
      anio: parseInt(document.getElementById('fs-anio-visto').value) || new Date().getFullYear(),
      cover: document.getElementById('fs-cover').value };
  }
  lumenSaveMark('formulario');
  if (entry.type === 'libro') {
    ensureBookCanonicalRefs(entry);
    if (typeof saveAuthorTemporalDataFromForm === 'function') saveAuthorTemporalDataFromForm(entry.autor);
  }
  lumenSaveMark('normalizacion');
  if (editingId) {
    entry._updatedAt = Date.now();
    const idx = db.entries.findIndex(e => e.id === editingId);
    if (idx >= 0) {
      const prevEntry = db.entries[idx];
      db.entries[idx] = mergeEntryForSafeEdit(prevEntry, entry);
    }
  } else {
    entry._updatedAt = Date.now();
    // Detectar duplicados — mismo título, mismo tipo
    const dupSameType = db.entries.find(e =>
      e.id !== entry.id &&
      e.type === entry.type &&
      e.titulo.trim().toLowerCase() === entry.titulo.trim().toLowerCase()
    );
    // Detectar mismo título pero distinto tipo
    const dupOtherType = db.entries.find(e =>
      e.id !== entry.id &&
      e.type !== entry.type &&
      e.titulo.trim().toLowerCase() === entry.titulo.trim().toLowerCase()
    );
    if (dupSameType) {
      const typeLabel = entry.type==='libro'?'libro':entry.type==='pelicula'?'película':entry.type==='disco'?'disco':'serie';
      if (!confirm(`Ya tienes un ${typeLabel} con el título "${entry.titulo}". ¿Añadir de todas formas?`)) return;
    } else if (dupOtherType) {
      const typeOtro = dupOtherType.type==='libro'?'libro':dupOtherType.type==='pelicula'?'película':dupOtherType.type==='disco'?'disco':'serie';
      showToast(`ℹ También tienes este título como ${typeOtro}`, 3000);
    }
    db.entries.push(entry);
  }
  lumenSaveMark('actualizar_ficha');
  if (currentType === 'libro') {
    const finalBook = db.entries.find(e => e.id === entry.id);
    syncInventoryFromBook(finalBook);
    if(finalBook&&(finalBook.generos||[]).includes('Poesía')&&typeof offerPoetryMetadataPropagation==='function')setTimeout(()=>offerPoetryMetadataPropagation(finalBook),180);
    lumenSaveMark('sincronizar_inventario');
    if(typeof invalidateRecommendations==='function') invalidateRecommendations('ficha de libro modificada');
  }
  lumenSaveMark('inventario');
  const persisted = saveDB();
  lumenSaveMark('persistencia');
  if (persisted === false) { showToast('⚠ No se confirmó el almacenamiento local; revisa el respaldo.', 5000); }
  closeModal('modal-add');
  showToast('✓ Guardado en biblioteca');
  if (currentScreen === 'home') renderHome();
  if (currentScreen === 'library') renderLibrary();
  if (currentScreen === 'year') renderYear();
  if (currentScreen === 'stats') renderStats();
  lumenSaveMark('render');
  window.__LUMEN_SAVE_PROFILES__ = (window.__LUMEN_SAVE_PROFILES__ || []).slice(-19).concat([{totalMs:Math.round((performance.now()-lumenSaveStarted)*10)/10,phases:lumenSavePhases}]);

  });
}

// ═══════════════════════════════════
//  UPDATE BOOK PROGRESS
// ═══════════════════════════════════
function updateProgress(id, val) {
  const e = db.entries.find(x => x.id === id);
  if (e) { e.progreso = parseInt(val); saveDB(); }
  document.getElementById('pp-' + id).textContent = val + '%';
  document.getElementById('pb-' + id).style.width = val + '%';
}

// ── Helper: minutos → "Xh Ym" ──────
function fmtMin(min) {
  const m = parseInt(min) || 0;
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r > 0 ? `${h}h ${r} min` : `${h}h`;
}

// ── Helper: días transcurridos del año hasta el mismo día-mes que hoy, para un año dado ──
function diasHastaHoyEnAnio(year) {
  const now = new Date();
  // Misma fecha (mes+día) pero en el año target
  const sameDate = new Date(year, now.getMonth(), now.getDate());
  const jan1 = new Date(year, 0, 1);
  return Math.max(1, Math.floor((sameDate - jan1) / 86400000) + 1);
}

// ── Helper: páginas leídas en un año dado, hasta el mismo mes/día que hoy ──
// Para el año en curso incluye libros en curso. Para años pasados sólo finalizados.
function getReadingDailyRecords() {
  const registros = [];
  (db.entries || []).filter(e => e.type === 'libro' && Array.isArray(e.readDates) && e.readDates.length > 0).forEach(libro => {
    const norm = normalizeBookReadDates(libro.readDates).filter(r => r.pag !== null).sort((a,b) => a.date.localeCompare(b.date));
    for (let i = 0; i < norm.length; i++) {
      const pags = i === 0 ? Number(norm[i].pag || 0) : Math.max(0, Number(norm[i].pag || 0) - Number(norm[i-1].pag || 0));
      if (pags <= 0) continue;
      registros.push({
        fecha: norm[i].date,
        titulo: libro.titulo || '',
        autor: libro.autor || '',
        pags,
        pagActual: norm[i].pag,
        totalPags: libro.paginas || null,
        libroId: libro.id
      });
    }
  });
  return registros.sort((a,b) => a.fecha.localeCompare(b.fecha));
}

function paginasRegistradasEnAnio(year) {
  const prefijo = String(year) + '-';
  return getReadingDailyRecords().filter(r => r.fecha.startsWith(prefijo)).reduce((s,r) => s + r.pags, 0);
}

function paginasRegistradasPorMes(year) {
  const data = Array(12).fill(0);
  getReadingDailyRecords().forEach(r => {
    if (!r.fecha.startsWith(String(year) + '-')) return;
    const mes = Number(r.fecha.slice(5,7)) - 1;
    if (mes >= 0 && mes < 12) data[mes] += r.pags;
  });
  return data;
}

// Páginas registradas hasta el mismo mes/día que hoy.
// La fuente única son las diferencias positivas del historial diario readDates.
function pagsHastaDia(year) {
  const now = new Date();
  const limite = `${year}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const prefijo = String(year) + '-';
  return getReadingDailyRecords()
    .filter(r => r.fecha.startsWith(prefijo) && r.fecha <= limite)
    .reduce((s,r) => s + r.pags, 0);
}

function diasEnAnio(year) {
  const y=Number(year); return (y%4===0 && (y%100!==0 || y%400===0)) ? 366 : 365;
}
function paginasFinalesLibrosEnAnio(year) {
  const y=Number(year);
  return (db.entries||[]).filter(e=>e&&e.type==='libro'&&e.estado==='leido'&&Number(e.anio)===y)
    .reduce((sum,e)=>sum+(Number(e.paginas)||0),0);
}
function historicoRitmoAnualAntesDe(year) {
  const y=Number(year);
  const years=[...new Set((db.entries||[]).filter(e=>e&&e.type==='libro'&&e.estado==='leido'&&Number(e.anio)<y&&Number(e.anio)>0).map(e=>Number(e.anio)))].sort((a,b)=>a-b);
  return years.map(anio=>{const paginas=paginasFinalesLibrosEnAnio(anio);return {anio,paginas,dias:diasEnAnio(anio),ritmo:paginas/diasEnAnio(anio)};}).filter(x=>x.paginas>0);
}

