import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {loadHost} from './runtime.mjs';

const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const uri='uor://uor/standards/catalog';
const text='{"example":"é🪐"}';
export function resumeCases(){
 const rows=[];
 const add=(phase,reply,state,verify)=>rows.push({phase,reply,state,verify});
 for(const phase of [11,12])for(const ok of [false,true]){
   add(phase,{ok,bodyText:text},{pendingUri:uri,requestId:88},r=>{
     assert.deepEqual(JSON.parse(r.body),{jsonrpc:'2.0',id:88,result:{contents:[{uri,mimeType:'application/json',text:ok?text:'{}'}]}});
   });
 }
 const artifact={path:'/artifacts/standards-catalog.json',content:'old',blake3:'old'};
 for(const ok of [false,true])for(const content of [undefined,[],[{type:'text',text:'old'},{type:'text',text:'leave'}]])for(const present of [true,false]){
   const data={other:'retain',...present&&{compiledArtifact:artifact}};
   const result={structuredContent:{data,retain:true},...content&&{content}};
   const pendingRpc={jsonrpc:'2.0',id:71,result};
   add(15,{ok,bodyText:text},{pendingRpc},r=>{
     const expected=structuredClone(pendingRpc);
     if(ok&&present){
       const {structuredContent,content}=expected.result;
       Object.assign(structuredContent.data.compiledArtifact,{content:text,blake3:digest(text)});
       if(content?.length)content[0].text=JSON.stringify(structuredContent);
     }
     assert.equal(r.status,200);
     assert.deepEqual(JSON.parse(r.body),expected);
   });
 }
 for(const phase of [6,7])for(const [ok,status,bodyText,code]of [[false,200,'{}','invalid_client'],[true,502,'{}','invalid_client'],[true,200,'x'.repeat(65537),'invalid_client_metadata']]){
   add(phase,{ok,status,bodyText},{clientRequest:{}},r=>{
     assert.equal(r.status,400);
     assert.equal(JSON.parse(r.body).error,code);
   });
 }
 return rows;
}
export async function checkResumes(bundle){
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const old=fs.readFileSync('work/merged.wasm'),bytes=Buffer.from(bundle.wasmBase64,'base64');
 assert.equal(createHash('sha256').update(old).digest('hex'),'f196b0b56345c56fafa5a91c2ee1ac655b9e309e6469c281d224db4886a23f11');
 const engines=[await host.compileKernel(old),await host.compileKernel(bytes),{parsed:host.parseWasmPortable(bytes)}];
 const rows=resumeCases(),runs=[];
 const fields={requestId:1462484,pendingUri:1462272,pendingRpc:1462268,clientRequest:1462508,pendingProof:1462500,pendingRelease:1462184};
 for(const [i,engine] of engines.entries()){
   const run=[];
   const proof={pendingProof:{ledger:[]},pendingRelease:{candidateUuid:'unknown',stagedArtifacts:[]}};
   for(const {phase,reply,state,verify} of [...rows,...i?[{phase:67,reply:{ok:false},state:proof}]:[]]){
     const env=host.createHostEnv(),instance=await host.instantiateKernel(engine,env.imports);
     env.attach(instance);
     const words=new DataView(instance.exports.memory.buffer);
     const write=(p,n)=>words.setInt32(p,n,true);
     write(1462436,phase);
     for(const [name,item] of Object.entries(state))write(fields[name],env.alloc(structuredClone(item)));
     const response=env.get(instance.exports.edge_step(env.alloc(reply)));
     assert.equal(words.getInt32(1462436,true),0);
     if(phase===67){
       assert.equal(words.getInt32(fields.pendingProof,true),0);assert.equal(words.getInt32(fields.pendingRelease,true),0);
       assert.equal(response.status,200);
     }else verify(response);
     run.push(response);
   }
   runs.push(run);
 }
 assert.deepEqual(runs[1],runs[2]);
 assert.deepEqual(runs[1].slice(0,16),runs[0].slice(0,16));
 console.log('Checked',rows.length,'resource, artifact and client continuations against archived results and error codes. Proof state consumed on both engines.');
}
