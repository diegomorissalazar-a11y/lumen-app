// ═══════════════════════════════════════════════════════════════
// v173 — Persistencia local robusta para Safari/iOS
// Las portadas base64 se respaldan en IndexedDB y localStorage
// conserva solo el modelo liviano. Así un QuotaExceededError no
// interrumpe los botones de Guardar/Terminé ni deja modales abiertos.
// ═══════════════════════════════════════════════════════════════
const LUMEN_ASSET_DB = 'lumen_assets_v1';
const LUMEN_ASSET_STORE = 'images';
let _assetDbPromise = null;

function openLumenAssetDB() {
  if (_assetDbPromise) return _assetDbPromise;
  _assetDbPromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('IndexedDB no disponible')); return; }
    const req = indexedDB.open(LUMEN_ASSET_DB, 1);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(LUMEN_ASSET_STORE)) idb.createObjectStore(LUMEN_ASSET_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('No se pudo abrir IndexedDB'));
  });
  return _assetDbPromise;
}

function localAssetKey(entryId, field='cover') { return `${entryId || 'sin-id'}:${field}`; }

async function putLocalAsset(key, value) {
  if (!value || !isBase64Image(value)) return false;
  const idb = await openLumenAssetDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(LUMEN_ASSET_STORE, 'readwrite');
    tx.objectStore(LUMEN_ASSET_STORE).put(value, key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('No se pudo guardar la imagen local'));
  });
}

async function getLocalAsset(key) {
  try {
    const idb = await openLumenAssetDB();
    return await new Promise((resolve, reject) => {
      const tx = idb.transaction(LUMEN_ASSET_STORE, 'readonly');
      const req = tx.objectStore(LUMEN_ASSET_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (_) { return null; }
}

async function deleteLocalAsset(key) {
  if (!key) return false;
  try {
    const idb = await openLumenAssetDB();
    return await new Promise((resolve, reject) => {
      const tx = idb.transaction(LUMEN_ASSET_STORE, 'readwrite');
      tx.objectStore(LUMEN_ASSET_STORE).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('No se pudo eliminar el recurso local'));
    });
  } catch (_) { return false; }
}

function lightweightLocalDB(sourceDb) {
  const clone = JSON.parse(JSON.stringify(sourceDb || {entries:[]}));
  (clone.entries || []).forEach(e => {
    Object.keys(e || {}).forEach(k => {
      if (isBase64Image(e[k])) {
        if (k === 'cover' && typeof isLocalCoverEligible === 'function' && isLocalCoverEligible(e)) {
          e.coverAssetId = e.coverAssetId || localAssetKey(e.id, 'cover');
        }
        e[k] = '__local_image__';
      }
    });
  });
  return clone;
}

async function stashLocalImages(entries) {
  const jobs = [];
  (entries || []).forEach(e => {
    Object.keys(e || {}).forEach(k => {
      if (isBase64Image(e[k])) {
        const key = (k === 'cover' && e.coverAssetId) ? e.coverAssetId : localAssetKey(e.id, k);
        jobs.push(putLocalAsset(key, e[k]).catch(err => console.warn('[LUMEN v190] asset IDB:', err)));
      }
    });
  });
  if (jobs.length) await Promise.all(jobs);
  return jobs.length;
}

async function hydrateLocalImagesFromIDB() {
  let restored = 0;
  const jobs = [];
  (db.entries || []).forEach(e => {
    Object.keys(e || {}).forEach(k => {
      if (e[k] === '__local_image__') {
        const key = (k === 'cover' && e.coverAssetId) ? e.coverAssetId : localAssetKey(e.id, k);
        jobs.push(getLocalAsset(key).then(v => { if (v) { e[k] = v; restored++; } }));
      }
    });
  });
  if (jobs.length) await Promise.all(jobs);
  if (restored) {
    console.info(`[LUMEN v202] ${restored} imagen(es) restauradas desde IndexedDB`);
    try { refreshCurrentScreen(); } catch (_) {}
  }
  return restored;
}

function isQuotaExceeded(err) {
  return !!err && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22 || /quota/i.test(err.message || ''));
}

function pruneTransientLocalBackups() {
  const patterns = [
    /^lumen_mapas_backup_before_/,
    /^lumen_mapas_v1_backup_before_import$/,
    /^lumen_db_v1_backup_/,
    /^lumen_wiki_rollback/,
    /^lumen_restore_v1$/
  ];
  const doomed = [];
  for (let i=0; i<localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && patterns.some(rx => rx.test(k))) doomed.push(k);
  }
  doomed.forEach(k => { try { localStorage.removeItem(k); } catch (_) {} });
  if (doomed.length) console.info('[LUMEN v240] backups locales transitorios limpiados:', doomed.length);
  return doomed.length;
}

function safeLocalSetItem(key, value, opts={}) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    if (!isQuotaExceeded(err)) {
      console.error('[LUMEN v240] localStorage error:', key, err);
      return false;
    }
    console.warn('[LUMEN v240] Cuota local excedida en', key);
    if (opts.prune !== false) pruneTransientLocalBackups();
    try { localStorage.setItem(key, value); return true; }
    catch (err2) { console.warn('[LUMEN v240] Reintento local falló:', key, err2); return false; }
  }
}

// v240 — escritura serializada del snapshot principal en IndexedDB.
let _lumenPrimaryWriteQueue = Promise.resolve();
function enqueueLumenPrimaryWrite(raw){
  const task=_lumenPrimaryWriteQueue.then(async()=>{
    if(typeof writeLumenPrimarySnapshot!=='function')throw new Error('Almacenamiento principal IndexedDB no inicializado.');
    await writeLumenPrimarySnapshot(raw);
    const verified=await readLumenPrimarySnapshot();
    if(!verified||verified.raw!==raw)throw new Error('La biblioteca guardada no pudo verificarse en IndexedDB.');
    window.__LUMEN_PRIMARY_DB_RAW__=raw;
    window.__LUMEN_PRIMARY_STORAGE_MODE__='indexeddb';
    return true;
  });
  _lumenPrimaryWriteQueue=task.catch(()=>{});
  return task;
}
function persistDBLocal(){
  try{
    if(typeof normalizeLocalCoverRefs==='function')normalizeLocalCoverRefs(db.entries||[]);
    const assetsPromise=stashLocalImages(db.entries||[]).catch(err=>{console.warn('[LUMEN v240] Recursos gráficos pendientes:',err);return 0;});
    const light=JSON.stringify(lightweightLocalDB(db));
    if(typeof writeLumenPrimarySnapshot==='function'&&window.__LUMEN_PRIMARY_STORAGE_MODE__!=='legacy-fallback'){
      window.__LUMEN_PRIMARY_DB_RAW__=light;
      const promise=assetsPromise.then(()=>enqueueLumenPrimaryWrite(light));
      promise.catch(err=>{console.error('[LUMEN v240] No se pudo persistir la biblioteca en IndexedDB:',err);showToast('⚠ No se pudo guardar la biblioteca localmente. No cierres la pestaña hasta exportar un respaldo.',6000);});
      return {ok:true,queued:true,promise};
    }
    // Fallback explícito para navegadores sin IndexedDB. No se declara éxito si localStorage está lleno.
    const ok=safeLocalSetItem(DB_KEY,light,{prune:true});
    return {ok,compact:true,error:ok?null:new Error('IndexedDB no disponible y la cuota de almacenamiento local está agotada.')};
  }catch(err){console.error('[LUMEN v240] persistDBLocal:',err);return {ok:false,error:err};}
}
async function saveDBDurable(){
  const result=persistDBLocal();
  if(!result?.ok)return false;
  if(result.promise){await result.promise;return true;}
  return result.ok===true;
}

async function compactLocalDBOnStartup(){
  try{
    const hasBase64=(db.entries||[]).some(e=>Object.values(e||{}).some(v=>isBase64Image(v)));
    if(hasBase64)await stashLocalImages(db.entries||[]);
    const saved=await saveDBDurable();
    if(!saved)throw new Error('No se pudo verificar el guardado de la biblioteca.');
    // La copia local heredada solo se elimina cuando el snapshot IndexedDB quedó verificado.
    if(window.__LUMEN_PRIMARY_STORAGE_MODE__==='indexeddb'){
      const verified=await readLumenPrimarySnapshot();
      if(verified?.raw===window.__LUMEN_PRIMARY_DB_RAW__)try{localStorage.removeItem(DB_KEY);}catch(_){}
    }
    await hydrateLocalImagesFromIDB();
    if(window.__LUMEN_PRIMARY_STORAGE_MODE__==='indexeddb')console.info('[LUMEN v240] Persistencia principal IndexedDB verificada.');
    else console.warn('[LUMEN v240] Persistencia en modo localStorage de compatibilidad.');
    return true;
  }catch(err){console.warn('[LUMEN v240] Compactación/migración local no completada:',err);return false;}
}

let _lumenCloudWriteSerial = Promise.resolve();
// v241 — una normalización confirmada localmente debe llegar a Firestore antes
// de aceptar una lectura remota que pueda restaurar valores anteriores.
async function beginLumenNormalizationMutation(){
  if(window.__LUMEN_NORM_OPERATION_ACTIVE__)throw new Error('Otra normalización está en curso.');
  window.__LUMEN_NORM_OPERATION_ACTIVE__=true;
  window.__LUMEN_NORM_MUTATION_EPOCH__=(window.__LUMEN_NORM_MUTATION_EPOCH__||0)+1;
  try{
    await writeLumenNormalizationSyncFlag(true);
  }catch(err){
    window.__LUMEN_NORM_OPERATION_ACTIVE__=false;
    throw new Error('No se pudo proteger la normalización pendiente de sincronizar: '+err.message);
  }
}
async function cancelLumenNormalizationMutation(){
  window.__LUMEN_NORM_OPERATION_ACTIVE__=false;
  await writeLumenNormalizationSyncFlag(false);
}
async function finishLumenNormalizationMutation(){
  window.__LUMEN_NORM_OPERATION_ACTIVE__=false;
  if(!currentUser){
    return {synced:false,reason:'sin sesión activa; cambio local protegido'};
  }
  try{
    // Sincronización explícita, no meramente una cola eventual.
    await syncToFirestore();
    return {synced:true};
  }catch(err){
    console.warn('[LUMEN v241] Normalización local segura; nube pendiente:',err);
    // Dejar el marcador en IndexedDB para que una lectura remota no la revierta.
    queueCloudSyncV178(4000);
    return {synced:false,reason:err.message};
  }
}
async function syncToFirestore() {
  // Las escrituras de nube van en serie: un guardado anterior a una fusión
  // nunca puede finalizar después y sobrescribir su resultado.
  const task=_lumenCloudWriteSerial.then(async()=>{
    if (!currentUser) return;
    if(window.__LUMEN_NORM_OPERATION_ACTIVE__)throw new Error('Normalización en curso: envío pospuesto.');
    const epoch=window.__LUMEN_NORM_MUTATION_EPOCH__||0;
    try {
      await getValidToken();
      if(window.__LUMEN_NORM_OPERATION_ACTIVE__)throw new Error('Normalización iniciada durante la preparación de nube.');
      const result=await writeCloudV162(currentUser.uid);
      // Una operación iniciada mientras se transmitían los datos puede haber
      // producido un estado nuevo que todavía NO está en este envío.
      if(window.__LUMEN_NORM_SYNC_PENDING__ && !window.__LUMEN_NORM_OPERATION_ACTIVE__ && epoch===(window.__LUMEN_NORM_MUTATION_EPOCH__||0))await writeLumenNormalizationSyncFlag(false);
      setSyncStatus('ok');
      setLastSync();
      console.info('[LUMEN v241] Sync V2 OK',result);
      return result;
    } catch(e) {
      setSyncStatus('offline');
      console.error('[LUMEN v241] Sync V2 error:',e.code||'',e.message,e);
      throw e;
    }
  });
  _lumenCloudWriteSerial=task.catch(()=>{});
  return task;
}

function queueCloudSyncV178(delay=900) {
  if (!currentUser) return;
  clearTimeout(_saveDebounceTimer);
  _saveDebounceTimer = setTimeout(async () => {
    setSyncStatus('syncing');
    try {
      await syncToFirestore();
    } catch (e) {
      // La nube nunca bloquea una acción local ya aceptada.
      console.warn('[LUMEN v240] sync pendiente:', e?.message || e);
      showToast(`⚠ Cambio local guardado; nube pendiente${e?.message ? ': '+e.message : ''}`, 4200);
    }
  }, delay);
}

function saveDB() {
  // v178: el guardado común NO recorre toda la biblioteca ni reconstruye Gephi.
  // Las entidades se normalizan en sus propios flujos (libro, influencia, historia, JSON).
  let localResult;
  try {
    localResult = persistDBLocal();
  } catch (err) {
    // Último cortafuego: ningún error de persistencia debe matar el onclick.
    console.error('[LUMEN v240] saveDB:', err);
    localResult = {ok:false, error:err};
  }

  if (!localResult?.ok) {
    // El cambio ya está en memoria. Informar sin lanzar excepción ni impedir cerrar el modal.
    showToast('⚠ Cambio aplicado en esta sesión; falta persistencia local.', 4200);
  }
  queueCloudSyncV178(900);
  return localResult?.ok !== false;
}

// Wrapper reutilizable para acciones de botones que persisten datos.
// Centraliza errores para que un fallo JS no parezca un botón "muerto".
function lumenSafeAction(label, action, opts={}) {
  try {
    const result = action();
    if (result && typeof result.then === 'function') {
      return result.catch(err => {
        console.error(`[LUMEN v240] ${label}:`, err);
        showToast(`⚠ ${label}: ${err?.message || 'error inesperado'}`, 4800);
        return false;
      });
    }
    return result;
  } catch (err) {
    console.error(`[LUMEN v240] ${label}:`, err);
    showToast(`⚠ ${label}: ${err?.message || 'error inesperado'}`, 4800);
    return false;
  }
}

async function manualSaveToCloud() {
  closeUserMenu();
  if (!currentUser) { showToast('Inicia sesión primero'); return; }
  setSyncStatus('syncing');
  showToast('⏳ Guardando por bloques...', 2200);
  try {
    await getValidToken();
    const result = await syncToFirestore();
    setLastSync();
    setSyncStatus('ok');
    showToast(`✓ ${result.entryCount} registros guardados en ${result.chunkCount} bloque${result.chunkCount===1?'':'s'}`, 3800);
  } catch(e) {
    setSyncStatus('offline');
    showToast(`⚠ Error al guardar: ${e.message}`, 5000);
    console.error('[LUMEN v240] manualSave error:', e);
  }
}

async function pullAndMerge(uid, silent) {
  try {
    if(window.__LUMEN_NORM_OPERATION_ACTIVE__)return;
    if(window.__LUMEN_NORM_SYNC_PENDING__){
      try{await syncToFirestore();}catch(err){console.warn('[LUMEN v241] Lectura remota pospuesta hasta sincronizar normalización:',err);if(!silent)showToast('La normalización local aún no está sincronizada. Se evitó sobrescribirla.',4500);return;}
    }
    if (auth.currentUser) await auth.currentUser.getIdToken(false);
    if (typeof readCloudCompatibleV162 !== 'function') throw new Error('Módulo de lectura cloud v2 no está cargado');
    const remote = await readCloudCompatibleV162(uid);
    if(window.__LUMEN_NORM_OPERATION_ACTIVE__||window.__LUMEN_NORM_SYNC_PENDING__)return;
    if (!remote) { if (!silent) showToast('La nube no tiene datos aún'); return; }
    if(remote.entryTombstones&&typeof mergeLumenEntryTombstones==='function')mergeLumenEntryTombstones(remote.entryTombstones);
    const merged = mergeEntries(db.entries, remote.entries || []);
    restoreLocalImages(merged);
    db.entries = merged;
    // v201: el snapshot local guarda placeholders; rehidratar desde IndexedDB
    // antes de renderizar evita que una sincronización haga desaparecer la portada.
    if (typeof hydrateLocalImagesFromIDB === 'function') await hydrateLocalImagesFromIDB();
    persistDBLocal();
    applyRemoteModulesV162(remote);
    setLastSync();
    setSyncStatus('ok');
    if (!silent) showToast(`✓ Nube cargada: ${db.entries.length} registros`, 3200);
    renderHome();
  } catch(e) {
    setSyncStatus('offline');
    console.error('[LUMEN v240] pull error:', e);
    if (!silent) showToast(`⚠ Error al cargar: ${e.message}`, 4500);
  }
}

async function manualLoadFromCloud() {
  closeUserMenu();
  if (!currentUser) { showToast('Inicia sesión primero'); return; }
  setSyncStatus('syncing');
  showToast('⏳ Leyendo bloques de nube...', 2200);
  await pullAndMerge(currentUser.uid, false);
}

function subscribeToFirestore(uid) {
  if (unsubscribeSnapshot) unsubscribeSnapshot();
  if (typeof cloudDocRefV162 !== 'function') {
    console.warn('[LUMEN v224] Escucha Firestore diferida: módulo cloud no disponible');
    return;
  }
  const manifestRef = cloudDocRefV162(uid, LUMEN_SYNC_MANIFEST_DOC);
  unsubscribeSnapshot = manifestRef.onSnapshot({ includeMetadataChanges:false }, async snap => {
    if (!snap.exists || snap.metadata.hasPendingWrites || isSyncing) return;
    if(window.__LUMEN_NORM_OPERATION_ACTIVE__||window.__LUMEN_NORM_SYNC_PENDING__)return;
    try {
      const remote = await readCloudV162(uid);
      if(window.__LUMEN_NORM_OPERATION_ACTIVE__||window.__LUMEN_NORM_SYNC_PENDING__)return;
    if(remote?.canonicalEntities) saveCanonicalEntities(remote.canonicalEntities);
      if (!remote) return;
      if(remote.entryTombstones&&typeof mergeLumenEntryTombstones==='function')mergeLumenEntryTombstones(remote.entryTombstones);
      const merged = mergeEntries(db.entries, remote.entries || []);
      restoreLocalImages(merged);
      db.entries = merged;
      if (typeof hydrateLocalImagesFromIDB === 'function') await hydrateLocalImagesFromIDB();
      persistDBLocal();
      applyRemoteModulesV162(remote);
      setLastSync();
      setSyncStatus('ok');
      renderHome();
    } catch(e) {
      console.warn('[LUMEN v240] snapshot error:', e.message);
    }
  }, e => {
    setSyncStatus('offline');
    console.warn('[LUMEN v240] listener error:', e.message);
  });
}

window.lumenSyncDiagnostico = function() {
  const { entries, modules } = buildCloudDataV162();
  const chunks = chunkEntriesV162(entries);
  const report = {
    version:'v177', schema:LUMEN_SYNC_SCHEMA,
    registros:entries.length,
    bloques:chunks.length,
    bloquesKB:chunks.map(c => Math.round(lumenUtf8Bytes({entries:c})/1024)),
    modulosKB:Math.round(lumenUtf8Bytes(modules)/1024),
    localStorageKB:Math.round(lumenUtf8Bytes(localStorage.getItem(DB_KEY)||'')/1024),
    primaryStorage:window.__LUMEN_PRIMARY_STORAGE_MODE__||'unknown',
    primaryStorageBytes:Math.round(lumenUtf8Bytes(window.__LUMEN_PRIMARY_DB_RAW__||'')),
    usuario:currentUser ? currentUser.uid : null
  };
  console.table(report);
  console.info('[LUMEN v240] Diagnóstico completo', report);
  return report;
};


// v177 — diagnóstico global de acciones: deja trazabilidad de excepciones de clicks sin romper la app.
window.addEventListener('error', function(ev){
  if (ev?.error) console.error('[LUMEN v240] error global de UI:', ev.error);
});
window.addEventListener('unhandledrejection', function(ev){
  console.error('[LUMEN v240] promesa no controlada:', ev.reason);
});
