'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const mem=new Map();let writes=0;
let stored=null;
const context={
 console,window:{addEventListener(){},__LUMEN_PRIMARY_STORAGE_MODE__:'indexeddb'},
 db:{entries:[{id:'b1',type:'libro',titulo:'Prueba'}]},DB_KEY:'lumen_db_v1',
 normalizeLocalCoverRefs(){},isBase64Image:()=>false,isLocalCoverEligible:()=>false,
 writeLumenPrimarySnapshot:async raw=>{stored=raw;writes++;},readLumenPrimarySnapshot:async()=>({raw:stored}),
 safeLocalSetItem:(k,v)=>{mem.set(k,v);return true;},localStorage:{getItem:k=>mem.get(k)||null,removeItem:k=>mem.delete(k)},
 currentUser:null,clearTimeout(){},setTimeout(){},showToast(){},
};
vm.createContext(context);vm.runInContext(fs.readFileSync('js/core/18-local-persistence-actions.js','utf8'),context);
(async()=>{
 assert.equal(await context.saveDBDurable(),true);
 assert.equal(writes,1);
 assert(JSON.parse(stored).entries.some(e=>e.id==='b1'));
 assert.equal(mem.has('lumen_db_v1'),false,'main DB no longer writes to localStorage');
 console.log('PASS v240 primary persistence: saveDBDurable awaits verified IndexedDB write and does not consume localStorage quota');
})().catch(e=>{console.error(e);process.exit(1)});
