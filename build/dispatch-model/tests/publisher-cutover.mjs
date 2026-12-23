// Exercise #35's fetch entry with #38's actual disconnected signed queue.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {selectServingBytes} from '../verifier/serving-gate.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const origin='https://bridge.test';
export async function publisherCutover(root,policy,archive,candidate,queue){
 const {openCutover}=await import(pathToFileURL(root+'/publisher/cutover.mjs'));
 const archivePolicy={...policy,route:{mode:'archive',archiveSha256:sha(archive)}};
 let current=archivePolicy,proof=queue,reads=0;
 const snapshot=()=>{reads++;return {policy:current,archive,candidate,queue:proof}};
 const open=()=>openCutover({origin,snapshot,selectServingBytes});
 const warm=open(),rows=[];
 const expectedStages=['queued','beforeHead','afterHead','approved','promoted','rollback'];
 const index=()=>new Request(origin+'/');
 const ping=()=>new Request(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})});
 async function check(stage){
   assert.equal(stage,expectedStages[rows.length/2]);
   const promoted=stage==='promoted';
   current=promoted?policy:archivePolicy;
   const expected=promoted?candidate:archive,hash=sha(expected);
   const html=JSON.parse(expected).assets['/index.html'];
   const body=html.bodyText!==undefined?Buffer.from(html.bodyText):Buffer.from(html.bodyBase64,'base64');
   for(const [kind,worker] of [['warm',warm],['cold',open()]]){
     const before=reads;
     assert.equal((await worker.fetch(new Request('https://other.invalid/'))).status,403);
     assert.equal(reads,before);
     for(const request of [index(),ping()]){
       const res=await worker.fetch(request);
       assert.equal(res.status,200,stage+' '+kind+' '+request.url);
       assert.equal(res.headers.get('x-prism-installation'),hash);
       assert.equal(res.headers.get('cache-control'),'no-store');
       if(request.method==='GET')assert.ok(Buffer.from(await res.arrayBuffer()).equals(body));
       else assert.ok((await res.json()).result.tools.length);
     }
     rows.push({stage,kind,hash,indexSha256:sha(body)});
   }
   // Even a cached candidate cannot serve after revocation. Neither an invalid
   // selection nor a route change while awaiting compilation can fall through.
   current=policy;
   if(promoted||stage==='rollback')proof={...queue,promotion:undefined};
   for(const worker of [warm,open()])assert.equal((await worker.fetch(index())).status,503);
   proof=queue;
   current=archivePolicy;
   if(promoted){
     const changing=open().fetch(index());
     current=policy;
     assert.equal((await changing).status,503);
   }
 }
 return {check,rows};
}
