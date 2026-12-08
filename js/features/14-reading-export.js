// ══════════════════════════════════════════════════════
//  EXPORTADOR DE LECTURA
// ══════════════════════════════════════════════════════

function exportarLectura() {
  const modal = document.getElementById('modal-exportar-lectura');
  if (modal) modal.style.display = 'flex';
  generarExportLectura();
}

function generarExportLectura() {
  // Fuente única compartida con Inicio, Mi Año y Estadísticas.
  const months = Number(document.getElementById('exportar-lectura-periodo')?.value || 12);
  const today = typeof todaySantiagoStr === 'function' ? todaySantiagoStr() : new Date().toISOString().slice(0,10);
  const start = readingExportStartDate(today, months);
  const registros = getReadingDailyRecords().filter(r => r.fecha >= start && r.fecha <= today);
  const summary = document.getElementById('exportar-lectura-resumen');
  if (summary) summary.textContent = `${months} meses · ${start} a ${today} · ${registros.length} registros · ${new Set(registros.map(r => r.libroId || r.titulo)).size} libros`;
  if (!registros.length) {
    document.getElementById('exportar-lectura-output').value = `HISTORIAL DE LECTURA — LUMEN\nPeríodo: ${start} a ${today}\nSin registros de lectura diaria en el período.`;
    return;
  }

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

  document.getElementById('exportar-lectura-output').value = lineas.join('\n');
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

async function copiarExportLectura() {
  generarExportLectura();
  const text = document.getElementById('exportar-lectura-output')?.value || '';
  const ok = await copiarTextoLumen(text);
  showToast(ok ? '✓ Historial copiado al portapapeles' : 'No se pudo copiar. Revisa los permisos del navegador.');
}
