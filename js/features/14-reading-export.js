// ══════════════════════════════════════════════════════
//  EXPORTADOR DE LECTURA
// ══════════════════════════════════════════════════════

// v230: El selector no abre un modal ni procesa todo el historial en un solo evento.
let readingExportGeneration = 0;
let readingExportPrepared = null;
let readingExportProfile = [];

function exportarLectura() {
  const card = document.getElementById('exportar-lectura-card');
  if (!card) return;
  const controls = document.getElementById('exportar-lectura-controles');
  if (!controls) return;
  controls.hidden = false;
  controls.style.display = 'flex';
  prepareReadingExport();
}

function generarExportLectura() {
  // Compatibilidad con llamadas anteriores: preparar sin bloquear el navegador.
  return prepareReadingExport();
}

function readingExportText(registros, months, start, today) {
  if (!registros.length) return `HISTORIAL DE LECTURA — LUMEN\nPeríodo: ${start} a ${today}\nSin registros de lectura diaria en el período.`;
  // Ordenar por fecha
  registros.sort((a,b) => a.fecha.localeCompare(b.fecha));

  // Agrupar por semana ISO
  const semanas = {};
  registros.forEach(r => {
    const wk = getISOWeekKey(r.fecha);
    if (!semanas[wk]) semanas[wk] = [];
    semanas[wk].push(r);
  });

  // Construir texto de exportación
  const lineas = [];
  lineas.push('═══════════════════════════════════════════════');
  lineas.push('EXPORTACIÓN DE LECTURA — LUMEN');
  lineas.push('Generado: ' + new Date().toLocaleString('es-CL', { timeZone: LUMEN_TZ }));
  lineas.push('Período: ' + start + ' a ' + today + ' (' + months + ' meses)');
  lineas.push('═══════════════════════════════════════════════');
  lineas.push('');

  // Resumen global
  const totalPags = registros.reduce((s,r) => s + r.pags, 0);
  const anioActual = Number(today.slice(0,4));
  const totalAnioActual = registros.filter(r => r.fecha.startsWith(String(anioActual) + '-')).reduce((sum,r) => sum + r.pags,0);
  const diasConLectura = new Set(registros.map(r => r.fecha)).size;
  const semanaKeys = Object.keys(semanas).sort();
  const promPorSemana = semanaKeys.length ? Math.round(totalPags / semanaKeys.length) : 0;

  lineas.push('RESUMEN DEL PERÍODO');
  lineas.push('─────────────────────────────────────────────');
  lineas.push('Páginas en el período      : ' + totalPags);
  lineas.push('Páginas del período en ' + anioActual + ' : ' + totalAnioActual);
  lineas.push('Días con lectura          : ' + diasConLectura);
  lineas.push('Semanas con actividad     : ' + semanaKeys.length);
  lineas.push('Promedio páginas/semana   : ' + promPorSemana);
  lineas.push('');

  // Detalle por semana
  lineas.push('DETALLE POR SEMANA');
  lineas.push('─────────────────────────────────────────────');
  semanaKeys.forEach(wk => {
    const regs = semanas[wk];
    const totalSem = regs.reduce((s,r) => s + r.pags, 0);
    const dias = [...new Set(regs.map(r => r.fecha))].sort();
    const libros = [...new Set(regs.map(r => r.titulo))];
    lineas.push('');
    lineas.push('Semana ' + wk + '  (' + wk + ' → ' + addDaysToDateStr(wk, 6) + ')');
    lineas.push('  Páginas     : ' + totalSem);
    lineas.push('  Días activos: ' + dias.length + '/7');
    lineas.push('  Libros      : ' + libros.join(' | '));
    // Día a día
    dias.forEach(fecha => {
      const del_dia = regs.filter(r => r.fecha === fecha);
      const pag_dia = del_dia.reduce((s,r) => s + r.pags, 0);
      const dia_nombre = new Date(fecha + 'T12:00:00').toLocaleDateString('es-CL', {weekday:'short', day:'2-digit', month:'2-digit', timeZone:LUMEN_TZ});
      lineas.push('    ' + dia_nombre + '  ' + pag_dia + ' págs');
    });
  });

  lineas.push('');
  lineas.push('═══════════════════════════════════════════════');
  lineas.push('DATOS CRUDOS (fecha, libro, páginas_leídas)');
  lineas.push('─────────────────────────────────────────────');
  lineas.push('fecha,libro,autor,pags_leidas,pag_actual,total_pags');
  registros.forEach(r => {
    const csv = value => '"' + String(value ?? '').replace(/"/g,'""') + '"';
    lineas.push([r.fecha, csv(r.titulo), csv(r.autor), r.pags, r.pagActual, r.totalPags||''].join(','));
  });

  return lineas.join('\n');
}

async function readingExportDailyInRange(start, today, generation) {
  const result = [];
  const entries = (db.entries || []).filter(e => e.type === 'libro' && Array.isArray(e.readDates) && e.readDates.length);
  for (let i = 0; i < entries.length; i++) {
    if (generation !== readingExportGeneration) return null;
    const libro = entries[i];
    // Calcular las diferencias antes de filtrar fechas: preserva la página previa.
    const norm = normalizeBookReadDates(libro.readDates).filter(r => r.pag !== null);
    for (let k = 0; k < norm.length; k++) {
      const pags = k === 0 ? Number(norm[k].pag || 0) : Math.max(0, Number(norm[k].pag || 0) - Number(norm[k-1].pag || 0));
      if (pags <= 0 || norm[k].date < start || norm[k].date > today) continue;
      result.push({fecha:norm[k].date,titulo:libro.titulo||'',autor:libro.autor||'',pags,pagActual:norm[k].pag,totalPags:libro.paginas||null,libroId:libro.id});
    }
    if (i % 8 === 7) await new Promise(resolve => setTimeout(resolve, 0));
  }
  return result;
}

async function prepareReadingExport() {
  const generation = ++readingExportGeneration;
  const button = document.getElementById('exportar-lectura-copy');
  const status = document.getElementById('exportar-lectura-estado');
  const months = Number(document.getElementById('exportar-lectura-periodo')?.value || 12);
  const today = typeof todaySantiagoStr === 'function' ? todaySantiagoStr() : new Date().toISOString().slice(0,10);
  const start = readingExportStartDate(today, months);
  const begin = performance.now();
  readingExportPrepared = null;
  if (button) button.disabled = true;
  if (status) status.textContent = 'Preparando…';
  try {
    await new Promise(resolve => setTimeout(resolve, 0));
    const registros = await readingExportDailyInRange(start, today, generation);
    if (generation !== readingExportGeneration || !registros) return;
    const extractMs = Math.round(performance.now() - begin);
    const text = readingExportText(registros, months, start, today);
    if (generation !== readingExportGeneration) return;
    readingExportPrepared = {text,months,start,today};
    readingExportProfile.push({months,records:registros.length,extractMs,totalMs:Math.round(performance.now()-begin)});
    if (readingExportProfile.length > 20) readingExportProfile.shift();
    window.__LUMEN_READING_EXPORT_PROFILES__ = readingExportProfile;
    if (status) status.textContent = `${registros.length} registros · listo para copiar`;
    if (button) button.disabled = false;
  } catch(e) {
    if (generation !== readingExportGeneration) return;
    if (status) status.textContent = 'Error al preparar el historial';
    console.error('[LUMEN v230] Error en exportación de lectura:',e);
  }
}

async function copiarExportLectura() {
  const data = readingExportPrepared;
  if (!data) return;
  // Copia solo después del gesto del usuario; el cálculo ya está preparado.
  const ok = await copiarTextoLumen(data.text);
  showToast(ok ? '✓ Historial copiado al portapapeles' : 'No se pudo copiar. Revisa los permisos del navegador.');
}

// Restar meses calendario en UTC y ajustar a fin de mes cuando corresponda.
function readingExportStartDate(today, months) {
  const [y,m,d] = String(today).split('-').map(Number);
  const first = new Date(Date.UTC(y,m - 1 - months,1));
  const yy = first.getUTCFullYear(), mm = first.getUTCMonth();
  const lastDay = new Date(Date.UTC(yy, mm+1, 0)).getUTCDate();
  return [yy,String(mm+1).padStart(2,'0'),String(Math.min(d,lastDay)).padStart(2,'0')].join('-');
}

async function copiarTextoLumen(text) {
  try {
    if(navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch(e) { /* Usar método alternativo. */ }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0';
  document.body.appendChild(ta);
  ta.focus(); ta.select();
  try { return !!document.execCommand('copy'); }
  finally { ta.remove(); }
}


// Conserva la exportación del informe de consistencia independiente del historial.
async function copiarReporteConsistenciaLectura() {
  const text = document.getElementById('exportar-lectura-output')?.value || '';
  const ok = await copiarTextoLumen(text);
  showToast(ok ? '✓ Informe copiado' : 'No se pudo copiar el informe');
}
