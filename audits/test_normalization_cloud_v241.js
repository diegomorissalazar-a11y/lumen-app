'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('js/core/18-local-persistence-actions.js','utf8');
function extract(name){
  const start=src.indexOf('async function '+name+'(');
  assert(start>=0,name+' found');const bodyStart=src.indexOf('{',start);let depth=0;
  for(let i=bodyStart;i<src.length;i++){
    if(src[i]==='{')depth++;
    else if(src[i]==='}'&&--depth===0)return src.slice(start,i+1);
  }
  throw Error('Unbalanced '+name);
}
const functionNames=['beginLumenNormalizationMutation','cancelLumenNormalizationMutation','finishLumenNormalizationMutation','syncToFirestore','pullAndMerge'];
const window={__LUMEN_NORM_SYNC_PENDING__:false,__LUMEN_NORM_OPERATION_ACTIVE__:false};
const cloud={entries:[{id:'1',editorial:'Editorial Anagrama',_updatedAt:1}]};
const db={entries:[{id:'1',editorial:'Anagrama',_updatedAt:1000}]};
let writeCount=0, remoteReadCount=0, remoteFail=false, cloudFail=false;
const ctx={window,console,Promise,Date,db,showToast(){},
 currentUser:{uid:'u'},auth:{currentUser:{getIdToken:async()=>true}},
 setSyncStatus(){},setLastSync(){},getValidToken:async()=>{},
 writeLumenNormalizationSyncFlag:async active=>{window.__LUMEN_NORM_SYNC_PENDING__=active;return true;},
 writeCloudV162:async()=>{if(cloudFail)throw Error('offline');writeCount++;cloud.entries=JSON.parse(JSON.stringify(db.entries));return {entryCount:1};},
 readCloudCompatibleV162:async()=>{remoteReadCount++;return cloud;},
 mergeEntries:(local,remote)=>local.map(e=>{
    const r=remote.find(x=>x.id===e.id);return r&&r._updatedAt>e._updatedAt?r:e;
 }),
 restoreLocalImages(){},hydrateLocalImagesFromIDB:async()=>{},persistDBLocal(){},applyRemoteModulesV162(){},renderHome(){},
 queueCloudSyncV178(){},clearTimeout(){},setTimeout(){},isSyncing:false
};
vm.createContext(ctx);
vm.runInContext('let _lumenCloudWriteSerial=Promise.resolve();\n'+functionNames.map(extract).join('\n'),ctx);
(async()=>{
  await ctx.beginLumenNormalizationMutation();
  assert.equal(window.__LUMEN_NORM_SYNC_PENDING__,true);
  assert.equal(window.__LUMEN_NORM_OPERATION_ACTIVE__,true);
  await ctx.pullAndMerge('u',true);
  assert.equal(remoteReadCount,0,'pull blocked while mutation active');
  cloudFail=true;
  const pending=await ctx.finishLumenNormalizationMutation();
  assert.equal(pending.synced,false);
  assert.equal(window.__LUMEN_NORM_SYNC_PENDING__,true,'failed cloud sync remains protected');
  await ctx.pullAndMerge('u',true);
  assert.equal(remoteReadCount,0,'stale remote not applied after failed sync');
  assert.equal(db.entries[0].editorial,'Anagrama');
  cloudFail=false;
  await ctx.pullAndMerge('u',true);
  assert.equal(window.__LUMEN_NORM_SYNC_PENDING__,false);
  assert.equal(writeCount,1,'cloud commit executed before pull');
  assert.equal(cloud.entries[0].editorial,'Anagrama');
  assert.equal(db.entries[0].editorial,'Anagrama');
  await ctx.beginLumenNormalizationMutation();
  await ctx.cancelLumenNormalizationMutation();
  assert.equal(window.__LUMEN_NORM_SYNC_PENDING__,false,'rollback removes barrier');
  console.log('PASS v241: mutation lock, cloud failure retention, stale pull blocking, cloud commit before merge, rollback unlock');
})().catch(err=>{console.error(err);process.exit(1)});
