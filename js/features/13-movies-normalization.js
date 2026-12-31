// ══════════════════════════════════════════════════════
//  MAPA DE PELÍCULAS — Red social cinematográfica
// ══════════════════════════════════════════════════════

const PEL_ROL_COLORS = {
  director:    '#8b2020',
  fotografia:  '#1a6b8a',
  musica:      '#6b3a8a',
  guionista:   '#2d6b3a',
  protagonista:'#c8952a',
  elenco:      '#5a5a5a',
  pelicula:    '#1a1510'
};

const PEL_ROL_EMOJI = {
  director:'🎭', fotografia:'📷', musica:'🎵',
  guionista:'✍', protagonista:'⭐', elenco:'👤'
};

let rolesActivosPel = new Set(['director','fotografia','musica','guionista','protagonista','elenco']);

function toggleRolPel(btn, rol) {
  if (rolesActivosPel.has(rol)) {
    rolesActivosPel.delete(rol);
    btn.style.opacity = '0.35';
    btn.style.background = '#fff';
    btn.style.color = 'var(--ink3)';
  } else {
    rolesActivosPel.add(rol);
    btn.style.opacity = '1';
    const colores = { director:'#8b2020', fotografia:'#1a6b8a', musica:'#6b3a8a', guionista:'#2d6b3a', protagonista:'#c8952a', elenco:'#5a5a5a' };
    btn.style.background = colores[rol]||'#333';
    btn.style.color = '#fff';
  }
  renderMapaPeliculas();
}

// Nodos contextuales activos (país, productora, género)
let nodosActivosPel = new Set();

function toggleNodoPel(btn, nodo) {
  if (nodosActivosPel.has(nodo)) {
    nodosActivosPel.delete(nodo);
    btn.style.background  = '#fff';
    btn.style.color       = 'var(--ink3)';
    btn.style.borderColor = 'var(--border)';
  } else {
    nodosActivosPel.add(nodo);
    const colores = { pais:'#1a6e3c', productora:'#8b2020', genero:'#5a3e8b' };
    btn.style.background  = colores[nodo] || 'var(--ink)';
    btn.style.color       = '#fff';
    btn.style.borderColor = colores[nodo] || 'var(--ink)';
  }
  renderMapaPeliculas();
}

const PEL_NODO_COLORS = { pais:'#1a6e3c', productora:'#8b2020', genero:'#5a3e8b' };
const PEL_NODO_EMOJI  = { pais:'🌍', productora:'🏢', genero:'🎭' };

function actualizarOpcionesPeriodo() {
  const intervalo = parseInt(document.getElementById('pel-periodo-intervalo')?.value || '5');
  const sel = document.getElementById('pel-periodo-sel');
  if (!sel) return;
  const anios = db.entries
    .filter(e => e.type === 'pelicula' && e.anio_est)
    .map(e => parseInt(e.anio_est));
  if (!anios.length) return;
  const minAnio = Math.min(...anios);
  const maxAnio = Math.max(...anios);
  const inicio  = Math.floor(minAnio / intervalo) * intervalo;
  const fin     = Math.ceil((maxAnio + 1) / intervalo) * intervalo;
  const valorActual = sel.value;
  sel.innerHTML = '<option value="todos">Todos los años</option>';
  for (let y = inicio; y < fin; y += intervalo) {
    const label = y + '–' + (y + intervalo - 1);
    const opt = document.createElement('option');
    opt.value = y + '-' + (y + intervalo - 1);
    opt.textContent = label;
    if (opt.value === valorActual) opt.selected = true;
    sel.appendChild(opt);
  }
  renderMapaPeliculas();
}

function renderMapaPeliculas() {
  const container = document.getElementById('mapa-peliculas-svg');
  const emptyDiv  = document.getElementById('pel-empty');
  const countEl   = document.getElementById('pel-count');

  d3.select('#mapa-peliculas-svg svg').remove();

  // Obtener período seleccionado
  const periodoSel = document.getElementById('pel-periodo-sel')?.value || 'todos';
  let peliculas = db.entries.filter(e => e.type === 'pelicula');

  // Inicializar opciones de período si el selector está vacío
  const periodoSelEl = document.getElementById('pel-periodo-sel');
  if (periodoSelEl && periodoSelEl.options.length <= 1 && peliculas.length) {
    actualizarOpcionesPeriodo();
    return; // actualizarOpcionesPeriodo llama a renderMapaPeliculas al final
  }

  // Filtrar por período
  if (periodoSel !== 'todos') {
    const [desde, hasta] = periodoSel.split('-').map(Number);
    peliculas = peliculas.filter(e => {
      const yr = parseInt(e.anio_est);
      return yr >= desde && yr <= hasta;
    });
  }

  if (!peliculas.length) {
    emptyDiv.style.display = 'flex';
    if (countEl) countEl.textContent = '';
    return;
  }
  emptyDiv.style.display = 'none';

  const nodeMap = new Map();
  const links   = [];
  const ROL_JERARQUIA = { protagonista: 2, elenco: 1 };

  function personaKey(nombre) {
    return nombre.toLowerCase().replace(/\s+/g,'_').replace(/[^a-z0-9_]/g,'');
  }

  function getOrCreateNode(id, label, tipo) {
    if (!nodeMap.has(id)) {
      nodeMap.set(id, { id, label, tipo, grado: 0, apariciones: [] });
    }
    return nodeMap.get(id);
  }

  function getOrCreateActorNode(nombre, rol, pelLabel) {
    const id = 'actor_' + personaKey(nombre);
    if (!nodeMap.has(id)) {
      nodeMap.set(id, { id, label: nombre, tipo: rol, grado: 0, apariciones: [] });
    }
    const node = nodeMap.get(id);
    const jerarquiaActual = ROL_JERARQUIA[node.tipo] || 0;
    const jerarquiaNueva  = ROL_JERARQUIA[rol] || 0;
    if (jerarquiaNueva > jerarquiaActual) node.tipo = rol;
    node.apariciones.push({ pelicula: pelLabel, rol });
    return node;
  }

  peliculas.forEach(pel => {
    const pelId    = 'pel_' + pel.id;
    const pelLabel = pel.titulo + (pel.anio_est ? ' (' + pel.anio_est + ')' : '');
    getOrCreateNode(pelId, pelLabel, 'pelicula');

    // Roles con nodo independiente
    const rolesIndep = {
      director:   rolesActivosPel.has('director')   ? (pel.director||'').split(/[,&]/).map(s=>s.trim()).filter(Boolean) : [],
      fotografia: rolesActivosPel.has('fotografia') ? (pel.fotografia||'').split(/[,&]/).map(s=>s.trim()).filter(Boolean) : [],
      musica:     rolesActivosPel.has('musica')     ? (pel.musica||'').split(/[,&]/).map(s=>s.trim()).filter(Boolean) : [],
      guionista:  rolesActivosPel.has('guionista')  ? (pel.guionista||'').split(/[,&]/).map(s=>s.trim()).filter(Boolean) : []
    };
    Object.entries(rolesIndep).forEach(([rol, personas]) => {
      personas.forEach(persona => {
        const pid = 'per_' + rol + '_' + personaKey(persona);
        getOrCreateNode(pid, persona, rol);
        nodeMap.get(pelId).grado++;
        nodeMap.get(pid).grado++;
        links.push({ source: pelId, target: pid, rol });
      });
    });

    // Protagonistas — nodo unificado por actor
    const protas = rolesActivosPel.has('protagonista')
      ? (pel.protagonista||'').split(/[,&]/).map(s=>s.trim()).filter(Boolean) : [];
    protas.forEach(persona => {
      const node = getOrCreateActorNode(persona, 'protagonista', pelLabel);
      nodeMap.get(pelId).grado++;
      node.grado++;
      links.push({ source: pelId, target: node.id, rol: 'protagonista' });
    });

    // Elenco — sin duplicar protagonistas
    const protasLower = protas.map(p => p.toLowerCase());
    const rawElenco = rolesActivosPel.has('elenco') && Array.isArray(pel.elenco) ? pel.elenco : [];
    rawElenco
      .filter(a => !protasLower.includes(a.trim().toLowerCase()))
      .forEach(persona => {
        const node = getOrCreateActorNode(persona, 'elenco', pelLabel);
        nodeMap.get(pelId).grado++;
        node.grado++;
        links.push({ source: pelId, target: node.id, rol: 'elenco' });
      });

    // ── Nodos contextuales (país, productora, género) ──
    if (nodosActivosPel.has('pais') && pel.pais) {
      const nid = 'ctx_pais_' + pel.pais;
      getOrCreateNode(nid, getPaisNombre(pel.pais), 'pais');
      nodeMap.get(pelId).grado++;
      nodeMap.get(nid).grado++;
      links.push({ source: pelId, target: nid, rol: 'pais' });
    }
    if (nodosActivosPel.has('productora') && pel.productora) {
      const prods = pel.productora.split(/[,&]/).map(s=>s.trim()).filter(Boolean).slice(0,3);
      prods.forEach(prod => {
        const nid = 'ctx_prod_' + prod.toLowerCase().replace(/\s+/g,'_').replace(/[^a-z0-9_]/g,'');
        getOrCreateNode(nid, prod, 'productora');
        nodeMap.get(pelId).grado++;
        nodeMap.get(nid).grado++;
        links.push({ source: pelId, target: nid, rol: 'productora' });
      });
    }
    if (nodosActivosPel.has('genero') && (pel.generos_cine||[]).length) {
      pel.generos_cine.forEach(gen => {
        const nid = 'ctx_gen_' + gen.toLowerCase().replace(/\s+/g,'_').replace(/[^a-z0-9_]/g,'');
        getOrCreateNode(nid, gen, 'genero');
        nodeMap.get(pelId).grado++;
        nodeMap.get(nid).grado++;
        links.push({ source: pelId, target: nid, rol: 'genero' });
      });
    }
  });

  const conectados = new Set();
  links.forEach(l => { conectados.add(l.source); conectados.add(l.target); });
  const nodes = [...nodeMap.values()].filter(n => conectados.has(n.id));

  // v185 — centralidad cinematográfica coherente con el significado del mapa.
  // Películas y nodos categóricos (país, productora, género) conservan tamaño fijo.
  // Los roles creativos/personales crecen por la cantidad de películas únicas conectadas.
  const CREATIVE_TYPES = new Set(['director','fotografia','musica','guionista','protagonista','elenco']);
  const CONTEXT_TYPES = new Set(['pais','productora','genero']);
  const movieCountByNode = GraphMetrics.uniqueMoviesByNode(nodes, links, 'pel_');
  nodes.forEach(n => { n.movieWeight = movieCountByNode[n.id] || 0; });
  const maxCreativeWeight = Math.max(1, ...nodes.filter(n => CREATIVE_TYPES.has(n.tipo)).map(n => n.movieWeight || 0));
  const movieNodeRadius = d => {
    if (d.tipo === 'pelicula') return 13;
    if (CONTEXT_TYPES.has(d.tipo)) return 11;
    if (CREATIVE_TYPES.has(d.tipo)) {
      // floorMax 9 evita que un mapa pequeño convierta automáticamente una sola aparición en nodo gigante.
      return GraphMetrics.sqrtRadius(d.movieWeight || 0, maxCreativeWeight, 8, 26, 9);
    }
    return 10;
  };

  if (!nodes.length) {
    emptyDiv.style.display = 'flex';
    emptyDiv.querySelector('div:last-child').textContent = 'Activa algún rol para ver la red.';
    return;
  }

  const personasCount = nodes.filter(n => !['pelicula','pais','productora','genero'].includes(n.tipo)).length;
  const ctxCount = nodes.filter(n => ['pais','productora','genero'].includes(n.tipo)).length;
  if (countEl) countEl.textContent = peliculas.length + ' películas · ' + personasCount + ' personas' + (ctxCount ? ' · ' + ctxCount + ' nodos' : '');

  const W = container.clientWidth  || 600;
  const H = container.clientHeight || 500;

  const svg = d3.select('#mapa-peliculas-svg')
    .append('svg').attr('width', W).attr('height', H);
  const g = svg.append('g');
  const pelZoom=d3.zoom().scaleExtent([0.2, 4]).on('zoom', e => g.attr('transform', e.transform));
  svg.call(pelZoom);
  svg.node().__lumenGraph={nodes,zoom:pelZoom,selection:g};

  const sim = d3.forceSimulation(nodes)
    .force('link', d3.forceLink(links).id(d=>d.id)
      .distance(d => ['pais','productora','genero'].includes(d.rol) ? 110 : d.rol==='elenco' ? 70 : 90)
      .strength(0.6))
    .force('charge', d3.forceManyBody().strength(d => {
      if (d.tipo==='pelicula') return -320;
      if (['pais','productora','genero'].includes(d.tipo)) return -280;
      return -120;
    }))
    .force('center', d3.forceCenter(W/2, H/2))
    .force('collide', d3.forceCollide().radius(d => movieNodeRadius(d) + 8));

  const linkColor = d => {
    if (['pais','productora','genero'].includes(d.rol)) return PEL_NODO_COLORS[d.rol] || '#aaa';
    return PEL_ROL_COLORS[d.rol] || '#ccc';
  };

  const link = g.append('g').selectAll('line')
    .data(links).join('line')
    .attr('stroke', linkColor)
    .attr('stroke-width', d => ['pais','productora','genero'].includes(d.rol) ? 1.5 : 1.2)
    .attr('stroke-opacity', d => ['pais','productora','genero'].includes(d.rol) ? 0.6 : 0.45)
    .attr('stroke-dasharray', d => ['pais','productora','genero'].includes(d.rol) ? '4,3' : null);

  const node = g.append('g').selectAll('g')
    .data(nodes).join('g')
    .style('cursor','pointer')
    .call(d3.drag()
      .on('start', (ev,d) => { if(!ev.active) sim.alphaTarget(0.3).restart(); d.fx=d.x; d.fy=d.y; })
      .on('drag',  (ev,d) => { d.fx=ev.x; d.fy=ev.y; })
      .on('end',   (ev,d) => { if(!ev.active) sim.alphaTarget(0); d.fx=null; d.fy=null; }));

  const esContextual = d => CONTEXT_TYPES.has(d.tipo);

  node.append('circle')
    .attr('r', d => movieNodeRadius(d))
    .attr('fill', d => {
      if (d.tipo==='pelicula') return 'var(--ink)';
      if (esContextual(d))    return PEL_NODO_COLORS[d.tipo] || '#888';
      return PEL_ROL_COLORS[d.tipo] || '#888';
    })
    .attr('stroke', d => d.tipo==='pelicula' ? 'var(--gold)' : esContextual(d) ? '#fff' : '#fff')
    .attr('stroke-width', d => d.tipo==='pelicula' ? 2 : 1.2)
    .attr('fill-opacity', 0.88);

  node.append('text')
    .attr('text-anchor','middle').attr('dominant-baseline','central')
    .attr('font-size', d => d.tipo==='pelicula' ? '10px' : esContextual(d) ? '10px' : Math.max(9,Math.min(13,8+Math.sqrt(d.movieWeight||0)*2))+'px')
    .style('pointer-events','none').style('user-select','none')
    .text(d => {
      if (d.tipo==='pelicula') return '🎬';
      if (esContextual(d))    return PEL_NODO_EMOJI[d.tipo] || '◉';
      return PEL_ROL_EMOJI[d.tipo] || '';
    });

  node.append('text')
    .attr('dy', d => movieNodeRadius(d) + 12)
    .attr('text-anchor','middle')
    .attr('font-size', d => d.tipo==='pelicula' ? '10px' : esContextual(d) ? '10px' : '9px')
    .attr('font-weight', d => (d.tipo==='pelicula' || esContextual(d)) ? '700' : '400')
    .attr('font-family', d => d.tipo==='pelicula' ? 'var(--font-serif)' : 'var(--font-sans)')
    .attr('fill', d => {
      if (d.tipo==='pelicula') return 'var(--ink)';
      if (esContextual(d))    return PEL_NODO_COLORS[d.tipo] || '#555';
      return PEL_ROL_COLORS[d.tipo] || '#555';
    })
    .style('pointer-events','none').style('user-select','none')
    .text(d => {
      const max = d.tipo==='pelicula' ? 22 : esContextual(d) ? 18 : 16;
      return d.label.length > max ? d.label.slice(0, max-1)+'…' : d.label;
    });

  const tooltip = document.getElementById('pel-tooltip');
  node.on('mouseover', (ev, d) => {
    const tipoLabel = {
      pelicula:'Película', director:'Director', fotografia:'Fotografía',
      musica:'Música', guionista:'Guionista', protagonista:'Protagonista', elenco:'Elenco',
      pais:'País', productora:'Productora', genero:'Género'
    }[d.tipo] || d.tipo;

    let html = '<strong>' + d.label + '</strong><br><span style="opacity:0.7;font-size:10px;">' + tipoLabel + '</span>';
    if (CREATIVE_TYPES.has(d.tipo)) {
      const w = d.movieWeight || 0;
      html += '<br><span style="font-size:10px;color:#e6bd58;font-weight:700;">Centralidad: ' + w + ' película' + (w===1?'':'s') + ' conectada' + (w===1?'':'s') + '</span>';
    } else if (esContextual(d)) {
      const w = d.movieWeight || 0;
      html += '<br><span style="font-size:10px;opacity:.7;">' + w + ' película' + (w===1?'':'s') + ' · tamaño fijo</span>';
    }

    if (esContextual(d)) {
      const relacionadas = peliculas.filter(p => {
        if (d.tipo==='pais')       return getPaisNombre(p.pais||'') === d.label || p.pais === d.label;
        if (d.tipo==='productora') return (p.productora||'').split(/[,\/]/)[0].trim() === d.label;
        if (d.tipo==='genero')     return (p.generos_cine||[]).includes(d.label);
        return false;
      });
      if (relacionadas.length) {
        html += '<div style="margin-top:5px;border-top:1px solid rgba(255,255,255,0.2);padding-top:4px;font-size:10px;opacity:0.85;">';
        relacionadas.slice(0,5).forEach(p => { html += '<div>🎬 ' + p.titulo + (p.anio_est?' ('+p.anio_est+')':'') + '</div>'; });
        if (relacionadas.length > 5) html += '<div>…y ' + (relacionadas.length-5) + ' más</div>';
        html += '</div>';
      }
    } else if (d.apariciones && d.apariciones.length > 0) {
      html += '<div style="margin-top:6px;border-top:1px solid rgba(255,255,255,0.2);padding-top:5px;">';
      d.apariciones.forEach(ap => {
        const apRol = ap.rol === 'protagonista' ? '⭐ Protagonista' : '👤 Elenco';
        html += '<div style="font-size:10px;opacity:0.85;margin-top:2px;">' + apRol + ' en <em>' + ap.pelicula + '</em></div>';
      });
      html += '</div>';
    }

    tooltip.innerHTML = html;
    tooltip.style.display = 'block';
  })
  .on('mousemove', ev => {
    tooltip.style.left = (ev.clientX + 14) + 'px';
    tooltip.style.top  = (ev.clientY - 10) + 'px';
  })
  .on('mouseout', () => { tooltip.style.display = 'none'; });

  sim.on('tick', () => {
    link
      .attr('x1', d=>d.source.x).attr('y1', d=>d.source.y)
      .attr('x2', d=>d.target.x).attr('y2', d=>d.target.y);
    node.attr('transform', d=>'translate(' + d.x + ',' + d.y + ')');
  });
}


// ══════════════════════════════════════════════════════
//  MÓDULO DE NORMALIZACIÓN — Jaro-Winkler deduplication
// ══════════════════════════════════════════════════════

const NORM_BLACKLIST_KEY = 'lumen_norm_blacklist_v1';

function loadNormBlacklist() {
  try { const r = localStorage.getItem(NORM_BLACKLIST_KEY); return r ? JSON.parse(r) : []; }
  catch { return []; }
}
function saveNormBlacklist(list, localOnly) {
  safeLocalSetItem(NORM_BLACKLIST_KEY, JSON.stringify(list));
  if (!localOnly && currentUser) {
    clearTimeout(_saveDebounceTimer);
    _saveDebounceTimer = setTimeout(() => syncToFirestore(), 800);
  }
}

let normBlacklist = loadNormBlacklist(); // array de strings "nombre1||nombre2"
let normScope = 'autores';
let normThreshold = 0.85;

// ── Jaro-Winkler ──
function jaroSimilarity(s1, s2) {
  if (s1 === s2) return 1;
  const len1 = s1.length, len2 = s2.length;
  const matchDist = Math.floor(Math.max(len1, len2) / 2) - 1;
  if (matchDist < 0) return 0;
  const s1Matches = new Array(len1).fill(false);
  const s2Matches = new Array(len2).fill(false);
  let matches = 0, transpositions = 0;
  for (let i = 0; i < len1; i++) {
    const start = Math.max(0, i - matchDist);
    const end   = Math.min(i + matchDist + 1, len2);
    for (let j = start; j < end; j++) {
      if (s2Matches[j] || s1[i] !== s2[j]) continue;
      s1Matches[i] = s2Matches[j] = true;
      matches++;
      break;
    }
  }
  if (!matches) return 0;
  let k = 0;
  for (let i = 0; i < len1; i++) {
    if (!s1Matches[i]) continue;
    while (!s2Matches[k]) k++;
    if (s1[i] !== s2[k]) transpositions++;
    k++;
  }
  return (matches/len1 + matches/len2 + (matches - transpositions/2)/matches) / 3;
}

function jaroWinkler(s1, s2) {
  const jaro = jaroSimilarity(s1, s2);
  let prefix = 0;
  for (let i = 0; i < Math.min(4, Math.min(s1.length, s2.length)); i++) {
    if (s1[i] === s2[i]) prefix++; else break;
  }
  return jaro + prefix * 0.1 * (1 - jaro);
}

function normStr(s) {
  return (s||'').toLowerCase()
    .replace(/[.,;:]/g, '')   // quitar puntuación
    .replace(/\s+/g, ' ')     // normalizar espacios
    .trim();
}

function blacklistKey(a, b) {
  return [a,b].sort().join('||');
}

function isBlacklisted(a, b) {
  return normBlacklist.includes(blacklistKey(a, b));
}

// ── Extraer todos los nombres por scope ──
function extractNombres(scope) {
  const nombres = new Map();
  if (scope === 'autores') {
    allKnownEntityNames('aut').forEach(x=>{ if(x?.name){const k=normStr(x.name);if(!nombres.has(k))nombres.set(k,x.name);} });
  } else if (scope === 'libros') {
    (db.entries||[]).filter(e=>e.type==='libro').forEach(e=>{if(e.titulo){const k=normStr(e.titulo);if(!nombres.has(k))nombres.set(k,e.titulo);}});
    (mapas.influencias||[]).forEach(r=>[r.obra,r.libro_ref,r.destino_titulo].filter(Boolean).forEach(n=>{const k=normStr(n);if(!nombres.has(k))nombres.set(k,n);}));
  } else {
    const campos = ['director','fotografia','musica','guionista','protagonista'];
    db.entries.filter(e => e.type === 'pelicula' || e.type === 'serie').forEach(e => {
      campos.forEach(c => { if (!e[c]) return; e[c].split(/[,&]/).map(x=>x.trim()).filter(Boolean).forEach(nombre=>{const k=normStr(nombre);if(!nombres.has(k))nombres.set(k,nombre);}); });
      (Array.isArray(e.elenco)?e.elenco:[]).forEach(nombre=>{const k=normStr(nombre);if(!nombres.has(k))nombres.set(k,nombre);});
    });
  }
  return [...nombres.values()];
}

// ── Detectar pares similares ──
function detectarPares(nombres, threshold) {
  const pares = [];
  for (let i = 0; i < nombres.length; i++) {
    for (let j = i + 1; j < nombres.length; j++) {
      const a = nombres[i], b = nombres[j];
      if (isBlacklisted(a, b)) continue;
      const score = jaroWinkler(normStr(a), normStr(b));
      if (score >= threshold && score < 1) {
        pares.push({ a, b, score });
      }
    }
  }
  // Ordenar: primero los más similares
  return pares.sort((x, y) => y.score - x.score);
}

// ── Aplicar unificación: reemplaza nombre b → a en todos los datos ──
function aplicarUnificacion(canonico, reemplazar) {
  if(normScope==='libros'){
    let changed=0;
    (db.entries||[]).filter(e=>e.type==='libro').forEach(e=>{if(normStr(e.titulo)===normStr(reemplazar)){e.titulo=canonico;e._updatedAt=Date.now();changed++;}});
    (mapas.influencias||[]).forEach(r=>{['obra','libro_ref','destino_titulo'].forEach(k=>{if(normStr(r[k])===normStr(reemplazar)){r[k]=canonico;changed++;}});});
    (mapas.rutas||[]).forEach(r=>{if(normStr(r.origen)===normStr(reemplazar)){r.origen=canonico;changed++;}if(normStr(r.destino)===normStr(reemplazar)){r.destino=canonico;changed++;}});
    saveDB();saveMapas();showToast(`✓ Obra normalizada · ${changed} referencia(s) actualizadas`);runNormalizacion();return;
  }
  const campos = ['director','fotografia','musica','guionista','protagonista'];

  db.entries.filter(e => e.type === 'pelicula' || e.type === 'serie').forEach(e => {
    let modificado = false;
    campos.forEach(c => {
      if (!e[c]) return;
      const partes = e[c].split(/([,&])/).map(s => {
        const trimmed = s.trim();
        if (normStr(trimmed) === normStr(reemplazar)) { modificado = true; return canonico; }
        return trimmed;
      });
      if (modificado) e[c] = partes.join('');
    });
    if (Array.isArray(e.elenco)) {
      e.elenco = e.elenco.map(n => normStr(n) === normStr(reemplazar) ? canonico : n);
    }
    if (modificado || true) e._updatedAt = Date.now();
  });

  // Influencias y rutas
  (mapas.influencias||[]).forEach(inf => {
    if (normStr(inf.origen)  === normStr(reemplazar)) inf.origen  = canonico;
    if (normStr(inf.destino) === normStr(reemplazar)) inf.destino = canonico;
  });
  (mapas.rutas||[]).forEach(r => {
    if (normStr(r.origen)  === normStr(reemplazar)) r.origen  = canonico;
    if (normStr(r.destino) === normStr(reemplazar)) r.destino = canonico;
  });

  saveDB();
  saveMapas();
  showToast('✓ Unificado: "' + reemplazar + '" → "' + canonico + '"');
  runNormalizacion();
}

// ── UI ──
function setNormScope(scope, btn) {
  normScope = scope;
  document.querySelectorAll('.norm-scope-btn').forEach(b => {
    b.style.background = '#fff';
    b.style.color = 'var(--ink3)';
    b.style.borderColor = 'var(--border)';
  });
  btn.style.background = 'var(--ink)';
  btn.style.color = '#fff';
  btn.style.borderColor = 'var(--ink)';
  document.getElementById('norm-pares-lista').innerHTML = '';
  document.getElementById('norm-count').textContent = '';
  document.getElementById('norm-empty').style.display = 'flex';
}

function onNormThresholdChange(val) {
  normThreshold = parseInt(val) / 100;
  document.getElementById('norm-threshold-val').textContent = val + '%';
}

function initNormalizacion() {
  switchNormTab('duplicados');
  actualizarBlacklistUI();
}

function runNormalizacion() {
  const lista=document.getElementById('norm-pares-lista'), empty=document.getElementById('norm-empty'), countEl=document.getElementById('norm-count');
  let pares=[];
  if(normScope==='autores'){
    const rows=typeof authorIdentityRowsV208==='function'?authorIdentityRowsV208():[];
    for(let i=0;i<rows.length;i++) for(let j=i+1;j<rows.length;j++){
      if(rows[i].id===rows[j].id) continue;
      const score=jaroWinkler(normStr(rows[i].name),normStr(rows[j].name));
      if(score>=normThreshold && !isBlacklisted(rows[i].name,rows[j].name)) pares.push({a:rows[i].name,b:rows[j].name,score,idA:rows[i].id,idB:rows[j].id});
    }
    pares.sort((x,y)=>y.score-x.score);
  } else pares=detectarPares(extractNombres(normScope),normThreshold);
  if(!pares.length){empty.style.display='flex';empty.querySelector('div:last-child').innerHTML='Sin duplicados detectados<br>con el umbral actual.';lista.innerHTML='';countEl.textContent='';return;}
  empty.style.display='none'; countEl.textContent=pares.length+' par'+(pares.length!==1?'es':'')+' detectado'+(pares.length!==1?'s':'');
  const isAuthor=normScope==='autores', noun=isAuthor?'persona':(normScope==='libros'?'obra':'persona');
  lista.innerHTML=pares.map(par=>{const pct=Math.round(par.score*100),zona=pct>=92?'#2d6b3a':'#c8952a',label=pct>=92?'Alta':'Media';
    const a=String(par.a).replace(/'/g,"\'"),b=String(par.b).replace(/'/g,"\'");
    const mergeA=isAuthor?`mergeCanonicalAuthorsDirectV209('${par.idB}','${par.idA}')`:`aplicarUnificacion('${a}','${b}')`;
    const mergeB=isAuthor?`mergeCanonicalAuthorsDirectV209('${par.idA}','${par.idB}')`:`aplicarUnificacion('${b}','${a}')`;
    return `<div style="border:1.5px solid var(--border);border-radius:6px;padding:12px;margin-bottom:10px;background:#fff;">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;"><span style="background:${zona};color:#fff;font-size:9px;font-weight:700;padding:2px 6px;border-radius:3px;">${label} ${pct}%</span><span style="font-size:11px;color:var(--ink4);">¿Es la misma ${noun}?</span></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
        <button onclick="${mergeA}" style="padding:8px;border:2px solid var(--gold);border-radius:4px;background:var(--cream2);font-family:var(--font-serif);font-size:13px;font-weight:700;cursor:pointer;">✓ ${escapeHtml(par.a)}</button>
        <button onclick="${mergeB}" style="padding:8px;border:2px solid var(--gold);border-radius:4px;background:var(--cream2);font-family:var(--font-serif);font-size:13px;font-weight:700;cursor:pointer;">✓ ${escapeHtml(par.b)}</button>
      </div>
      ${isAuthor?`<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;"><button class="btn btn-secondary btn-sm" onclick="editCanonicalAuthorNameV209('${par.idA}')">✏ Editar nombre</button><button class="btn btn-secondary btn-sm" onclick="editCanonicalAuthorNameV209('${par.idB}')">✏ Editar nombre</button></div>`:''}
      <button onclick="descartarPar('${a}','${b}')" style="width:100%;padding:6px;border:1.5px solid var(--border);border-radius:4px;background:#fff;font-size:10px;color:var(--ink4);cursor:pointer;font-weight:700;">🚫 No es la misma ${noun}</button></div>`;}).join('');
}

function descartarPar(a, b) {
  const key = blacklistKey(a, b);
  if (!normBlacklist.includes(key)) {
    normBlacklist.push(key);
    saveNormBlacklist(normBlacklist);
  }
  actualizarBlacklistUI();
  runNormalizacion();
}

function toggleNormListaNegra() {
  const panel = document.getElementById('norm-blacklist-panel');
  panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
}

function actualizarBlacklistUI() {
  const countEl = document.getElementById('norm-blacklist-count');
  const listaEl = document.getElementById('norm-blacklist-lista');
  if (countEl) countEl.textContent = normBlacklist.length;
  if (!listaEl) return;
  if (!normBlacklist.length) {
    listaEl.innerHTML = '<span style="color:var(--ink4);font-style:italic;">Sin pares descartados.</span>';
    return;
  }
  listaEl.innerHTML = normBlacklist.map((key, idx) => {
    const [a, b] = key.split('||');
    return `<div style="display:flex;align-items:center;justify-content:space-between;padding:4px 0;border-bottom:1px solid var(--border);">
      <span>"${a}" / "${b}"</span>
      <button onclick="restaurarPar(${idx})" style="border:none;background:none;cursor:pointer;font-size:10px;color:var(--ink4);padding:2px 4px;">↩ Restaurar</button>
    </div>`;
  }).join('');
}

function restaurarPar(idx) {
  normBlacklist.splice(idx, 1);
  saveNormBlacklist(normBlacklist);
  actualizarBlacklistUI();
  showToast('Par restaurado');
}



// ══════════════════════════════════════════════════════
//  EDITORIALES — normalización canónica v201
// ══════════════════════════════════════════════════════
const PUBLISHER_NORM_BLACKLIST_KEY = 'lumen_publisher_norm_blacklist_v1';
let publisherNormThreshold = 85;

function publisherComparableText(value) {
  return canonicalText(value)
    .replace(/^(editorial|editoriales|ediciones|edicion)\s+/,'')
    .replace(/(s\.?a\.?|ltda\.?|spa|s\.?l\.?|e\.?i\.?r\.?l\.?)$/,'')
    .replace(/\s+/g,' ').trim();
}
function publisherSimilarity(a,b) {
  const x=publisherComparableText(a), y=publisherComparableText(b);
  if(!x||!y) return 0;
  if(x===y) return 1;
  return entitySimilarity(x,y);
}
function publisherNormBlacklist() {
  try { return JSON.parse(localStorage.getItem(PUBLISHER_NORM_BLACKLIST_KEY)||'[]'); } catch { return []; }
}
function savePublisherNormBlacklist(list) { safeLocalSetItem(PUBLISHER_NORM_BLACKLIST_KEY,JSON.stringify(list||[]),{prune:true}); }
function publisherPairKey(a,b) { return [canonicalText(a),canonicalText(b)].sort().join('||'); }
function publisherUsageRows() {
  const map=new Map();
  (db.entries||[]).filter(e=>e&&e.type==='libro'&&String(e.editorial||'').trim()).forEach(e=>{
    const name=String(e.editorial).trim(), key=canonicalText(name);
    if(!map.has(key)) map.set(key,{name,count:0,ids:[]});
    const row=map.get(key); row.count++; row.ids.push(e.id);
  });
  return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name,'es'));
}
function publisherNormalizationPairs() {
  const rows=publisherUsageRows(), blacklist=new Set(publisherNormBlacklist()), out=[];
  for(let i=0;i<rows.length;i++) for(let j=i+1;j<rows.length;j++) {
    const a=rows[i],b=rows[j], key=publisherPairKey(a.name,b.name);
    if(blacklist.has(key)) continue;
    const sim=publisherSimilarity(a.name,b.name);
    if(sim*100>=publisherNormThreshold) out.push({a,b,sim});
  }
  return out.sort((x,y)=>y.sim-x.sim || (y.a.count+y.b.count)-(x.a.count+x.b.count));
}
function onPublisherThresholdChange(value) {
  publisherNormThreshold=Number(value)||85;
  const el=document.getElementById('publisher-threshold-val'); if(el) el.textContent=publisherNormThreshold+'%';
}
function publisherEscape(value){return String(value||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function publisherInlineArg(value){return String(value||'').replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/&/g,'&amp;').replace(/</g,'&lt;');}
function runPublisherNormalization() {
  const list=document.getElementById('publisher-normalization-list'), count=document.getElementById('publisher-normalization-count');
  if(!list) return;
  const pairs=publisherNormalizationPairs();
  if(count) count.textContent=`${pairs.length} coincidencia${pairs.length===1?'':'s'}`;
  if(!pairs.length) { list.innerHTML='<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;gap:8px;color:var(--ink4);"><div style="font-size:30px;">✓</div><div style="font-size:13px;font-style:italic;text-align:center;">No hay editoriales equivalentes<br>sobre el umbral actual.</div></div>'; return; }
  list.innerHTML=pairs.map((p,idx)=>`<div style="border:1px solid var(--border);border-radius:6px;background:#fff;padding:12px;margin-bottom:10px;">
    <div style="display:flex;align-items:flex-start;gap:12px;">
      <div style="font-family:var(--font-serif);font-size:22px;color:var(--gold);min-width:54px;">${Math.round(p.sim*100)}%</div>
      <div style="flex:1;min-width:0;">
        <div style="font-size:13px;font-weight:700;">${publisherEscape(p.a.name)} <span style="font-weight:400;color:var(--ink4);">· ${p.a.count} libro${p.a.count===1?'':'s'}</span></div>
        <div style="font-size:13px;font-weight:700;margin-top:5px;">${publisherEscape(p.b.name)} <span style="font-weight:400;color:var(--ink4);">· ${p.b.count} libro${p.b.count===1?'':'s'}</span></div>
        <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:10px;">
          <button class="btn btn-secondary btn-sm" style="width:auto;" onclick="mergePublisherNames('${publisherInlineArg(p.b.name)}','${publisherInlineArg(p.a.name)}')">Usar “${publisherEscape(p.a.name)}”</button>
          <button class="btn btn-secondary btn-sm" style="width:auto;" onclick="mergePublisherNames('${publisherInlineArg(p.a.name)}','${publisherInlineArg(p.b.name)}')">Usar “${publisherEscape(p.b.name)}”</button>
          <button class="btn btn-secondary btn-sm" style="width:auto;color:var(--ink4);" onclick="discardPublisherPair('${publisherInlineArg(p.a.name)}','${publisherInlineArg(p.b.name)}')">No son iguales</button>
        </div>
      </div>
    </div>
  </div>`).join('');
}
function exactCanonicalPublisherByName(name,catalog) {
  const norm=canonicalText(name), c=catalog||loadCanonicalEntities();
  return Object.values(c.publishers||{}).find(e=>canonicalText(e?.nombreCanonico)===norm) || null;
}
function mergePublisherNames(sourceName,targetName){
  return lumenRunManualNormMerge('editoriales',sourceName,targetName);
}
function discardPublisherPair(a,b) {
  const list=publisherNormBlacklist(), key=publisherPairKey(a,b); if(!list.includes(key)) list.push(key); savePublisherNormBlacklist(list); runPublisherNormalization();
}

// ══════════════════════════════════════════════════════
//  ELENCOS PENDIENTES
// ══════════════════════════════════════════════════════

let elencTipoActual = 'pelicula';
let elencPendientes = [];
let elencIdSeleccionado = null; // guardamos ID en lugar de índice

function switchNormTab(tab) {
  if (tab==='dividir') { switchNormTab('nombres'); switchManualNormView('dividir'); return; }
  document.getElementById('norm-sub-duplicados').style.display = tab==='duplicados' ? 'flex' : 'none';
  document.getElementById('norm-sub-elencos').style.display    = tab==='elencos'    ? 'flex' : 'none';
  document.getElementById('norm-sub-idiomas').style.display='none';
  const nombresPanel=document.getElementById('norm-sub-nombres');if(nombresPanel)nombresPanel.style.display=tab==='nombres'?'flex':'none';
  document.getElementById('norm-sub-editoriales').style.display='none';
  document.getElementById('norm-sub-libros').style.display     = tab==='libros'     ? 'flex' : 'none';

  const textosPanel=document.getElementById('norm-sub-textos'); if(textosPanel) textosPanel.style.display=tab==='textos'?'flex':'none';
  ['duplicados','elencos','nombres','libros','textos'].forEach(t => {
    const btn = document.getElementById('norm-tab-' + t);
    if (!btn) return;
    btn.style.color        = t === tab ? 'var(--gold)' : 'var(--ink4)';
    btn.style.borderBottom = t === tab ? '2px solid var(--gold)' : '2px solid transparent';
  });
  if (tab === 'elencos') {
    elencIdSeleccionado = null;
    // Sincronizar estado visual de botones de tipo con elencTipoActual
    document.querySelectorAll('.elenco-tipo-btn').forEach(b => {
      const esTipo = b.id === 'elenco-tipo-' + elencTipoActual;
      b.style.background  = esTipo ? 'var(--ink)' : '#fff';
      b.style.color       = esTipo ? '#fff' : 'var(--ink3)';
      b.style.borderColor = esTipo ? 'var(--ink)' : 'var(--border)';
    });
    renderElencoPendientes();
  }
  if (tab === 'idiomas') initIdiomasTab();
  if (tab === 'editoriales') runPublisherNormalization();
  if (tab === 'libros') renderIncompleteBibliographyBooks();
  if (tab === 'nombres') { setManualNormType(_manualNormType); switchManualNormView('merge'); }
  if (tab === 'textos' && typeof renderMissingQuotedTextsV210==='function') renderMissingQuotedTextsV210();
}

function setElencTipo(tipo, btn) {
  elencTipoActual = tipo;
  document.querySelectorAll('.elenco-tipo-btn').forEach(b => {
    b.style.background  = '#fff';
    b.style.color       = 'var(--ink3)';
    b.style.borderColor = 'var(--border)';
  });
  btn.style.background  = 'var(--ink)';
  btn.style.color       = '#fff';
  btn.style.borderColor = 'var(--ink)';
  elencIdSeleccionado = null;
  renderElencoPendientes();
}

function renderElencoPendientes(focusId) {
  const tipo = elencTipoActual;
  elencPendientes = db.entries.filter(e => {
    if (tipo !== 'todos' && e.type !== tipo) return false;
    if (e.type !== 'pelicula' && e.type !== 'serie') return false;
    return !(Array.isArray(e.elenco) && e.elenco.length > 0);
  }).sort((a, b) => (a.titulo||'').localeCompare(b.titulo||''));

  const countEl = document.getElementById('elenco-pending-count');
  const listaEl = document.getElementById('elenco-lista');
  const emptyEl = document.getElementById('elenco-lista-empty');
  if (!listaEl || !emptyEl) return;

  if (countEl) countEl.textContent = elencPendientes.length + ' pendiente' + (elencPendientes.length !== 1 ? 's' : '');

  if (!elencPendientes.length) {
    listaEl.innerHTML = '';
    emptyEl.style.display = 'block';
    mostrarEditorElenco(null);
    elencIdSeleccionado = null;
    return;
  }
  emptyEl.style.display = 'none';

  listaEl.innerHTML = elencPendientes.map((e, idx) => {
    const icono = e.type === 'pelicula' ? '🎬' : '📺';
    const anio  = e.anio_est ? ' · ' + e.anio_est : '';
    const dir   = e.director ? '<div style="font-size:10px;color:var(--ink4);margin-top:1px;">' + e.director + '</div>' : '';
    return `<div class="elenco-item" id="elenco-item-${e.id}"
      onclick="seleccionarElencoItem('${e.id}')"
      style="padding:10px 14px;cursor:pointer;border-bottom:1px solid var(--border);border-left:3px solid transparent;transition:background 0.15s;">
      <div style="display:flex;align-items:baseline;gap:6px;">
        <span style="font-size:11px;">${icono}</span>
        <span style="font-family:var(--font-serif);font-size:13px;font-weight:700;line-height:1.3;">${e.titulo}</span>
        <span style="font-size:10px;color:var(--ink4);">${anio}</span>
      </div>
      ${dir}
    </div>`;
  }).join('');

  // Determinar qué ítem mostrar
  let idParaMostrar = focusId || elencIdSeleccionado;
  // Verificar que sigue en la lista
  if (idParaMostrar && !elencPendientes.find(e => e.id === idParaMostrar)) {
    idParaMostrar = null;
  }
  // Si no hay ninguno válido, tomar el primero
  if (!idParaMostrar && elencPendientes.length > 0) {
    idParaMostrar = elencPendientes[0].id;
  }
  if (idParaMostrar) seleccionarElencoItem(idParaMostrar);
}

function seleccionarElencoItem(id) {
  elencIdSeleccionado = id;
  const entry = elencPendientes.find(e => e.id === id);
  // Highlight
  document.querySelectorAll('.elenco-item').forEach(el => {
    const esEste = el.id === 'elenco-item-' + id;
    el.style.background = esEste ? 'var(--cream2)' : '';
    el.style.borderLeft = esEste ? '3px solid var(--gold)' : '3px solid transparent';
  });
  // Scroll al item
  const itemEl = document.getElementById('elenco-item-' + id);
  if (itemEl) itemEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  mostrarEditorElenco(entry || null);
}

function mostrarEditorElenco(entry) {
  const editorEmpty = document.getElementById('elenco-editor-empty');
  const editorForm  = document.getElementById('elenco-editor-form');
  const infoEl      = document.getElementById('elenco-editor-info');
  const textarea    = document.getElementById('elenco-editor-textarea');
  if (!editorEmpty || !editorForm) return;

  if (!entry) {
    editorEmpty.style.display = 'flex';
    editorForm.style.display  = 'none';
    return;
  }

  editorEmpty.style.display = 'none';
  editorForm.style.display  = 'flex';

  const anio     = entry.anio_est ? ' (' + entry.anio_est + ')' : '';
  const director = entry.director     ? '<span style="font-size:11px;color:var(--ink4);">Dir: ' + entry.director + '</span>' : '';
  const prota    = entry.protagonista ? '<span style="font-size:11px;color:var(--ink4);">⭐ ' + entry.protagonista + '</span>' : '';

  if (infoEl) infoEl.innerHTML = `
    <div style="font-family:var(--font-serif);font-size:15px;font-weight:700;">${entry.titulo}${anio}</div>
    <div style="display:flex;gap:12px;margin-top:4px;flex-wrap:wrap;">${director}${prota}</div>`;

  if (textarea) {
    textarea.value = Array.isArray(entry.elenco) ? entry.elenco.join('\n') : '';
    textarea.focus();
  }
}

function guardarElencoEditor() {
  return lumenSafeAction("Guardar elenco", () => {
  if (!elencIdSeleccionado) return;
  const entry    = elencPendientes.find(e => e.id === elencIdSeleccionado);
  if (!entry) return;
  const textarea = document.getElementById('elenco-editor-textarea');
  const lineas   = textarea.value.split('\n').map(s => s.trim()).filter(Boolean);
  if (!lineas.length) { showToast('Escribe al menos un actor'); return; }

  // Actualizar db.entries en memoria Y en localStorage
  const dbIdx = db.entries.findIndex(e => e.id === entry.id);
  if (dbIdx >= 0) {
    db.entries[dbIdx].elenco     = lineas;
    db.entries[dbIdx]._updatedAt = Date.now();
    // Guardar en localStorage inmediatamente
    persistDBLocal();
    // Sync a Firestore con debounce largo para no saturar
    if (currentUser) {
      clearTimeout(_saveDebounceTimer);
      _saveDebounceTimer = setTimeout(() => { setSyncStatus('syncing'); syncToFirestore(); }, 5000);
    }
    showToast('✓ ' + entry.titulo);
  }

  // Calcular ID del siguiente ANTES de re-renderizar
  const idxActual   = elencPendientes.findIndex(e => e.id === elencIdSeleccionado);
  const siguiente   = elencPendientes[idxActual + 1];
  const siguienteId = siguiente ? siguiente.id : (elencPendientes[0]?.id !== entry.id ? elencPendientes[0]?.id : null);

  elencIdSeleccionado = null;
  renderElencoPendientes(siguienteId);

  });
}

function saltarElencoEditor() {
  if (!elencIdSeleccionado) return;
  const idxActual   = elencPendientes.findIndex(e => e.id === elencIdSeleccionado);
  const siguiente   = elencPendientes[idxActual + 1] || elencPendientes[0];
  if (siguiente && siguiente.id !== elencIdSeleccionado) {
    seleccionarElencoItem(siguiente.id);
  }
}


// ══════════════════════════════════════════════════════
//  NORMALIZACIÓN DE IDIOMAS
// ══════════════════════════════════════════════════════

const IDIOMAS_APROBADOS_KEY = 'lumen_idiomas_aprobados_v1';

// Valores canónicos por defecto
const IDIOMAS_DEFAULT = ['Español','Inglés','Francés','Portugués','Alemán','Italiano','Japonés','Chino','Ruso','Árabe','Catalán','Galego'];

function loadIdiomasAprobados() {
  try {
    const r = localStorage.getItem(IDIOMAS_APROBADOS_KEY);
    return r ? JSON.parse(r) : [...IDIOMAS_DEFAULT];
  } catch { return [...IDIOMAS_DEFAULT]; }
}

function saveIdiomasAprobados(lista, localOnly) {
  safeLocalSetItem(IDIOMAS_APROBADOS_KEY, JSON.stringify(lista));
  if (!localOnly && currentUser) {
    clearTimeout(_saveDebounceTimer);
    _saveDebounceTimer = setTimeout(() => syncToFirestore(), 800);
  }
}

let idiomasAprobados = loadIdiomasAprobados();

function initIdiomasTab() {
  renderIdiomasAprobados();
  // No auto-analiza, el usuario pulsa el botón
  const countEl = document.getElementById('idiomas-count');
  if (countEl) countEl.textContent = '';
}

function runIdiomasAnalisis() {
  // Recopilar todos los idiomas distintos en libros
  const mapaValores = new Map(); // valor_normalizado → { original, count, libros[] }

  db.entries.filter(e => e.type === 'libro' && e.idioma && e.idioma.trim()).forEach(e => {
    const raw  = e.idioma.trim();
    const norm = raw.toLowerCase().replace(/[.,;]/g,'').replace(/\s+/g,' ');
    if (!mapaValores.has(norm)) {
      mapaValores.set(norm, { original: raw, count: 0, libros: [] });
    }
    const entry = mapaValores.get(norm);
    entry.count++;
    entry.libros.push(e.titulo || '');
    // Preferir el valor más largo/limpio como original
    if (raw.length > entry.original.length) entry.original = raw;
  });

  const valores = [...mapaValores.values()].sort((a,b) => b.count - a.count);

  // Detectar pares similares entre valores
  const originals = valores.map(v => v.original);
  const pares = [];
  for (let i = 0; i < originals.length; i++) {
    for (let j = i+1; j < originals.length; j++) {
      if (isBlacklisted(originals[i], originals[j])) continue;
      const score = jaroWinkler(normStr(originals[i]), normStr(originals[j]));
      if (score >= 0.82 && score < 1) {
        pares.push({ a: originals[i], b: originals[j], score,
          countA: valores[i].count, countB: valores[j].count });
      }
    }
  }

  const countEl = document.getElementById('idiomas-count');
  if (countEl) countEl.textContent = valores.length + ' valor' + (valores.length!==1?'es':'') + ' distintos en libros';

  document.getElementById('idiomas-en-uso').textContent = '(' + valores.length + ')';
  document.getElementById('idiomas-empty').style.display = valores.length ? 'none' : 'block';

  // Renderizar lista de valores en uso
  const listaEl = document.getElementById('idiomas-valores-lista');
  listaEl.innerHTML = valores.map(v => {
    const esAprobado = idiomasAprobados.some(a => normStr(a) === normStr(v.original));
    const badge = esAprobado
      ? '<span style="font-size:9px;background:#2d6b3a;color:#fff;padding:1px 5px;border-radius:3px;margin-left:4px;">✓</span>'
      : '<span style="font-size:9px;background:var(--red);color:#fff;padding:1px 5px;border-radius:3px;margin-left:4px;">?</span>';
    return `<div style="display:flex;align-items:center;justify-content:space-between;padding:7px 12px;border-bottom:1px solid var(--border);">
      <div style="display:flex;align-items:center;gap:4px;">
        <span style="font-family:var(--font-serif);font-size:13px;">${v.original}</span>
        ${badge}
        <span style="font-size:10px;color:var(--ink4);margin-left:2px;">${v.count} libro${v.count!==1?'s':''}</span>
      </div>
      ${!esAprobado ? `<button onclick="aprobarYUnificarIdioma('${v.original.replace(/'/g,"\'")}')"
        style="padding:3px 7px;border:1.5px solid var(--gold);border-radius:3px;background:#fff;font-family:var(--font-sans);font-size:9px;font-weight:700;color:var(--ink);cursor:pointer;">
        + Aprobar
      </button>` : ''}
    </div>`;
  }).join('') || '<div style="padding:16px;text-align:center;font-size:12px;color:var(--ink4);font-style:italic;">Sin idiomas registrados en libros.</div>';

  // Renderizar pares similares
  const paresEl = document.getElementById('idiomas-pares-lista');
  document.getElementById('idiomas-pares-count').textContent = pares.length ? '(' + pares.length + ')' : '';

  if (!pares.length) {
    paresEl.innerHTML = '<div style="font-size:11px;color:var(--ink4);font-style:italic;padding:6px 0;">Sin duplicados detectados.</div>';
    return;
  }

  paresEl.innerHTML = pares.map(par => {
    const pct  = Math.round(par.score * 100);
    const zona = pct >= 92 ? '#2d6b3a' : '#c8952a';
    return `<div style="border:1.5px solid var(--border);border-radius:5px;padding:8px;margin-bottom:6px;background:#fff;">
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">
        <span style="background:${zona};color:#fff;font-size:9px;font-weight:700;padding:1px 5px;border-radius:3px;">${pct}%</span>
        <span style="font-size:10px;color:var(--ink4);">¿Son el mismo idioma?</span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:5px;">
        <button onclick="unificarIdioma('${par.a.replace(/'/g,"\'")}','${par.b.replace(/'/g,"\'")}')"
          style="padding:5px;border:1.5px solid var(--gold);border-radius:3px;background:var(--cream2);font-family:var(--font-serif);font-size:12px;font-weight:700;cursor:pointer;">
          ✓ "${par.a}" <span style="font-size:9px;color:var(--ink4);font-weight:400;">(${par.countA})</span>
        </button>
        <button onclick="unificarIdioma('${par.b.replace(/'/g,"\'")}','${par.a.replace(/'/g,"\'")}')"
          style="padding:5px;border:1.5px solid var(--gold);border-radius:3px;background:var(--cream2);font-family:var(--font-serif);font-size:12px;font-weight:700;cursor:pointer;">
          ✓ "${par.b}" <span style="font-size:9px;color:var(--ink4);font-weight:400;">(${par.countB})</span>
        </button>
      </div>
      <button onclick="descartarPar('${par.a.replace(/'/g,"\'")}','${par.b.replace(/'/g,"\'")}')"
        style="width:100%;padding:4px;border:1.5px solid var(--border);border-radius:3px;background:#fff;font-family:var(--font-sans);font-size:9px;color:var(--ink4);cursor:pointer;font-weight:700;">
        🚫 No es el mismo idioma
      </button>
    </div>`;
  }).join('');
}

function unificarIdioma(canonico,reemplazar){
  return lumenRunManualNormMerge('idiomas',reemplazar,canonico);
}

function aprobarYUnificarIdioma(valor) {
  // Si ya hay un aprobado similar, preguntar cuál es el canónico
  const similar = idiomasAprobados.find(a => jaroWinkler(normStr(a), normStr(valor)) >= 0.82);
  if (similar) {
    // Unificar con el aprobado existente
    unificarIdioma(similar, valor);
  } else {
    // Simplemente aprobar
    if (!idiomasAprobados.some(a => normStr(a) === normStr(valor))) {
      idiomasAprobados.push(valor);
      saveIdiomasAprobados(idiomasAprobados);
      renderIdiomasAprobados();
    }
    // Normalizar capitalización en los datos
    db.entries.filter(e => e.type === 'libro' && e.idioma && normStr(e.idioma) === normStr(valor)).forEach(e => {
      e.idioma = valor;
      e._updatedAt = Date.now();
    });
    saveDB();
    showToast('✓ "' + valor + '" aprobado');
    runIdiomasAnalisis();
  }
}

function agregarIdiomaAprobado() {
  const input = document.getElementById('idiomas-nuevo-aprobado');
  const val   = (input.value || '').trim();
  if (!val) return;
  if (idiomasAprobados.some(a => normStr(a) === normStr(val))) {
    showToast('Ya existe en la lista'); return;
  }
  idiomasAprobados.push(val);
  saveIdiomasAprobados(idiomasAprobados);
  input.value = '';
  renderIdiomasAprobados();
  runIdiomasAnalisis();
  showToast('✓ "' + val + '" agregado a valores aprobados');
}

function renderIdiomasAprobados() {
  const listaEl = document.getElementById('idiomas-aprobados-lista');
  if (!listaEl) return;
  if (!idiomasAprobados.length) {
    listaEl.innerHTML = '<div style="padding:16px;text-align:center;font-size:12px;color:var(--ink4);font-style:italic;">Sin valores aprobados aún.</div>';
    return;
  }
  listaEl.innerHTML = [...idiomasAprobados].sort().map((idioma, idx) => `
    <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 12px;border-bottom:1px solid var(--border);">
      <span style="font-family:var(--font-serif);font-size:13px;">🌐 ${idioma}</span>
      <button onclick="eliminarIdiomaAprobado(${idx})"
        style="border:none;background:none;cursor:pointer;font-size:11px;color:var(--ink4);padding:2px 4px;" title="Quitar de aprobados">✕</button>
    </div>`).join('');
}

function eliminarIdiomaAprobado(idx) {
  idiomasAprobados.splice(idx, 1);
  saveIdiomasAprobados(idiomasAprobados);
  renderIdiomasAprobados();
  runIdiomasAnalisis();
}


// ══════════════════════════════════════════════════════
//  GÉNEROS CINEMATOGRÁFICOS
// ══════════════════════════════════════════════════════

function toggleGeneroCine(btn) {
  const seleccionados = document.querySelectorAll('.fp-genero-btn[data-selected="1"]');
  const estaSeleccionado = btn.getAttribute('data-selected') === '1';
  if (!estaSeleccionado && seleccionados.length >= 2) {
    showToast('Máximo 2 géneros'); return;
  }
  if (estaSeleccionado) {
    btn.removeAttribute('data-selected');
    btn.style.background = '#fff';
    btn.style.color = 'var(--ink3)';
    btn.style.borderColor = 'var(--border)';
  } else {
    btn.setAttribute('data-selected','1');
    btn.style.background = 'var(--ink)';
    btn.style.color = '#fff';
    btn.style.borderColor = 'var(--ink)';
  }
}

function getGenerosCineSeleccionados() {
  return [...document.querySelectorAll('.fp-genero-btn[data-selected="1"]')]
    .map(b => b.getAttribute('data-g'));
}

function setGenerosCineSeleccionados(generos) {
  document.querySelectorAll('.fp-genero-btn').forEach(btn => {
    const estaSeleccionado = (generos||[]).includes(btn.getAttribute('data-g'));
    btn.setAttribute('data-selected', estaSeleccionado ? '1' : '0');
    if (estaSeleccionado) {
      btn.setAttribute('data-selected','1');
      btn.style.background = 'var(--ink)';
      btn.style.color = '#fff';
      btn.style.borderColor = 'var(--ink)';
    } else {
      btn.removeAttribute('data-selected');
      btn.style.background = '#fff';
      btn.style.color = 'var(--ink3)';
      btn.style.borderColor = 'var(--border)';
    }
  });
}

// ══════════════════════════════════════════════════════
//  MAPA DE PAÍSES ISO → NOMBRE
// ══════════════════════════════════════════════════════
const PAIS_NOMBRE = {"AR": "Argentina", "AU": "Australia", "AT": "Austria", "BE": "Bélgica", "BR": "Brasil", "CA": "Canadá", "CL": "Chile", "CN": "China", "CO": "Colombia", "HR": "Croacia", "CZ": "República Checa", "DK": "Dinamarca", "EG": "Egipto", "FI": "Finlandia", "FR": "Francia", "DE": "Alemania", "GR": "Grecia", "HK": "Hong Kong", "HU": "Hungría", "IN": "India", "ID": "Indonesia", "IR": "Irán", "IE": "Irlanda", "IL": "Israel", "IT": "Italia", "JP": "Japón", "KR": "Corea del Sur", "MX": "México", "MA": "Marruecos", "NL": "Países Bajos", "NZ": "Nueva Zelanda", "NO": "Noruega", "PK": "Pakistán", "PE": "Perú", "PL": "Polonia", "PT": "Portugal", "RO": "Rumanía", "RU": "Rusia", "ZA": "Sudáfrica", "ES": "España", "SE": "Suecia", "CH": "Suiza", "TW": "Taiwán", "TH": "Tailandia", "TR": "Turquía", "UA": "Ucrania", "GB": "Reino Unido", "US": "Estados Unidos", "VE": "Venezuela", "VN": "Vietnam", "YU": "Yugoslavia"};
function getPaisNombre(iso) { return PAIS_NOMBRE[iso] || iso || ''; }

// ══════════════════════════════════════════════════════
//  WIKIPEDIA MASIVO + ROLLBACK
// ══════════════════════════════════════════════════════
const WIKI_ROLLBACK_KEY = 'lumen_wiki_rollback_v1';

function saveWikiRollback() {
  const snapshot = db.entries
    .filter(e => e.type === 'pelicula')
    .map(e => ({ id: e.id, pais: e.pais, productora: e.productora, generos_cine: e.generos_cine }));
  safeLocalSetItem(WIKI_ROLLBACK_KEY, JSON.stringify({ ts: Date.now(), snapshot }));
}

function rollbackWikiImport() {
  const data = localStorage.getItem(WIKI_ROLLBACK_KEY);
  if (!data) { showToast('Sin importación previa para deshacer'); return; }
  const { ts, snapshot } = JSON.parse(data);
  const fecha = new Date(ts).toLocaleString('es-CL');
  if (!confirm('¿Deshacer importación del ' + fecha + '? Se revertirán país, productora y género de todas las películas modificadas.')) return;
  snapshot.forEach(snap => {
    const idx = db.entries.findIndex(e => e.id === snap.id);
    if (idx >= 0) {
      db.entries[idx].pais        = snap.pais;
      db.entries[idx].productora  = snap.productora;
      db.entries[idx].generos_cine = snap.generos_cine;
      db.entries[idx]._updatedAt  = Date.now();
    }
  });
  saveDB();
  localStorage.removeItem(WIKI_ROLLBACK_KEY);
  showToast('↩ Importación deshecha');
  renderBiblioteca();
}

async function wikiCompletarFicha(entryId) {
  const entry = db.entries.find(e => e.id === entryId);
  if (!entry) return;
  const titulo = entry.titulo;
  const anio   = entry.anio_est || '';

  showToast('⏳ Buscando en Wikipedia...');
  try {
    // Buscar por título + año en Wikipedia en español primero, luego inglés
    const query = encodeURIComponent(titulo + (anio ? ' ' + anio : '') + ' película');
    const searchUrl = `https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch=${query}&srlimit=1&format=json&origin=*`;
    const searchRes = await fetch(searchUrl);
    const searchJson = await searchRes.json();
    const firstResult = searchJson.query?.search?.[0];
    if (!firstResult) throw new Error('No encontrado');

    const articleTitle = firstResult.title;
    const apiUrl = `https://es.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(articleTitle)}&prop=revisions&rvprop=content&rvslots=main&format=json&origin=*`;
    const res = await fetch(apiUrl);
    const json = await res.json();
    const page = Object.values(json.query?.pages||{})[0];
    if (!page || page.missing) throw new Error('Página no encontrada');

    const wikitext = page.revisions?.[0]?.slots?.main?.['*'] || '';
    const fields = parseWikipediaInfobox(wikitext);
    fields._articleTitle = articleTitle;
    return fields;
  } catch(e) {
    showToast('⚠ No encontrado: ' + titulo);
    return null;
  }
}

async function wikiCompletarIndividual(entryId) {
  const fields = await wikiCompletarFicha(entryId);
  if (!fields) return;
  const entry = db.entries.find(e => e.id === entryId);
  if (!entry) return;

  // Construir previsualización
  const preview = [];
  if (fields.pais && !entry.pais)              preview.push('🌍 País: ' + getPaisNombre(fields.pais));
  if (fields.productora && !entry.productora)  preview.push('🏢 Productora: ' + fields.productora);
  if (fields.generos_cine && !(entry.generos_cine||[]).length) preview.push('🎭 Género: ' + fields.generos_cine.join(', '));
  if (fields.director && !entry.director)      preview.push('Director: ' + fields.director);
  if (fields.fotografia && !entry.fotografia)  preview.push('Fotografía: ' + fields.fotografia);
  if (fields.musica && !entry.musica)          preview.push('Música: ' + fields.musica);

  if (!preview.length) { showToast('Sin datos nuevos para ' + entry.titulo); return; }

  const modal = document.getElementById('modal-wiki-preview');
  const body  = document.getElementById('wiki-preview-body');
  const title = document.getElementById('wiki-preview-title');
  if (!modal) { showToast('Error interno'); return; }

  title.textContent = entry.titulo + (entry.anio_est ? ' (' + entry.anio_est + ')' : '');
  document.getElementById('wiki-preview-source').textContent = fields._articleTitle || '';
  body.innerHTML = preview.map(p => `<div style="padding:5px 0;border-bottom:1px solid var(--border);font-size:13px;">✓ ${p}</div>`).join('');

  modal.style.display = 'flex';
  modal._pendingFields = fields;
  modal._pendingId = entryId;
}

function wikiPreviewConfirmar() {
  const modal = document.getElementById('modal-wiki-preview');
  const fields = modal._pendingFields;
  const entryId = modal._pendingId;
  if (!fields || !entryId) return;
  const idx = db.entries.findIndex(e => e.id === entryId);
  if (idx >= 0) {
    if (fields.pais && !db.entries[idx].pais)             db.entries[idx].pais = fields.pais;
    if (fields.productora && !db.entries[idx].productora) db.entries[idx].productora = fields.productora;
    if (fields.generos_cine && !(db.entries[idx].generos_cine||[]).length) db.entries[idx].generos_cine = fields.generos_cine;
    if (fields.director && !db.entries[idx].director)     db.entries[idx].director = fields.director;
    if (fields.fotografia && !db.entries[idx].fotografia) db.entries[idx].fotografia = fields.fotografia;
    if (fields.musica && !db.entries[idx].musica)         db.entries[idx].musica = fields.musica;
    db.entries[idx]._updatedAt = Date.now();
    saveDB();
    showToast('✓ Guardado: ' + db.entries[idx].titulo);
  }
  modal.style.display = 'none';
  renderBiblioteca();
}

function wikiPreviewCancelar() {
  const modal = document.getElementById('modal-wiki-preview');
  if (modal) modal.style.display = 'none';
}

// Importación masiva
async function wikiMasivo() {
  const peliculas = db.entries.filter(e => e.type === 'pelicula' && (!e.pais || !e.productora || !(e.generos_cine||[]).length));
  if (!peliculas.length) { showToast('Todas las películas ya tienen estos datos'); return; }

  const modal = document.getElementById('modal-wiki-masivo');
  if (!modal) return;
  document.getElementById('wiki-masivo-count').textContent = peliculas.length;
  modal.style.display = 'flex';
}

async function wikiMasivoConfirmar() {
  const modal = document.getElementById('modal-wiki-masivo');
  if (modal) modal.style.display = 'none';

  const peliculas = db.entries.filter(e => e.type === 'pelicula' && (!e.pais || !e.productora || !(e.generos_cine||[]).length));
  saveWikiRollback();

  let ok = 0, fail = 0;
  for (const pel of peliculas) {
    await new Promise(r => setTimeout(r, 400)); // throttle
    const fields = await wikiCompletarFicha(pel.id);
    if (!fields) { fail++; continue; }
    const idx = db.entries.findIndex(e => e.id === pel.id);
    if (idx < 0) continue;
    if (fields.pais && !db.entries[idx].pais)             db.entries[idx].pais = fields.pais;
    if (fields.productora && !db.entries[idx].productora) db.entries[idx].productora = fields.productora;
    if (fields.generos_cine && !(db.entries[idx].generos_cine||[]).length) db.entries[idx].generos_cine = fields.generos_cine;
    db.entries[idx]._updatedAt = Date.now();
    ok++;
    if (ok % 5 === 0) showToast('⏳ ' + ok + '/' + peliculas.length + ' procesadas...');
  }
  saveDB();
  showToast('✓ Completadas: ' + ok + ' · Sin datos: ' + fail);
  renderBiblioteca();
}


// LUMEN v213.3: normalización manual reversible de nombres.
let _manualNormType='autores';
function manualNormValues(type=_manualNormType){
  const counts=new Map(), c=loadCanonicalEntities(), bucket=c.authors||{};
  const resolve=name=>{
    const t=String(name||'').trim();if(!t)return '';
    if(type==='idiomas')return normalizeIdioma(t);
    if(type==='editoriales')return findCanonicalEntity('edi',t)?.nombreCanonico||t;
    if(typeof isRetiredCollectiveAuthor==='function'&&isRetiredCollectiveAuthor(t))return '';
    const match=Object.values(bucket).find(e=>e&&[e.nombreCanonico,...(e.aliases||[])].some(n=>canonicalText(n)===canonicalText(t)));
    return match?.nombreCanonico||t;
  };
  const add=value=>{const text=resolve(value);if(text)counts.set(text,(counts.get(text)||0)+1);};
  (db.entries||[]).filter(e=>e&&e.type==='libro').forEach(e=>{
    if(type==='autores')String(e.autor||'').split(/\s*;\s*/).forEach(add);
    else if(type==='editoriales')add(e.editorial);
    else {add(e.idioma_original);add(e.idioma);}
  });
  if(type!=='idiomas')loadInventory().forEach(e=>{
    if(type==='autores')String(e.autor||'').split(/\s*;\s*/).forEach(add);
    else add(e.editorial);
  });
  if(type==='autores'){
    Object.values(bucket).forEach(e=>add(e?.nombreCanonico));
    (mapas?.influencias||[]).forEach(rel=>{if(!rel)return;[rel.fuente,rel.fuente_autor,rel.destino_autor,rel.destino].forEach(add);
      for(const key of ['fuente_autor_id','destino_autor_id'])if(rel[key]&&typeof canonicalNameById==='function')add(canonicalNameById('aut',rel[key],''));
    });
  }
  return [...counts.entries()].sort((a,b)=>a[0].localeCompare(b[0],'es',{sensitivity:'base'}));
}
function setManualNormType(type){
  switchManualNormView('merge');
  _manualNormType=['autores','editoriales','idiomas'].includes(type)?type:'autores';
  const query=document.getElementById('manual-norm-query');if(query)query.value='';
  const items=manualNormValues();
  for(const id of ['manual-norm-from','manual-norm-to']){
    const sel=document.getElementById(id);if(!sel)continue;
    sel.replaceChildren();const empty=document.createElement('option');empty.value='';empty.textContent='— Seleccionar —';sel.append(empty);
    items.forEach(([name,n])=>{const op=document.createElement('option');op.value=name;op.textContent=`${name} (${n})`;sel.append(op);});
  }
  renderManualNormNames();
  previewManualNormMerge();
}
function renderManualNormNames(){
  const el=document.getElementById('manual-norm-list'),counter=document.getElementById('manual-norm-counter');if(!el)return;
  const values=manualNormValues(),q=invNorm(document.getElementById('manual-norm-query')?.value);
  if(counter)counter.textContent=`${values.length} nombres registrados · ${_manualNormType}`;
  const shown=values.filter(([name])=>!q||invNorm(name).includes(q));
  el.replaceChildren();
  shown.forEach(([name,n])=>{const row=document.createElement('button');row.type='button';row.style.cssText='display:flex;width:100%;justify-content:space-between;padding:7px;background:white;border:0;border-bottom:1px solid var(--cream2);cursor:pointer;text-align:left';
    const left=document.createElement('span');left.textContent=name;const right=document.createElement('strong');right.textContent=n;row.append(left,right);
    row.onclick=()=>{const from=document.getElementById('manual-norm-from');if(from)from.value=name;previewManualNormMerge();};el.append(row);
  });
}
function previewManualNormMerge(){
  const from=document.getElementById('manual-norm-from')?.value||'',to=document.getElementById('manual-norm-to')?.value||'';
  const box=document.getElementById('manual-norm-preview');if(!box)return;
  const grouped=name=>(db.entries||[]).filter(e=>e.type==='libro'&&(_manualNormType==='autores'?inventoryIndividualAuthors(e).includes(name):_manualNormType==='editoriales'?e.editorial===name:(e.idioma_original||e.idioma)===name));
  const make=(label,name)=>{
    const books=name?grouped(name).map(e=>`<div style="padding:5px 0;border-bottom:1px solid var(--cream2)">${escapeHtml(e.titulo||'Sin título')} · <span style="color:var(--ink3)">${escapeHtml(e.autor||'')}</span></div>`).join(''):'';
    const infs=name&&_manualNormType==='autores'?(mapas?.influencias||[]).filter(rel=>[rel.fuente,rel.fuente_autor,rel.destino_autor,rel.destino].includes(name)).map(rel=>`<div style="padding:5px 0;border-bottom:1px solid var(--cream2)">Influencia: ${escapeHtml(rel.fuente||'')} → ${escapeHtml(rel.destino_autor||rel.destino||'')} · ${escapeHtml(rel.ubicacion_detalle||'')}</div>`).join(''):'';
    return `<div style="border:1px solid var(--border);padding:10px;margin:6px 0"><strong>${label}: ${escapeHtml(name||'Sin seleccionar')}</strong>${books}${infs}${name&&!books&&!infs?'<div>Sin obras ni relaciones asociadas</div>':''}</div>`;
  };
  box.innerHTML=make('Nombre a reemplazar',from)+make('Nombre canónico',to)+((!from||!to||from===to)?'<p>Selecciona origen y destino diferentes.</p>':`<p>${escapeHtml(from)} → ${escapeHtml(to)}. Se creará respaldo antes del merge.</p>`);
}

// LUMEN v239 — respaldos reversibles de normalización en IndexedDB.
// Se usa una base separada para no alterar la base de recursos gráficos existente.
const LUMEN_NORM_BACKUP_DB = 'lumen_safety_backups_v1';
const LUMEN_NORM_BACKUP_STORE = 'normalization';
let _lumenNormBackupDbPromise = null;

function openLumenNormBackupDB(){
  if(_lumenNormBackupDbPromise) return _lumenNormBackupDbPromise;
  if(!window.indexedDB) return Promise.reject(new Error('IndexedDB no disponible en este navegador.'));
  _lumenNormBackupDbPromise = new Promise((resolve,reject)=>{
    const req=indexedDB.open(LUMEN_NORM_BACKUP_DB,1);
    req.onupgradeneeded=()=>{
      const idb=req.result;
      if(!idb.objectStoreNames.contains(LUMEN_NORM_BACKUP_STORE)) idb.createObjectStore(LUMEN_NORM_BACKUP_STORE,{keyPath:'id'});
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error||new Error('No se pudo abrir la base de respaldos.'));
    req.onblocked=()=>reject(new Error('La base de respaldos está bloqueada por otra pestaña de LUMEN.'));
  }).catch(err=>{_lumenNormBackupDbPromise=null;throw err;});
  return _lumenNormBackupDbPromise;
}
function lumenNormClone(value){return value==null?value:JSON.parse(JSON.stringify(value));}
function lumenNormBackupId(){return 'norm_'+Date.now()+'_'+Math.random().toString(36).slice(2,9);}
function putLumenNormBackup(record){
  return openLumenNormBackupDB().then(idb=>new Promise((resolve,reject)=>{
    const tx=idb.transaction(LUMEN_NORM_BACKUP_STORE,'readwrite');
    tx.objectStore(LUMEN_NORM_BACKUP_STORE).put(record);
    tx.oncomplete=()=>resolve(record.id);
    tx.onerror=()=>reject(tx.error||new Error('No se pudo guardar el respaldo.'));
    tx.onabort=()=>reject(tx.error||new Error('Se canceló el guardado del respaldo.'));
  }));
}
function getLumenNormBackups(){
  return openLumenNormBackupDB().then(idb=>new Promise((resolve,reject)=>{
    const tx=idb.transaction(LUMEN_NORM_BACKUP_STORE,'readonly'),req=tx.objectStore(LUMEN_NORM_BACKUP_STORE).getAll();
    req.onsuccess=()=>resolve((req.result||[]).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))));
    req.onerror=()=>reject(req.error||new Error('No se pudieron leer los respaldos.'));
  }));
}
function getLumenNormBackup(id){
  return openLumenNormBackupDB().then(idb=>new Promise((resolve,reject)=>{
    const tx=idb.transaction(LUMEN_NORM_BACKUP_STORE,'readonly'),req=tx.objectStore(LUMEN_NORM_BACKUP_STORE).get(id);
    req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error||new Error('No se pudo leer el respaldo.'));
  }));
}
function updateLumenNormBackup(record){return putLumenNormBackup(record);}
function downloadLumenNormalizationJSON(data,filename){
  try{
    const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=filename||'lumen_respaldo_normalizacion.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);return true;
  }catch(err){console.error('[LUMEN v240] Exportación de respaldo:',err);showToast('No se pudo preparar el JSON de respaldo.');return false;}
}
function lumenNormRecordFromSnapshots(operation,kind,from,to,snapshots){
  const counts={entries:snapshots.entries?.length||0,inventory:snapshots.inventory?.length||0,relations:snapshots.relations?.length||0};
  return {id:lumenNormBackupId(),schema:'lumen_normalization_backup_v2',version:'239',operation,entityType:kind,sourceName:from,targetName:to,createdAt:new Date().toISOString(),status:'backup_ready',counts,snapshots};
}
function lumenNormEntrySnapshots(entries){
  return (entries||[]).map(e=>({id:e?.id||null,index:(db.entries||[]).findIndex(x=>x?.id===e?.id),value:lumenNormClone(e)}));
}
function lumenNormInventorySnapshots(items){
  return (items||[]).map(x=>({inventoryId:x?.e?.inventoryId||null,index:x?.index??-1,value:lumenNormClone(x?.e)}));
}
function lumenNormRelationSnapshots(items){
  return (items||[]).map(x=>({group:x.group,index:x.index,id:x.entry?.id||null,value:lumenNormClone(x.entry)}));
}
function lumenNormCanonicalSnapshots(catalog,ids,bucketName='authors'){
  const bucket=catalog?.[bucketName]||{};
  return [...new Set((ids||[]).filter(Boolean))].map(key=>({bucket:bucketName,key,exists:Object.prototype.hasOwnProperty.call(bucket,key),value:lumenNormClone(bucket[key]??null)}));
}
async function persistNormalizationBackupOrOfferDownload(record){
  try{await putLumenNormBackup(record);return true;}
  catch(err){
    console.error('[LUMEN v240] IndexedDB no pudo guardar el respaldo:',err);
    const downloaded=downloadLumenNormalizationJSON(record,'LUMEN_respaldo_previo_'+record.operation+'_'+record.entityType+'.json');
    showToast(downloaded?'No se modificaron datos. Se descargó el respaldo JSON; IndexedDB no pudo guardarlo.':'No se modificaron datos. IndexedDB falló y tampoco se pudo descargar el respaldo.');
    return false;
  }
}
function restoreLocalStorageRaw(key,raw){
  try{if(raw===null||raw===undefined)localStorage.removeItem(key);else localStorage.setItem(key,raw);return true;}catch(err){console.error('[LUMEN v240] No se pudo restaurar localStorage:',key,err);return false;}
}
function normalizationLegacyBackupItems(){
  const out=[];
  for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i)||'';
    if(!/^lumen_(manual_norm_backup_|rename_backup_)/.test(key))continue;
    try{const value=JSON.parse(localStorage.getItem(key)||'null');if(value&&typeof value==='object')out.push({key,value});}
    catch(err){out.push({key,value:null,error:'JSON ilegible'});}
  }
  return out.sort((a,b)=>String(b.key).localeCompare(String(a.key)));
}
function convertLegacyNormalizationBackup(item){
  const b=item?.value;if(!b)throw new Error('El respaldo heredado no contiene JSON válido.');
  const entries=(b.entries||[]).map(e=>({id:e?.id||null,index:(db.entries||[]).findIndex(x=>x?.id===e?.id),value:lumenNormClone(e)}));
  let inventory=[];
  if(Array.isArray(b.inventory)) inventory=b.inventory.map(x=>{
    const entry=x?.entry||x?.e||x;
    return {inventoryId:entry?.inventoryId||null,index:Number.isInteger(x?.index)?x.index:(Number.isInteger(x?.i)?x.i:-1),value:lumenNormClone(entry)};
  });
  let relations=[];
  if(Array.isArray(b.relations)){
    relations=b.relations.filter(x=>x&&x.entry).map(x=>({group:x.group||null,index:Number.isInteger(x.index)?x.index:-1,id:x.entry?.id||null,value:lumenNormClone(x.entry)}));
  }
  const canonical=[];
  if(b.canonical){
    if(b.canonical.id) canonical.push({bucket:'authors',key:b.canonical.id,exists:true,value:lumenNormClone(b.canonical)});
    else if(b.canonical.sourceId||b.canonical.targetId){
      const c=b.canonical;
      if(c.sourceId)canonical.push({bucket:'authors',key:c.sourceId,exists:!!(c.entireSource||c.source),value:lumenNormClone(c.entireSource||c.source||null)});
      if(c.targetId)canonical.push({bucket:'authors',key:c.targetId,exists:!!(c.entireTarget||c.target),value:lumenNormClone(c.entireTarget||c.target||null)});
    }
  }
  const languageAliases=Object.prototype.hasOwnProperty.call(b,'languageAliases')?{exists:true,value:lumenNormClone(b.languageAliases||{})}:null;
  const snapshots={entries,inventory,relations,canonical,languageAliases,unscopedRelations:[]};
  // Los respaldos de renombrado anteriores a v239 no guardaban grupo/índice de las relaciones.
  // Se conservan y se restauran cuando es posible identificarlas por ID.
  if(Array.isArray(b.relations)&&!b.relations.some(x=>x?.group)) snapshots.unscopedRelations=b.relations.map(x=>lumenNormClone(x)).filter(Boolean);
  const operation=b.schema==='lumen_manual_norm_delta_v1'?'merge':'rename';
  const kind=b.type||b.kind||'autores',from=b.from||b.oldName||'',to=b.to||b.nextName||'';
  const record=lumenNormRecordFromSnapshots(operation,kind,from,to,snapshots);
  record.legacyKey=item.key;record.legacySchema=b.schema||'unknown';record.status='legacy_imported';
  if(snapshots.unscopedRelations.some(rel=>!rel?.id))record.restoreWarning='Algunas relaciones del respaldo antiguo no tienen ID y no pueden ubicarse automáticamente para restaurarlas.';
  return record;
}
function ensureLumenNormBackupModal(){
  let modal=document.getElementById('lumen-normalization-backup-modal');if(modal)return modal;
  modal=document.createElement('div');modal.id='lumen-normalization-backup-modal';
  modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','Respaldos de normalización');
  modal.style.cssText='display:none;position:fixed;inset:0;z-index:10050;background:rgba(15,12,9,.72);align-items:center;justify-content:center;padding:14px;';
  modal.innerHTML=`<section style="width:min(900px,100%);max-height:88vh;display:flex;flex-direction:column;background:var(--cream);border:1px solid var(--border);border-radius:9px;box-shadow:0 18px 60px #0006;overflow:hidden;">
    <header style="padding:16px 18px;background:var(--ink);color:var(--cream);display:flex;justify-content:space-between;align-items:center;gap:12px;">
      <div><div style="font-size:10px;letter-spacing:1.5px;color:var(--gold);font-weight:700;">LUMEN · SEGURIDAD</div><div style="font:700 21px var(--font-serif);">Respaldos de normalización</div></div>
      <button type="button" id="lumen-norm-backup-close" aria-label="Cerrar" style="border:1px solid #ffffff55;background:transparent;color:#fff;border-radius:5px;padding:7px 11px;cursor:pointer;">Cerrar</button>
    </header>
    <div style="padding:12px 16px;border-bottom:1px solid var(--border);display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
      <button type="button" class="btn btn-secondary btn-sm" id="lumen-norm-backup-export-all" style="width:auto;">Exportar todos los JSON</button>
      <button type="button" class="btn btn-secondary btn-sm" id="lumen-norm-backup-refresh" style="width:auto;">Actualizar lista</button>
      <span id="lumen-norm-backup-status" style="font-size:11px;color:var(--ink3);margin-left:auto;"></span>
    </div>
    <div id="lumen-norm-backup-list" style="padding:14px 16px;overflow:auto;display:flex;flex-direction:column;gap:9px;"></div>
    <footer style="padding:10px 16px;border-top:1px solid var(--border);font-size:11px;color:var(--ink3);">Los respaldos se guardan en IndexedDB, fuera del límite de localStorage. Los respaldos antiguos se mantienen disponibles para exportación y migración.</footer>
  </section>`;
  document.body.append(modal);
  modal.querySelector('#lumen-norm-backup-close').addEventListener('click',()=>modal.style.display='none');
  modal.addEventListener('click',ev=>{if(ev.target===modal)modal.style.display='none';});
  modal.querySelector('#lumen-norm-backup-refresh').addEventListener('click',renderLumenNormBackupManager);
  modal.querySelector('#lumen-norm-backup-export-all').addEventListener('click',exportAllLumenNormBackups);
  return modal;
}
async function renderLumenNormBackupManager(){
  const modal=ensureLumenNormBackupModal(),list=modal.querySelector('#lumen-norm-backup-list'),status=modal.querySelector('#lumen-norm-backup-status');
  list.innerHTML='<div style="padding:18px;text-align:center;color:var(--ink3);">Cargando respaldos…</div>';
  let records=[],idbError='';
  try{records=await getLumenNormBackups();}catch(err){idbError=err.message||String(err);}
  const legacy=normalizationLegacyBackupItems();
  status.textContent=`${records.length} respaldo(s) IndexedDB · ${legacy.length} heredado(s) local`;
  list.replaceChildren();
  if(idbError){const warning=document.createElement('div');warning.style.cssText='padding:10px;background:#f7e8dc;border:1px solid #c8952a;border-radius:5px;font-size:12px;';warning.textContent='IndexedDB no disponible: '+idbError;list.append(warning);}
  const addCard=(title,subtitle,kind,actions)=>{
    const card=document.createElement('div');card.style.cssText='border:1px solid var(--border);border-radius:6px;background:#fff;padding:12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;';
    const info=document.createElement('div');info.style.cssText='flex:1;min-width:210px;';
    const strong=document.createElement('strong');strong.style.cssText='font-family:var(--font-serif);font-size:15px;';strong.textContent=title;
    const small=document.createElement('div');small.style.cssText='font-size:11px;color:var(--ink3);margin-top:4px;';small.textContent=subtitle+(kind==='legacy'?' · respaldo local antiguo':' · IndexedDB');
    info.append(strong,small);card.append(info);
    actions.forEach(({label,fn,primary=false})=>{const btn=document.createElement('button');btn.type='button';btn.className=primary?'btn btn-primary btn-sm':'btn btn-secondary btn-sm';btn.style.width='auto';btn.textContent=label;btn.addEventListener('click',fn);card.append(btn);});
    list.append(card);
  };
  records.forEach(record=>{
    const date=record.createdAt?new Date(record.createdAt).toLocaleString('es-CL'):'Fecha desconocida';
    const title=`${record.operation==='merge'?'Fusión':'Cambio de nombre'} · ${record.entityType||'entidad'}`;
    const subtitle=`${date} · ${record.sourceName||'—'} → ${record.targetName||'—'} · ${(record.counts?.entries||0)} fichas · ${(record.counts?.inventory||0)} inventario · ${record.status||'guardado'}${record.restoreWarning?' · '+record.restoreWarning:''}`;
    addCard(title,subtitle,'idb',[
      {label:'Exportar JSON',fn:()=>exportLumenNormBackup(record.id)},
      {label:'Restaurar',primary:true,fn:()=>restoreLumenNormBackup(record.id)}
    ]);
  });
  legacy.forEach(item=>{
    const b=item.value||{},date=b.at?new Date(typeof b.at==='number'?b.at:Date.parse(b.at)).toLocaleString('es-CL'):'Fecha desconocida';
    const title=`Respaldo anterior · ${b.type||b.kind||'normalización'}`;
    const migrated=records.find(r=>r.legacyKey===item.key);
    const subtitle=`${date} · ${b.from||b.oldName||'—'} → ${b.to||b.nextName||'—'}${migrated?' · Copia verificada en IndexedDB':''}`;
    const actions=[{label:'Exportar JSON',fn:()=>downloadLumenNormalizationJSON(b,item.key+'.json')}];
    if(migrated)actions.push({label:'Eliminar copia local',fn:()=>removeLegacyNormalizationBackup(item.key,migrated.id)});
    else actions.push({label:'Migrar a IndexedDB',primary:true,fn:()=>migrateLegacyLumenBackupAndRefresh(item.key)});
    actions.push({label:'Restaurar',primary:true,fn:()=>restoreLegacyLumenNormBackup(item.key)});
    addCard(title,subtitle,'legacy',actions);
  });
  if(!records.length&&!legacy.length){const empty=document.createElement('div');empty.style.cssText='padding:24px;text-align:center;color:var(--ink3);font-size:13px;';empty.textContent='Todavía no hay respaldos de normalización. El próximo cambio creará uno en IndexedDB.';list.append(empty);}
}
async function openNormalizationBackupManager(){
  const modal=ensureLumenNormBackupModal();modal.style.display='flex';await renderLumenNormBackupManager();
}
async function exportLumenNormBackup(id){
  try{const record=await getLumenNormBackup(id);if(!record)throw new Error('No se encontró el respaldo.');downloadLumenNormalizationJSON(record,(id||'lumen_respaldo')+'.json');}
  catch(err){showToast('No se pudo exportar: '+err.message);}
}
async function exportAllLumenNormBackups(){
  try{
    const records=await getLumenNormBackups(),legacy=normalizationLegacyBackupItems().map(x=>({legacyKey:x.key,value:x.value}));
    downloadLumenNormalizationJSON({schema:'lumen_normalization_backup_export_v1',exportedAt:new Date().toISOString(),indexedDB:records,legacy},'LUMEN_respaldos_normalizacion_completos.json');
  }catch(err){
    const legacy=normalizationLegacyBackupItems().map(x=>({legacyKey:x.key,value:x.value}));
    if(legacy.length)downloadLumenNormalizationJSON({schema:'lumen_normalization_backup_export_v1',exportedAt:new Date().toISOString(),indexedDB:[],legacy},'LUMEN_respaldos_normalizacion_heredados.json');
    showToast('Exportación IndexedDB incompleta: '+err.message);
  }
}
async function migrateLegacyLumenNormBackup(key){
  const item=normalizationLegacyBackupItems().find(x=>x.key===key);if(!item){showToast('No se encontró el respaldo local antiguo.');return null;}
  const existing=(await getLumenNormBackups()).find(x=>x.legacyKey===key);if(existing)return existing;
  const record=convertLegacyNormalizationBackup(item);await putLumenNormBackup(record);return record;
}
async function migrateLegacyLumenBackupAndRefresh(key){
  try{const record=await migrateLegacyLumenNormBackup(key);if(record){showToast('✓ Respaldo antiguo migrado y verificado en IndexedDB. La copia local se conserva.');await renderLumenNormBackupManager();}}
  catch(err){showToast('No se pudo migrar el respaldo: '+err.message);}
}
async function removeLegacyNormalizationBackup(key,idbId){
  try{
    const verified=await getLumenNormBackup(idbId);if(!verified||verified.legacyKey!==key)throw new Error('No se verificó la copia de IndexedDB.');
    if(!confirm('¿Eliminar la copia antigua de localStorage? La copia verificada en IndexedDB y la opción de exportarla se conservarán.'))return;
    localStorage.removeItem(key);showToast('Copia local antigua eliminada; respaldo conservado en IndexedDB.');await renderLumenNormBackupManager();
  }catch(err){showToast('No se eliminó la copia local: '+err.message);}
}
function lumenNormRestoreArraySnapshot(array,snapshot,keyField){
  const value=lumenNormClone(snapshot.value);let index=-1;
  if(snapshot[keyField])index=array.findIndex(x=>x&&x[keyField]===snapshot[keyField]);
  else if(Number.isInteger(snapshot.index)&&snapshot.index>=0&&snapshot.index<array.length)index=snapshot.index;
  if(index>=0)array[index]=value;
  else array.splice(Math.max(0,Math.min(array.length,Number.isInteger(snapshot.index)?snapshot.index:array.length)),0,value);
}
async function restoreLumenNormBackup(id){
  let record;
  try{record=await getLumenNormBackup(id);}catch(err){showToast('No se pudo abrir el respaldo: '+err.message);return;}
  if(!record){showToast('No se encontró el respaldo.');return;}
  if(!confirm(`¿Restaurar el estado anterior a ${record.operation==='merge'?'la fusión':'la edición'} «${record.sourceName||''} → ${record.targetName||''}»?\nSe reemplazarán los registros afectados por esta operación. Los demás registros se conservarán.`))return;
  const snap=record.snapshots||{};
  const oldEntries=lumenNormClone(db.entries||[]),oldInvRaw=localStorage.getItem(INVENTORY_KEY),oldMapRaw=localStorage.getItem(MAPAS_KEY),oldCanonicalRaw=localStorage.getItem(CANONICAL_ENTITIES_KEY);
  const oldMaps=lumenNormClone(mapas||loadMapas()),oldCanonical=lumenNormClone(loadCanonicalEntities());
  try{
    await beginLumenNormalizationMutation();
    const nextEntries=lumenNormClone(db.entries||[]);
    (snap.entries||[]).forEach(x=>{lumenNormRestoreArraySnapshot(nextEntries,x,'id');const e=nextEntries.find(z=>z?.id===x.id);if(e)e._updatedAt=Date.now();});
    const nextInventory=(snap.inventory||[]).length?JSON.parse(localStorage.getItem(INVENTORY_KEY)||'[]'):[];
    (snap.inventory||[]).forEach(x=>{
      if(x.inventoryId&&typeof inventoryTombstones==='function'&&inventoryTombstones()[x.inventoryId])return;
      lumenNormRestoreArraySnapshot(nextInventory,x,'inventoryId');const e=nextInventory.find(z=>z?.inventoryId===x.inventoryId);if(e)e._updatedAt=Date.now();
    });
    const nextMaps=lumenNormClone(loadMapas()||{influencias:[],rutas:[]});
    (snap.relations||[]).forEach(x=>{
      if(!x.group||!Array.isArray(nextMaps[x.group]))return;
      lumenNormRestoreArraySnapshot(nextMaps[x.group],{id:x.id,index:x.index,value:x.value},'id');
    });
    (snap.unscopedRelations||[]).forEach(rel=>{
      const idValue=rel?.id;if(!idValue)return;
      for(const group of ['influencias','rutas']){
        const arr=nextMaps[group]||[],idx=arr.findIndex(x=>x?.id===idValue);
        if(idx>=0){arr[idx]=lumenNormClone(rel);break;}
      }
    });
    const nextCanonical=lumenNormClone(loadCanonicalEntities());
    (snap.canonical||[]).forEach(x=>{
      const bucket=nextCanonical[x.bucket]||(nextCanonical[x.bucket]={});
      if(x.exists)bucket[x.key]=lumenNormClone(x.value);else delete bucket[x.key];
    });
    if(snap.languageAliases){
      nextCanonical.languageAliases=nextCanonical.languageAliases||{};
      if(Array.isArray(snap.languageAliases.entries))snap.languageAliases.entries.forEach(x=>{if(x.exists)nextCanonical.languageAliases[x.key]=x.value;else delete nextCanonical.languageAliases[x.key];});
      else nextCanonical.languageAliases=snap.languageAliases.exists?lumenNormClone(snap.languageAliases.value||{}):{};
    }
    const invRaw=JSON.stringify(nextInventory),mapsRaw=JSON.stringify(nextMaps),canonicalRaw=JSON.stringify(nextCanonical);
    if((snap.inventory||[]).length){const invOK=safeLocalSetItem(INVENTORY_KEY,invRaw,{prune:true})&&localStorage.getItem(INVENTORY_KEY)===invRaw;if(!invOK)throw new Error('No se pudo guardar el inventario restaurado.');}
    if((snap.relations||[]).length||(snap.unscopedRelations||[]).length){const ok=safeLocalSetItem(MAPAS_KEY,mapsRaw,{prune:true})&&localStorage.getItem(MAPAS_KEY)===mapsRaw;if(!ok)throw new Error('No se pudo guardar el mapa restaurado.');mapas=nextMaps;}
    if((snap.canonical||[]).length||snap.languageAliases){const ok=safeLocalSetItem(CANONICAL_ENTITIES_KEY,canonicalRaw,{prune:true})&&localStorage.getItem(CANONICAL_ENTITIES_KEY)===canonicalRaw;if(!ok)throw new Error('No se pudo guardar el catálogo canónico restaurado.');}
    db.entries=nextEntries;
    if(!await saveDBDurable())throw new Error('No se pudo guardar la biblioteca restaurada en IndexedDB.');
    record.lastRestoredAt=new Date().toISOString();record.status='restored_once';await updateLumenNormBackup(record);
    try{setManualNormType(_manualNormType);}catch(uiErr){console.warn('[LUMEN v240] No se pudo refrescar el selector de normalización:',uiErr);}
    try{if(typeof renderMapaInfluencias==='function'&&record.entityType==='autores')renderMapaInfluencias();if(typeof renderInventory==='function')renderInventory();}catch(uiErr){console.warn('[LUMEN v240] Restauración guardada; refresco visual pendiente:',uiErr);}
    const cloudResult=await finishLumenNormalizationMutation();
    showToast(cloudResult.synced?'✓ Respaldo restaurado y sincronizado.':'✓ Respaldo restaurado localmente; nube pendiente.',5000);
    try{await renderLumenNormBackupManager();}catch(uiErr){console.warn('[LUMEN v240] No se pudo refrescar el gestor de respaldos:',uiErr);}
  }catch(err){
    db.entries=oldEntries;mapas=oldMaps;
    restoreLocalStorageRaw(INVENTORY_KEY,oldInvRaw);restoreLocalStorageRaw(MAPAS_KEY,oldMapRaw);restoreLocalStorageRaw(CANONICAL_ENTITIES_KEY,oldCanonicalRaw);
    try{await saveDBDurable();}catch(rollbackErr){console.error('[LUMEN v240] No se pudo persistir rollback de biblioteca:',rollbackErr);}
    if(window.__LUMEN_NORM_OPERATION_ACTIVE__)await cancelLumenNormalizationMutation().catch(e=>console.error('[LUMEN v241] Barrera de rollback restauración:',e));
    console.error('[LUMEN v240] Restauración fallida:',err);
    showToast('No se completó la restauración: '+err.message+'. Se intentó conservar el estado previo.');
  }
}
async function restoreLegacyLumenNormBackup(key){
  try{
    const record=await migrateLegacyLumenNormBackup(key);
    if(!record)throw new Error('No se pudo migrar el respaldo antiguo.');
    await restoreLumenNormBackup(record.id);
  }catch(err){showToast('No se pudo migrar/restaurar el respaldo antiguo: '+err.message);}
}

// v242 — Motor unificado de identidad. La comparación se hace por nombre normalizado,
// y las referencias canónicas por ID. No mezcla idioma de la obra con idioma de edición.
function lumenTaxonomyMatch(a,b){return !!canonicalText(a)&&canonicalText(a)===canonicalText(b);}
function lumenTaxonomyAuthorReplace(value,from,to){
  return String(value||'').split(/\s*;\s*/).map(n=>lumenTaxonomyMatch(n,from)?to:n).join('; ');
}
function lumenTaxonomyFields(type,entry,from,sourceId){
  if(!entry||entry.type!=='libro')return false;
  const b=entry.bibliografia||{},ed=b.edicionConsultada||{},old=b.edicion||{},original=b.obraOriginal||{};
  if(type==='autores')return String(entry.autor||'').split(/\s*;\s*/).some(n=>lumenTaxonomyMatch(n,from))||
    !!sourceId&&(entry.autorId===sourceId||(entry.autorIds||[]).includes(sourceId));
  if(type==='editoriales')return [entry.editorial,ed.editorial,old.editorial].some(n=>lumenTaxonomyMatch(n,from))||
    !!sourceId&&(entry.editorialId===sourceId||ed.editorialId===sourceId);
  return [entry.idioma,entry.idioma_original,original.idiomaOriginal].some(n=>lumenTaxonomyMatch(n,from));
}
function lumenTaxonomyCanonicalMerge(catalog,type,from,to,preserveId=false){
  const kind=type==='autores'?'authors':'publishers';
  if(type==='idiomas'){
    catalog.languageAliases=catalog.languageAliases||{};
    for(const [key,value] of Object.entries(catalog.languageAliases))
      if(lumenTaxonomyMatch(value,from))catalog.languageAliases[key]=to;
    catalog.languageAliases[from]=to;
    return {id:'',nombreCanonico:to,sourceIds:[]};
  }
  const bucket=catalog[kind]||(catalog[kind]={}),src=[],normFrom=canonicalText(from),normTo=canonicalText(to);
  if(!normFrom||!normTo||normFrom===normTo)throw new Error('Origen y destino deben ser diferentes.');
  let dst=Object.values(bucket).find(e=>lumenTaxonomyMatch(e?.nombreCanonico,to));
  if(!dst&&preserveId)dst=Object.values(bucket).find(e=>lumenTaxonomyMatch(e?.nombreCanonico,from));
  if(!dst){dst={id:canonicalEntityId(type==='autores'?'aut':'edi',to),nombreCanonico:to,aliases:[]};bucket[dst.id]=dst;}
  const aliases=new Set([...(dst.aliases||[]),from]);
  for(const [id,e] of Object.entries(bucket)){
    if(id===dst.id||!e)continue;
    if([e.nombreCanonico,...(e.aliases||[])].some(name=>lumenTaxonomyMatch(name,from))){
      src.push(id);if(e.nombreCanonico)aliases.add(e.nombreCanonico);
      for(const alias of e.aliases||[])aliases.add(alias);
      if(type==='autores')dst.autoriaCompuestaProtegida=!!(dst.autoriaCompuestaProtegida||e.autoriaCompuestaProtegida);
      delete bucket[id];
    }
  }
  dst.nombreCanonico=to;
  dst.aliases=[...aliases].filter(n=>!lumenTaxonomyMatch(n,to));
  bucket[dst.id]=dst;
  return {...dst,sourceIds:src};
}
function lumenTaxonomyApply(type,from,to,inventory,sourceIds=[],preserveId=false){
  const canonical=loadCanonicalEntities(),result=lumenTaxonomyCanonicalMerge(canonical,type,from,to,preserveId);
  const oldIds=new Set([...sourceIds,...(result.sourceIds||[])]);
  oldIds.delete(result.id);
  let entries=0,inventoryCount=0,relations=0;
  const updated=()=>Date.now();
  for(const e of db.entries||[]){
    if(e?.type!=='libro')continue;
    const b=e.bibliografia||{},ed=b.edicionConsultada||{},old=b.edicion||{},original=b.obraOriginal||{};
    let touched=false;
    if(type==='autores'){
      if(String(e.autor||'').split(/\s*;\s*/).some(n=>lumenTaxonomyMatch(n,from))){e.autor=lumenTaxonomyAuthorReplace(e.autor,from,to);touched=true;}
      if(oldIds.has(e.autorId)){e.autorId=result.id;touched=true;}
      if(Array.isArray(e.autorIds)&&e.autorIds.some(id=>oldIds.has(id))){e.autorIds=[...new Set(e.autorIds.map(id=>oldIds.has(id)?result.id:id))];touched=true;}
    }else if(type==='editoriales'){
      for(const obj of [e,ed,old])if(lumenTaxonomyMatch(obj.editorial,from)){obj.editorial=to;touched=true;}
      if(oldIds.has(e.editorialId)||lumenTaxonomyMatch(e.editorial,to)&&e.editorialId!==result.id){e.editorialId=result.id;touched=true;}
      if((oldIds.has(ed.editorialId)||lumenTaxonomyMatch(ed.editorial,to))&&ed.editorialId!==result.id){ed.editorialId=result.id;touched=true;}
    }else{
      for(const [obj,key] of [[e,'idioma'],[e,'idioma_original'],[original,'idiomaOriginal']])
        if(lumenTaxonomyMatch(obj[key],from)){obj[key]=to;touched=true;}
    }
    if(touched){e._updatedAt=updated();entries++;}
  }
  if(type!=='idiomas')for(const item of inventory||[]){
    let touched=false;
    if(type==='autores'){
      if(String(item.autor||'').split(/\s*;\s*/).some(n=>lumenTaxonomyMatch(n,from))){item.autor=lumenTaxonomyAuthorReplace(item.autor,from,to);touched=true;}
      if(oldIds.has(item.autorId)){item.autorId=result.id;touched=true;}
      if(Array.isArray(item.autorIds)&&item.autorIds.some(id=>oldIds.has(id))){item.autorIds=[...new Set(item.autorIds.map(id=>oldIds.has(id)?result.id:id))];touched=true;}
    }else{
      if(lumenTaxonomyMatch(item.editorial,from)){item.editorial=to;touched=true;}
      if(oldIds.has(item.editorialId)||lumenTaxonomyMatch(item.editorial,to)&&item.editorialId!==result.id){item.editorialId=result.id;touched=true;}
    }
    if(touched){item._updatedAt=updated();inventoryCount++;}
  }
  if(type!=='idiomas')for(const group of ['influencias','rutas'])for(const rel of mapas?.[group]||[]){
    let touched=false;
    if(type==='autores'){
      for(const key of ['fuente','fuente_autor','destino_autor','destino'])if(lumenTaxonomyMatch(rel[key],from)){rel[key]=to;touched=true;}
      for(const key of ['fuente_autor_id','destino_autor_id'])if(oldIds.has(rel[key])){rel[key]=result.id;touched=true;}
    }else{
      if(lumenTaxonomyMatch(rel.editorial,from)){rel.editorial=to;touched=true;}
      if(oldIds.has(rel.editorial_id)){rel.editorial_id=result.id;touched=true;}
    }
    if(touched){rel._updatedAt=updated();relations++;}
  }
  const raw=JSON.stringify(canonical);
  if(!safeLocalSetItem(CANONICAL_ENTITIES_KEY,raw,{prune:true})||localStorage.getItem(CANONICAL_ENTITIES_KEY)!==raw)
    throw new Error('No se pudo persistir el catálogo canónico.');
  return {entries,inventory:inventoryCount,relations,canonicalId:result.id};
}
function lumenTaxonomyResiduals(type,from,oldIds=[]){
  const ids=new Set(oldIds.filter(Boolean));
  const entries=(db.entries||[]).filter(e=>lumenTaxonomyFields(type,e,from,null)||(
    type==='autores'&&(ids.has(e.autorId)||(e.autorIds||[]).some(id=>ids.has(id)))||
    type==='editoriales'&&(ids.has(e.editorialId)||ids.has(e.bibliografia?.edicionConsultada?.editorialId))));
  const inventory=type==='idiomas'?[]:loadInventory().filter(e=>type==='autores'?
    String(e.autor||'').split(/\s*;\s*/).some(n=>lumenTaxonomyMatch(n,from))||ids.has(e.autorId):
    lumenTaxonomyMatch(e.editorial,from)||ids.has(e.editorialId));
  const relations=type==='idiomas'?[]:[...(mapas?.influencias||[]),...(mapas?.rutas||[])].filter(rel=>type==='autores'?
    ['fuente','fuente_autor','destino','destino_autor'].some(k=>lumenTaxonomyMatch(rel[k],from))||['fuente_autor_id','destino_autor_id'].some(k=>ids.has(rel[k])):
    lumenTaxonomyMatch(rel.editorial,from)||ids.has(rel.editorial_id));
  return {entries:entries.length,inventory:inventory.length,relations:relations.length};
}
function lumenTaxonomyAssert(type,from,to,oldIds=[]){
  const r=lumenTaxonomyResiduals(type,from,oldIds);
  if(Object.values(r).some(Boolean))throw new Error(`Persisten referencias antiguas (${r.entries} libros, ${r.inventory} inventario, ${r.relations} relaciones).`);
  if(type==='idiomas'){
    if(!lumenTaxonomyMatch(normalizeIdioma(from),to))throw new Error('El alias de idioma no se resuelve al canónico.');
  }else if(!lumenTaxonomyMatch(findCanonicalEntity(type==='autores'?'aut':'edi',from)?.nombreCanonico,to))
    throw new Error('El alias no se resuelve a la identidad canónica.');
  return true;
}
function applyManualNormMerge(){
  const from=document.getElementById('manual-norm-from')?.value||'',to=document.getElementById('manual-norm-to')?.value||'';
  return lumenRunManualNormMerge(_manualNormType,from,to);
}
function lumenRunManualNormMerge(type,from,to,options={}){
  if(!from||!to||lumenTaxonomyMatch(from,to)){showToast('Selecciona origen y destino distintos');return;}
  if(!confirm(`${options.rename?'¿Cambiar nombre':'¿Fusionar'} ${from} → ${to}?\nSe conservará «${to}». Se actualizarán las fichas afectadas y se creará respaldo verificable en IndexedDB antes de guardar.`))return;
  return (async()=>{
    const inv=loadInventory();
    const includesAuthor=e=>String(e?.autor||'').split(/\s*;\s*/).some(n=>lumenTaxonomyMatch(n,from));
    const catalogBefore=loadCanonicalEntities();
    const bucket=type==='autores'?'authors':type==='editoriales'?'publishers':null;
    const idsFrom=bucket?Object.values(catalogBefore[bucket]||{}).filter(x=>[x.nombreCanonico,...(x.aliases||[])].some(v=>lumenTaxonomyMatch(v,from))).map(x=>x.id):[];
    const idsTo=bucket?Object.values(catalogBefore[bucket]||{}).filter(x=>lumenTaxonomyMatch(x.nombreCanonico,to)).map(x=>x.id):[];
    const oldIds=[...new Set([...idsFrom,canonicalEntityId(type==='autores'?'aut':'edi',from)])];
    const affectedEntries=(db.entries||[]).filter(e=>lumenTaxonomyFields(type,e,from,idsFrom[0])||
      type==='autores'&&(idsFrom.includes(e.autorId)||(e.autorIds||[]).some(id=>idsFrom.includes(id)))||
      type==='editoriales'&&idsFrom.includes(e.editorialId));
    const affectedInventory=inv.map((e,index)=>({e,index})).filter(({e})=>type==='idiomas'?false:type==='autores'?
      String(e.autor||'').split(/\s*;\s*/).some(n=>lumenTaxonomyMatch(n,from))||idsFrom.includes(e.autorId):
      lumenTaxonomyMatch(e.editorial,from)||idsFrom.includes(e.editorialId));
    const affectedRelations=[];
    if(type!=='idiomas')for(const group of ['influencias','rutas'])
      (mapas?.[group]||[]).forEach((rel,index)=>{
        const match=type==='autores'?
          ['fuente','fuente_autor','destino_autor','destino'].some(k=>lumenTaxonomyMatch(rel?.[k],from))||
          ['fuente_autor_id','destino_autor_id'].some(k=>idsFrom.includes(rel?.[k])):
          lumenTaxonomyMatch(rel?.editorial,from)||idsFrom.includes(rel?.editorial_id);
        if(match)affectedRelations.push({group,index,entry:rel});
      });
    const canonicalIds=bucket?[...Object.keys(catalogBefore[bucket]||{}),...idsFrom,...idsTo,
      canonicalEntityId(type==='autores'?'aut':'edi',from),canonicalEntityId(type==='autores'?'aut':'edi',to)]:[];
    const languageAliases=type==='idiomas'?{exists:true,value:catalogBefore.languageAliases||{}}:null;
    const snapshots={entries:lumenNormEntrySnapshots(affectedEntries),inventory:lumenNormInventorySnapshots(affectedInventory),
      relations:lumenNormRelationSnapshots(affectedRelations),
      canonical:bucket?lumenNormCanonicalSnapshots(catalogBefore,canonicalIds,bucket):[],languageAliases,unscopedRelations:[]};
    const backup=lumenNormRecordFromSnapshots(options.rename?'rename':'merge',type,from,to,snapshots);
    backup.affectedAtStart={books:affectedEntries.length,inventory:affectedInventory.length,relations:affectedRelations.length};
    if(!await persistNormalizationBackupOrOfferDownload(backup))return;
    await beginLumenNormalizationMutation();

    const oldEntries=lumenNormClone(db.entries||[]),oldInventoryRaw=localStorage.getItem(INVENTORY_KEY),oldMapsRaw=localStorage.getItem(MAPAS_KEY),oldCanonicalRaw=localStorage.getItem(CANONICAL_ENTITIES_KEY),oldMaps=lumenNormClone(mapas||loadMapas());
    let changed=0;
    try{
      const result=lumenTaxonomyApply(type,from,to,inv,oldIds,options.rename===true);
      changed=result.entries+result.inventory+result.relations;
      if(type!=='idiomas'){
        const raw=JSON.stringify(inv);
        if(!safeLocalSetItem(INVENTORY_KEY,raw,{prune:true})||localStorage.getItem(INVENTORY_KEY)!==raw)throw new Error('No se pudo persistir el inventario.');
      }
      if(type!=='idiomas'){
        const raw=JSON.stringify(mapas);
        if(!safeLocalSetItem(MAPAS_KEY,raw,{prune:true})||localStorage.getItem(MAPAS_KEY)!==raw)throw new Error('No se pudo persistir el mapa.');
      }
      if(!await saveDBDurable())throw new Error('No se pudo guardar la biblioteca en IndexedDB.');
      lumenTaxonomyAssert(type,from,to,oldIds.filter(id=>id!==result.canonicalId));
      const persisted=typeof readLumenPrimarySnapshot==='function'?await readLumenPrimarySnapshot():null;
      if(persisted?.raw){
        const stored=JSON.parse(persisted.raw);
        if((stored.entries||[]).some(e=>lumenTaxonomyFields(type,e,from,idsFrom[0])))
          throw new Error('La lectura de IndexedDB todavía contiene el nombre original.');
      }
      backup.status='completed';backup.completedAt=new Date().toISOString();backup.changedReferences=changed;await updateLumenNormBackup(backup);
    }catch(err){
      db.entries=oldEntries;mapas=oldMaps;
      restoreLocalStorageRaw(INVENTORY_KEY,oldInventoryRaw);restoreLocalStorageRaw(MAPAS_KEY,oldMapsRaw);restoreLocalStorageRaw(CANONICAL_ENTITIES_KEY,oldCanonicalRaw);
      try{await saveDBDurable();}catch(rollbackErr){console.error('[LUMEN v240] No se pudo persistir rollback de biblioteca:',rollbackErr);}
      backup.status='operation_failed';backup.failure=String(err?.message||err);await updateLumenNormBackup(backup).catch(()=>{});
      await cancelLumenNormalizationMutation().catch(e=>console.error('[LUMEN v241] Barrera de rollback:',e));
      console.error('[LUMEN v240] Merge cancelado y estado previo restaurado:',err);showToast('La fusión no se completó. Se conservó el respaldo en IndexedDB: '+err.message);return;
    }
    const cloudResult=await finishLumenNormalizationMutation();
    setManualNormType(type);
    if(typeof renderMapaInfluencias==='function'&&type==='autores')renderMapaInfluencias();
    if(typeof renderInventory==='function')renderInventory();
    showToast(cloudResult.synced?`✓ ${changed} referencias actualizadas y sincronizadas en nube`:`✓ ${changed} referencias guardadas localmente · sincronización pendiente`,5000);
  })().catch(err=>{console.error('[LUMEN v240] Merge:',err);showToast('No se pudo completar la operación: '+err.message);});
}

// v239 — editar un nombre canónico con respaldo verificable fuera de localStorage.
function editManualNormCanonicalName(){
  const kind=_manualNormType,oldName=document.getElementById('manual-norm-from')?.value;
  if(!oldName){showToast('Selecciona el nombre a editar');return;}
  const nextName=window.prompt('Nuevo nombre canónico para «'+oldName+'»:',oldName)?.trim();
  if(!nextName||lumenTaxonomyMatch(nextName,oldName))return;
  if(manualNormValues(kind).some(([name])=>lumenTaxonomyMatch(name,nextName))){showToast('El nombre ya existe. Utiliza Revisar y fusionar.');return;}
  // La misma transacción sirve para renombrar, conservando el ID si no hay destino existente.
  return lumenRunManualNormMerge(kind,oldName,nextName,{rename:true});
}

// v214.2: Dividir autores es una vista interna de Normalizar nombres.
function switchManualNormView(view) {
  const split = view === 'dividir';
  const mergePanel = document.getElementById('manual-norm-merge-content');
  const splitPanel = document.getElementById('norm-sub-dividir');
  if (mergePanel) mergePanel.style.display = split ? 'none' : 'flex';
  if (splitPanel) splitPanel.style.display = split ? 'flex' : 'none';
  const buttons = document.querySelectorAll('#norm-sub-nombres > div:first-child > button');
  buttons.forEach(btn => {
    const active = split ? btn.id === 'manual-norm-split-button' : btn.id !== 'manual-norm-split-button';
    if (!active) { btn.style.background = ''; btn.style.color = ''; }
  });
  if (split && typeof initAuthorSplitReview === 'function') initAuthorSplitReview();
}
