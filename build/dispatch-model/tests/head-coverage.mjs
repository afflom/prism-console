// Replay only the kernel closure checkpoints. No release submission or approval.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {createHash,generateKeyPairSync,sign,randomBytes} from 'node:crypto';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {partitionLengths} from '../verifier/browser-release.mjs';
import {stagedBytes} from '../verifier/uorc.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),b64=x=>Buffer.from(x).toString('base64');
const slot=resolve(process.argv[2]),storage=join(slot,'storage.mjs');
assert.equal(sha(readFileSync(storage)),'fccff5f3a8587ab1ea60345c27e106045400e365c6c9f8a41d5699df3b4675c7');
const {initialize,openStorage}=await import(pathToFileURL(storage));
const bridge=readFileSync(join(slot,'publisher-testnet.json'));
assert.equal(sha(bridge),'f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e');
const host=await loadHost(JSON.parse(bridge).assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {execEffect,createHostEnv,instantiateKernel};');
const raw=readFileSync(process.argv[3]??'build/head-coverage.json'),bundle=JSON.parse(raw);
const bytes=Buffer.from(bundle.wasmBase64,'base64');
assert.equal(sha(bytes),bundle.manifest.sha256);
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const keyid=publicKey.export({format:'jwk'}).x;
const directory=fixtureDirectory({subject:'uor://coverage',role:'maintainer',publicKey:{raw:keyid}});
const payloadType='application/vnd.in-toto+json',pem=b64(publicKey.export({type:'spki',format:'pem'}));
const dir=mkdtempSync(join(tmpdir(),'closure-')),database=join(dir,'ledger.sqlite'),ledgerId=sha(randomBytes(32));
initialize(database,ledgerId);
let db=openStorage(database,ledgerId);
async function append(payload){
 const data=Buffer.from(payload,'base64'),pae=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+data.length+' '),data]);
 const envelope={payloadType,payload:b64(payload),signatures:[{publicKey:pem,keyid,sig:b64(b64(sign(null,pae,privateKey)))}]};
 const response=await db.service.fetch(new Request('https://ledger.invalid/api/v1/log/entries',{method:'POST',
   headers:{'x-prism-ledger':ledgerId},body:JSON.stringify({spec:{content:{envelope}}})}));
 assert.equal(response.status,201);
 const uuid='3f28651b144fe93c'+sha(data);
 assert.deepEqual(Object.keys(await response.json()),[uuid]);
 return uuid;
}
try{
 const path='/kernel/uor-kernel-bundle.json',lengths=partitionLengths(path,raw),tags=[],ids=[];
 let offset=0;
 for(const [index,length] of lengths.entries()){
   const part=raw.subarray(offset,offset+length);
   offset+=length;
   const [chunk]=stagedBytes(path,'application/json',part,38000,index,lengths.length).chunks;
   tags.push(chunk.tagSha256);
   ids.push(await append(chunk.payloadBase64));
 }
 assert.equal(offset,raw.length);
 assert.equal(tags.length,220);
 const head=requiredChunkTags=>append(b64(JSON.stringify({_type:'https://in-toto.io/Statement/v1',
   predicateType:'https://uor.foundation/predicates/staged-edge-kernel-head/v1',
   subject:[{name:'kernel-head.json',digest:{sha256:sha(JSON.stringify(requiredChunkTags))}}],predicate:{requiredChunkTags}})));
 const valid=await head(tags),missing=await head([...tags.slice(0,-1),sha('absent')]);
 const swapped=await head([...tags.slice(0,-2),tags.at(-1),tags.at(-2)]);
 const repeated=await head([...tags.slice(0,-1),tags.at(-2)]);
 const malformed=await head(Array(65).fill('x'));
 const large=await head(Array(513).fill(tags[0]));
 await db.close();
 db=openStorage(database,ledgerId);
 const kernel={ledgerId,workspaceLedger:db.service};
 const results=[];
 for(const portable of [false,true]){
   const compiled=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
   for(const [name,uuid,expected] of [['covered',valid,12],['missing',missing,28],['reordered',swapped,29],['unpinned',valid,29],
     ['repeated',repeated,29],['failed signature',valid,30],['malformed',malformed,27],['oversized',large,27]]){
     const env=host.createHostEnv(),instance=await host.instantiateKernel(compiled,env.imports);
     env.attach(instance);
     const view=()=>new DataView(instance.exports.memory.buffer);
     const write=(address,value)=>view().setInt32(address,value,true);
     const pinnedMap=Object.fromEntries(ids.map(id=>[id,true]));
     if(name==='unpinned')delete pinnedMap[ids.at(-1)];
     write(1462436,10);view().setUint8(691324,27);
     write(691372,env.alloc(directory));write(691356,env.alloc({}));
     write(691376,env.alloc({env:{payloadType,publicKeyRaw:keyid,payloadBase64:b64('{}'),signatureBase64:b64('fixture')},
       khUuid:uuid,pinnedMap,isPromoClosure:false}));
     let effect={op:'fetch',method:'GET',url:'https://rekor.sigstore.dev/api/v1/log/entries/'+uuid},phase=27;
     const batches=[];
     for(let steps=0;steps<16;steps++){
       const reply=await host.execEffect(effect,null,kernel);
       if(phase===30&&name==='failed signature'&&batches.length===4){
         assert.equal(reply.results.at(-1).ok,true);
         reply.results.at(-1).ok=false;
       }
       effect=env.get(instance.exports.edge_step(env.alloc(reply)));
       phase=view().getUint8(691324);
       if(effect.op==='respond'||phase===12)break;
       assert.equal(effect.op,'batch');
       if(phase===28)batches.push(effect.ops.length);
     }
     console.log(portable?'portable':'native',name,batches,phase);
     assert.equal(phase,expected);
     assert.deepEqual(batches,expected===27?[]:[64,64,64,28]);
     if(name==='covered')assert.equal(effect.ops[0].op,'sha256');
     else{
       assert.equal(effect.status,400);
       assert.match(effect.body,/INCOMPLETE_RELEASE_ARTIFACT_CLOSURE/);
     }
     results.push({engine:portable?'portable':'native',name,batches,phase});
   }
 }
 writeFileSync('build/head-coverage-report.json',JSON.stringify({scope:'Kernel checkpoint replay with disposable signed SQLite records',
   imageSha256:sha(raw),bytes:raw.length,kernelSha256:sha(bytes),chunks:tags.length,results},null,2)+'\n');
}finally{await db.close();rmSync(dir,{recursive:true,force:true})}
