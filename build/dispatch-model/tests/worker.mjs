import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {sections} from '../verifier/driver-ports.mjs';
import {workerParts,cacheExamples} from '../verifier/worker.mjs';
import {reviewAdapters} from '../verifier/adapters.mjs';

const b=JSON.parse(fs.readFileSync('build/bundle.json'));
const source=JSON.parse(b.assets['/artifacts/prism-workspace-source.json'].bodyText);
const ui=source.models['/artifacts/console-ui-model.json'];
const cfg=ui.serviceWorker,body=sections(source).worker;
const full=b.assets['/sw.js'].bodyText;
assert.ok(full.endsWith(workerParts(cfg,b.manifest.sourceBlake3,body).join('')));
assert.equal(cacheExamples(source).length,23);
const origin='https://prism.uor.foundation';
const cacheId=cfg.cacheName+'-'+b.manifest.sourceBlake3;
function sandbox(){
 const listeners={},log=[],hits=new Map();
 let fault=null,failWrites=false;
 const address=value=>typeof value==='string'?value:new URL(value.url).pathname;
 const cache={
   async match(req){const path=address(req);log.push(['match',path]);return hits.get(path)?.clone()},
   async put(req,res){const path=address(req);log.push(['put',path]);if(failWrites)throw Error('full');hits.set(path,res.clone())}
 };
 const caches={
   async keys(){return ['unrelated',cacheId,'prism-console-old']},
   async delete(k){log.push(['delete',k]);return true},
   async open(k){assert.equal(k,cacheId);log.push(['open',k]);return cache}
 };
 const self={location:{origin},addEventListener(k,fn){assert.ok(!listeners[k]);listeners[k]=fn;},
   clients:{async claim(){log.push(['claim'])}},async skipWaiting(){log.push(['ready'])}};
 const fetch=async(req,opts)=>{
   const path=address(req);
   log.push(['fetch',path]);
   assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
   if(typeof req==='string')assert.equal(opts.cache,'reload');
   if(fault)return fault(path);
   return new Response('network '+path);
 };
 vm.runInNewContext(full,{URL,Response,caches,self,fetch},{timeout:1000,contextCodeGeneration:{strings:false,wasm:false}});
 assert.deepEqual(Object.keys(listeners).sort(),['activate','fetch','install']);
 function issue(k,request){
   let answer;
   function accept(promise){assert.equal(answer,undefined);assert.equal(typeof promise.then,'function');answer=promise;}
   listeners[k](k==='fetch'?{request,respondWith:accept}:{waitUntil:accept});
   return answer;
 }
 return {log,hits,issue,fail(fn){fault=fn},quota(){failWrites=true}};
}
const installed=sandbox();
await installed.issue('install');
assert.deepEqual([...installed.hits.keys()].sort(),cfg.shell.toSorted());
assert.equal(installed.log.at(-1)[0],'ready');
await installed.issue('activate');
assert.deepEqual(installed.log.slice(-2),[['delete','prism-console-old'],['claim']]);
const bad=[
 ()=>new Response('private',{headers:{'cache-control':'max-age=12, PrIvAtE'}}),
 ()=>new Response('stale',{headers:{'cache-control':'no-cache'}}),
 ()=>new Response('secret',{headers:{'cache-control':'no-store'}}),
 ...['Cookie','Authorization','*'].map(vary=>()=>new Response('private',{headers:{vary}})),
 ()=>new Response('err',{status:500}),
 ()=>({status:200,redirected:true}),
 ()=>{throw Error('offline')}
];
for(const fail of bad){
 const worker=sandbox();
 worker.fail(path=>path==='/manager-app.js'?fail():new Response('public'));
 await assert.rejects(worker.issue('install'),/Shell response cannot be cached|offline/);
 assert.ok(worker.log.every(([what])=>what==='fetch'));
 assert.equal(worker.hits.size,0);
}
const ignored=[...cfg.networkOnly.map(p=>[p]),['/index.html?draft=1'],['/not-shell'],['https://other.invalid/index.html'],
 ['/index.html',{method:'POST'}],['/index.html',{cache:'no-store'}],
 ...['authorization','range','X-UOR-Draft-Key'].map(key=>['/index.html',{headers:{[key]:'fixture'}}])];
const request=(path,opts)=>new Request(new URL(path,origin),opts);
installed.log.length=0;
for(const args of ignored)assert.equal(installed.issue('fetch',request(...args)),undefined);
assert.deepEqual(installed.log,[]);
const access=path=>installed.issue('fetch',request(path));
await access('/favicon.ico');assert.deepEqual(installed.log.map(x=>x[0]),['open','match']);
installed.log.length=0;
installed.fail(()=>new Response('fresh'));
assert.equal(await (await access('/index.html')).text(),'fresh');
assert.deepEqual(installed.log.map(x=>x[0]),['open','fetch','put']);
for(const privateResponse of bad.slice(0,-1)){
 installed.fail(privateResponse);installed.log.length=0;
 await access('/index.html');assert.ok(!installed.log.some(x=>x[0]==='put'));
}
installed.fail(bad.at(-1));
assert.equal(await (await access('/index.html')).text(),'fresh');
installed.hits.delete('/index.html');
assert.equal((await access('/index.html')).type,'error');
installed.quota();
installed.fail(()=>new Response('quota'));
assert.equal(await (await access('/index.html')).text(),'quota');
const copy=structuredClone(b);
copy.assets['/sw.js'].bodyText=full.replace('"omit"','"include"');
assert.notEqual(copy.assets['/sw.js'].bodyText,full);
assert.throws(()=>reviewAdapters(copy),{code:'ERR_ASSERTION'});
console.log('Worker lifecycle passed with',cfg.shell.length,'public paths,',bad.length,'failed installs and',ignored.length,'excluded requests. Checked offline fallback, quota errors and tampering.');
