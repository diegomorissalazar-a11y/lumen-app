const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('github/js/bootstrap.js','utf8');
const inserted=[];const fetched=[];const loaded=[];let completed=false;
const elements={
  'lumen-auth-root':{insertAdjacentHTML:(pos,html)=>inserted.push(html)},
  'app':{insertAdjacentHTML:(pos,html)=>inserted.push(html)},
  'lumen-modal-root':{insertAdjacentHTML:(pos,html)=>inserted.push(html)},
  'boot-status':{remove:()=>{}}
};
const eventListeners={};
const document={getElementById:id=>elements[id],documentElement:{classList:{add:()=>{}}},createElement:()=>({}),body:{appendChild:s=>{loaded.push(s.src);setTimeout(()=>s.onload(),0)}}};
const context={document,window:{dispatchEvent:event=>{if(event.type==='lumen:boot-complete') completed=true;}},Event:class{constructor(type){this.type=type}},performance:{now:()=>Date.now()},fetch:async url=>{fetched.push(url);await new Promise(r=>setTimeout(r,Math.random()*2));return {ok:true,text:async()=>url};},setTimeout,console};
vm.createContext(context);vm.runInContext(src,context);
(async()=>{
 for(let i=0;i<200&&!completed;i++)await new Promise(r=>setTimeout(r,5));
 assert(completed,'boot complete');
 assert.equal(inserted.length,27);
 assert.equal(loaded.length,30);
 assert(inserted[0].includes('auth.html'));
 assert(inserted[26].includes('json-book-defaults.html'));
 assert(context.window.__LUMEN_DIAGNOSTICS__.bootPhases.some(p=>p.phase==='descarga_html'));
 assert(context.window.__LUMEN_DIAGNOSTICS__.bootPhases.some(p=>p.phase==='modulos_js'));
 assert(fetched.every(p=>p.includes('?v=237')));
 console.log('PASS: 27 vistas en orden, 30 cargas JS, medición de fases y URLs v237');
})().catch(e=>{console.error(e);process.exit(1)});
