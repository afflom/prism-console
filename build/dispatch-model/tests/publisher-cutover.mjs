// Exercise #35's fetch entry with #38's actual disconnected signed queue.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,renameSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {selectServingBytes,requireAuthorizedCutover} from '../verifier/serving-gate.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const origin='https://bridge.test';
export async function publisherCutover(root,policy,archive,candidate,queue,maintainer){
 const {openCutover}=await import(pathToFileURL(root+'/publisher/cutover.mjs'));
 const archivePolicy={...policy,route:{mode:'archive',archiveSha256:sha(archive)}};
 let reads=0;
 const folder=mkdtempSync(join(tmpdir(),'publisher-route-'));
 const file=join(folder,'route.json');
 const cleanup=()=>rmSync(folder,{recursive:true,force:true});
 process.once('exit',cleanup);
 // The publisher owns this file. Only the fixture controller can replace it.
 function install(settings,receipts=queue){
   writeFileSync(file+'.next',JSON.stringify({route:settings.route,receipts}),{mode:0o600});
   renameSync(file+'.next',file);
 }
 const snapshot=()=>{
   reads++;
   const {route,receipts}=JSON.parse(readFileSync(file));
   return {policy:{...policy,route},archive,candidate,queue:receipts};
 };
 const served=[],observations=[];
 const open=()=>openCutover({origin,snapshot,selectServingBytes,onServed:row=>served.push(row)});
 const warm=open(),rows=[];
 const expectedStages=['queued','beforeHead','afterHead','approved','promoted','rollback'];
 const index=()=>new Request(origin+'/');
 const ping=(auth={})=>new Request(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json',...auth},
   body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})});
 async function check(stage){
   assert.equal(stage,expectedStages[rows.length/2]);
   const promoted=stage==='promoted';
   install(promoted?policy:archivePolicy);
   const expected=promoted?candidate:archive,hash=sha(expected);
   const doc=JSON.parse(expected);
   const html=doc.assets['/index.html'];
   const bodyBytes=a=>Buffer.from(a.bodyText??a.bodyBase64,a.bodyText===undefined?'base64':'utf8');
   const manifest=JSON.parse(bodyBytes(doc.assets['/mcp-manifest.json']));
   const expectedAssets=Object.fromEntries(Object.entries(doc.assets).map(([path,a])=>[path,sha(bodyBytes(a))]));
   const body=html.bodyText!==undefined?Buffer.from(html.bodyText):Buffer.from(html.bodyBase64,'base64');
   for(const [kind,worker] of [['warm',warm],['cold',open()]]){
     const before=reads;
     assert.equal((await worker.fetch(new Request('https://other.invalid/'))).status,403);
     assert.equal(reads,before);
     const requests=[index(),ping()];
     if(maintainer)requests.push(ping({authorization:maintainer()}));
     for(const request of requests){
       const res=await worker.fetch(request);
       assert.equal(res.status,200,stage+' '+kind+' '+request.url);
       assert.equal(res.headers.get('x-prism-installation'),hash);
       const shell=promoted&&request.method==='GET';
       assert.equal(res.headers.get('cache-control'),shell?'public, max-age=0':'no-store');
       if(request.method==='GET')assert.ok(Buffer.from(await res.arrayBuffer()).equals(body));
       else{
         const tools=(await res.json()).result.tools;
         const rank=request.headers.has('authorization')?4:0;
         const inventory=manifest.tools.filter(t=>t.minRoleRank<=rank);
         assert.deepEqual(tools.map(t=>t.name),inventory.map(t=>t.name));
         const actions=entries=>entries.find(t=>t.name==='prism_workspace_draft').inputSchema.properties.action.enum;
         assert.deepEqual(actions(tools),actions(inventory));
       }
     }
     assert.equal(served.length,requests.length);
     const [indexImage,...mcpImages]=served.splice(0);
     for(const mcpImage of mcpImages)assert.deepEqual(indexImage,mcpImage);
     assert.deepEqual(indexImage.assets,expectedAssets);
     assert.equal(indexImage.installation,hash);
     assert.equal(indexImage.assets['/index.html'],sha(body));
     const source=indexImage.installation===archivePolicy.route.archiveSha256?'archive':'resolved';
     observations.push({kind,stage,source,...indexImage});
     rows.push({stage,kind,hash,indexSha256:sha(body)});
   }
   if(promoted){
     // Check the gateway through the signed selection, including the
     // same seven anonymous GETs the installed worker precaches.
     const {checkShell}=await import(pathToFileURL(root+'/tests/shell-cache.mjs'));
     const cached=[];
     await checkShell(async req=>{
       const res=await warm.fetch(req);
       assert.equal(res.headers.get('x-prism-installation'),hash);
       if(res.headers.get('cache-control')==='public, max-age=0'){
         assert.equal(req.method,'GET');
         assert.equal([...req.headers].length,0);
         cached.push(req.url.slice(origin.length));
       }else assert.equal(res.headers.get('cache-control'),'no-store');
       return res;
     },origin,expected,hash);
     const sw=bodyBytes(doc.assets['/sw.js']).toString();
     const paths=JSON.parse(sw.match(/const SHELL_URLS = (\[[^;]+\]);/)[1]);
     assert.equal(paths.length,7);
     assert.deepEqual(cached.sort(),paths.sort());
     for(const row of served.splice(0))assert.deepEqual(row,{installation:hash,kernelSha256:doc.manifest.sha256,assets:expectedAssets});
     console.log('Signed shell responses matched the seven service worker URLs');
   }
   if(stage==='rollback'){
     for(const row of observations.slice(-2)){
       const first=observations.find(r=>r.kind===row.kind);
       assert.equal(row.kernelSha256,first.kernelSha256);
       assert.deepEqual(row.assets,first.assets);
     }
   }
   if((promoted||stage==='rollback')&&process.argv.includes('--publisher-browser')){
     const {browserReadback}=await import('./publisher-cutover-browser.mjs');
     await browserReadback(origin,openCutover({origin,snapshot,selectServingBytes}),expected,stage);
   }
   // Even a cached candidate cannot serve after revocation. Neither an invalid
   // selection nor a route change while awaiting compilation can fall through.
   install(policy,promoted||stage==='rollback'?{...queue,promotion:undefined}:queue);
   for(const worker of [warm,open()])assert.equal((await worker.fetch(index())).status,503);
   install(archivePolicy);
   if(promoted){
     const changing=open().fetch(index());
     install(policy);
     assert.equal((await changing).status,503);
   }
 }
 function verify(statuses,prior,next,image){
   // The historical resolver fixture finds only 40 entries by live_* names.
   // The pinned materialization also includes uor_admission_v2.v1510.rs.
   const recovery=JSON.parse(archive);
   const assets=Object.fromEntries(Object.entries(recovery.assets).map(([path,a])=>[path,
     sha(Buffer.from(a.bodyText??a.bodyBase64,a.bodyText===undefined?'base64':'utf8'))]));
   const baseline={source:'archive',assets,kernelSha256:sha(Buffer.from(recovery.wasmBase64,'base64'))};
   const historical={...assets};
   assert.ok(historical['/artifacts/uor_admission_v2.rs']);
   delete historical['/artifacts/uor_admission_v2.rs'];
   assert.deepEqual({...prior,...image({...baseline,assets:historical})},prior);
   const expected={...prior,...image(baseline)};
   assert.equal(expected.assets,41);
   for(const kind of ['warm','cold']){
     const seen=observations.filter(r=>r.kind===kind);
     assert.equal(seen.length,5);
     const phases=seen.map((r,i)=>{
       const {version,revision,status}=statuses[i];
       return {stage:r.stage,version,revision,status,source:r.source,...image(r)};
     });
     requireAuthorizedCutover(phases,expected,next);
   }
 }
 return {check,rows,verify};
}
