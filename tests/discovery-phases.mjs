import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadHost} from './runtime.mjs';
import {createHash} from 'node:crypto';

const keys=['authorizationServerMetadata','openidConfiguration','protectedResourceMetadata','selfClientMetadata','jwks'];
export function examples(source){
 const metadata=source.models['/artifacts/oauth-protocol-model.json'];
 const cases=[];
 for(const [n,field] of keys.entries()){
   const example={[field]:{kind:field,version:'example'}};
   for(const [ok,bodyText,value] of [[true,JSON.stringify(example),example[field]],[false,JSON.stringify(example),metadata[field]],
     [true,'{}',metadata[field]],[true,'broken',metadata[field]]]){
     cases.push({args:[27,{ok,bodyText},n+1],verify:r=>{
       assert.equal(r.status,200);
       assert.equal(r.headers['content-type'],n===4?'application/jwk-set+json':'application/json');
       assert.deepEqual(JSON.parse(r.body),value);
     }});
   }
 }
 const record={prism:'demo',uri:'uor://prism/prisms/demo',version:'1.0.0',implementationLevel:'Example',facets:['A'],referencedStandards:['spec'],ownedArtifacts:[]};
 const address='uor://uor/prisms/demo/standards',body=JSON.stringify({prisms:[{prism:'another'},{...record,privateValue:'not included'}]});
 for(const [ok,bodyText,key,found] of [[true,body,address,true],[true,body,address.replace('demo','other'),false],[true,'broken',address,false],[false,body,address,false],[true,'{}','',false]]){
   cases.push({args:[26,{ok,bodyText},key],verify:r=>{
     assert.equal(r.status,200);
     const message=JSON.parse(r.body);
     assert.equal(message.jsonrpc,'2.0');
     assert.equal(message.id,89);
     if(!found)return assert.deepEqual(message.error,{code:-32002,message:'Prism standards catalog not found'});
     const [item]=message.result.contents;
     assert.equal(item.uri,address);assert.equal(item.mimeType,'application/json');
     assert.deepEqual(JSON.parse(item.text),{type:'uor.prism-standards-profile.v1',catalogUri:'uor://uor/standards/catalog',witnessUri:'uor://uor/standards/conformance-witness',...record});
   }});
 }
 return cases;
}
export async function checkDiscoveryPhases(bundle,source){
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const bytes=Buffer.from(bundle.wasmBase64,'base64'),old=fs.readFileSync('work/merged.wasm');
 assert.equal(createHash('sha256').update(old).digest('hex'),'f196b0b56345c56fafa5a91c2ee1ac655b9e309e6469c281d224db4886a23f11');
 const engines=[await host.compileKernel(old),await host.compileKernel(bytes),{parsed:host.parseWasmPortable(bytes)}];
 const cases=examples(source);
 const runs=[];
 for(const [i,engine] of engines.entries()){
   const observations=[];
   for(const {args:[phase,input,key],verify} of cases){
     const env=host.createHostEnv(),instance=await host.instantiateKernel(engine,env.imports);
     env.attach(instance);
     const words=new DataView(instance.exports.memory.buffer);
     const write=(pointer,value)=>words.setInt32(pointer,value,true);
     write(1462436,phase);write(1462484,env.alloc(89));
     if(phase===27)write(1462424,key);else write(1462272,env.alloc(key));
     const reply=env.get(instance.exports.edge_step(env.alloc(input)));
     assert.equal(words.getInt32(1462436,true),0);
     assert.equal(words.getInt32(1462424,true),0);
     if(i>0)verify(reply);
     if(i===0&&phase===26)verify(reply);
     observations.push(reply);
   }
   runs.push(observations);
 }
 assert.deepEqual(runs[1],runs[2]);
 for(const [i,c] of cases.entries())if(c.args[0]===26||i%4===0)assert.deepEqual(runs[1][i],runs[0][i]);
 console.log('Checked',cases.length,'discovery responses on both engines, including clearing pending state and comparisons with archived profile and metadata replies.');
}
