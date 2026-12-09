// LUMEN v233 — bootstrap modular
'use strict';

const LUMEN_ASSET_VERSION = '233';
const lumenVersionedPath = path => path + (path.includes('?') ? '&' : '?') + 'v=' + LUMEN_ASSET_VERSION;

const LUMEN_HTML_MANIFEST = {
  "auth": [
    "views/shell/auth.html"
  ],
  "app": [
    "views/screens/home.html",
    "views/screens/library.html",
    "views/screens/year.html",
    "views/screens/itineraries.html",
    "views/screens/stats.html",
    "views/screens/habits.html",
    "views/screens/maps.html",
    "views/modals/wiki-export.html",
    "views/modals/bibliography.html",
    "views/modals/influences.html",
    "views/modals/routes.html",
    "views/shell/user-menu.html",
    "views/shell/bottom-nav.html"
  ],
  "modal": [
    "views/modals/add-entry.html",
    "views/modals/manga-detail-history.html",
    "views/modals/import-restore-inventory.html",
    "views/modals/reading-current.html",
    "views/modals/series-current.html",
    "views/modals/progress.html",
    "views/modals/notes.html",
    "views/modals/challenge.html",
    "views/modals/genres.html",
    "views/modals/auth-sync.html",
    "views/modals/discover.html",
    "views/modals/library-filter.html",
    "views/modals/json-book-defaults.html"
  ]
};
const LUMEN_JS_MANIFEST = [
  "js/core/01-firebase-data.js",
  "js/core/02-canonical-history-sync.js",
  "js/core/17-sync-v2.js",
  "js/core/18-local-persistence-actions.js",
  "js/taxonomy-registry.js",
  "js/literary-metadata.js",
  "js/metadata-inference.js",
  "js/core/03-navigation-entry-search.js",
  "js/features/04-home-plan.js",
  "js/features/05-library-notes.js",
  "js/features/06-year-stats.js",
  "js/features/07-import-recovery.js",
  "js/features/08-reading-progress.js",
  "js/core/09-auth-runtime.js",
  "js/features/10-habits.js",
  "js/features/11-maps-influences.js",
  "js/maps/graph-metrics.js",
  "js/features/12-routes-graphs.js",
  "js/features/13-movies-normalization.js",
  "js/author-split-review.js",
  "js/bibliography-completeness.js",
  "js/maps/map-viewport.js",
  "js/features/14-reading-export.js",
  "js/features/15-manga.js",
  "js/features/16-inventory.js",
  "js/inventory-json-import.js",
  "js/recommendations.js",
  "js/data/assets.js",
  "js/features/17-itineraries.js",
];

async function loadFragment(path, targetId) {
  const res = await fetch(lumenVersionedPath(path), {cache:'no-store'});
  if (!res.ok) throw new Error(`No se pudo cargar ${path} (${res.status})`);
  const html = await res.text();
  document.getElementById(targetId).insertAdjacentHTML('beforeend', html);
}

function loadScript(path) {
  return new Promise((resolve, reject) => {
    const startedAt = performance.now();
    const s = document.createElement('script');
    s.src = lumenVersionedPath(path);
    s.async = false;
    s.onload = () => {
      const data = window.__LUMEN_DIAGNOSTICS__;
      if (data) {
        if (!Array.isArray(data.moduleTimings)) data.moduleTimings = [];
        data.moduleTimings.push({module:path,loadAndExecuteMs:Math.round((performance.now()-startedAt)*10)/10});
      }
      resolve();
    };
    s.onerror = () => reject(new Error(`No se pudo cargar ${path}`));
    document.body.appendChild(s);
  });
}

async function bootLumen() {
  const bootStarted = performance.now();
  const phase = (name, ms, count) => window.__LUMEN_DIAGNOSTICS__.bootPhases.push({phase:name,ms:Math.round(ms),count});
  window.__LUMEN_DIAGNOSTICS__ = {version:'233',bootStarted,resources:[],failures:[],bootPhases:[],moduleTimings:[],bootDurationMs:null};
  const status = document.getElementById('boot-status');
  try {
    const htmlStarted = performance.now();
    const groups = [['auth','lumen-auth-root'],['app','app'],['modal','lumen-modal-root']];
    const ordered = groups.flatMap(([group,id]) => LUMEN_HTML_MANIFEST[group].map(path=>({path,id})));
    // Descargar vistas en paralelo; insertarlas estrictamente en el orden del manifiesto.
    const html = await Promise.all(ordered.map(async item => {
      const res = await fetch(lumenVersionedPath(item.path), {cache:'default'});
      if (!res.ok) throw new Error(`No se pudo cargar ${item.path} (${res.status})`);
      return res.text();
    }));
    phase('descarga_html',performance.now()-htmlStarted,ordered.length);
    const insertStarted=performance.now();
    ordered.forEach((item,i)=>document.getElementById(item.id).insertAdjacentHTML('beforeend',html[i]));
    phase('montaje_html',performance.now()-insertStarted,ordered.length);
    const jsStarted=performance.now();
    for (const path of LUMEN_JS_MANIFEST) await loadScript(path);
    phase('modulos_js',performance.now()-jsStarted,LUMEN_JS_MANIFEST.length);
    const diagnosticsStarted=performance.now();
    await loadScript('js/diagnostics.js');
    phase('diagnostico',performance.now()-diagnosticsStarted,1);
    const finishStarted=performance.now();
    document.documentElement.classList.add('lumen-ready');
    if (status) status.remove();
    window.__LUMEN_MODULAR_BOOT_OK__ = true;
    phase('habilitar_interfaz',performance.now()-finishStarted,1);
    window.__LUMEN_DIAGNOSTICS__.bootDurationMs = Math.round(performance.now() - bootStarted);
    window.dispatchEvent(new Event('lumen:boot-complete'));
  } catch (err) {
    console.error('[LUMEN v233] Error de arranque modular:',err);
    if (status) status.textContent='No se pudo iniciar LUMEN: '+String(err.message||err);
    window.__LUMEN_MODULAR_BOOT_ERROR__ = String(err.message||err);
    window.__LUMEN_DIAGNOSTICS__.failures.push(String(err.message||err));
  }
}

bootLumen();
