// Disposable deployment slot. Cold readback is a new process with network disabled.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {loadHost,boot} from './runtime.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
if(process.argv[2]==='read'){
 const bytes=fs.readFileSync(process.argv[3]);
 const doc=JSON.parse(bytes);
 const script=doc.assets['/artifacts/edge-translator-shim.js']; const host=await loadHost(script.bodyText??Buffer.from(script.bodyBase64,'base64').toString());
 const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const portable=process.argv[4]==='portable';
 const run=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 const inspect=(await run({action:'inspect'})).structuredContent;
 const files=Array.from(decoded.assets,([path,asset])=>[path,sha(asset.body)]).sort();
 const output={version:inspect.specVersion,kernel:sha(decoded.wasmBytes),bundle:sha(bytes),assets:files.length,inventory:sha(JSON.stringify(files))};
 if(output.version==='1.52.0'){
   if(!portable){
   const result=(await run({action:'rebuild_workspace',context:{view:'bundle'}})).structuredContent;
   assert.ok(bytes.equals(Buffer.from(JSON.stringify(result.bundle))));
   }
   const observations=(await run({action:'rebuild_workspace',context:{view:'testnet'}})).structuredContent;
   assert.equal(observations.transitionsPassed,true);
   output.executed=observations.total;
 }
 console.log(JSON.stringify(output));process.exit(0);
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'prism-testnet-'));
const active=path.join(dir,'active.json'),temp=path.join(dir,'next.json');
const read=(engine='native')=>JSON.parse(execFileSync(process.execPath,['--permission','--allow-fs-read=tests',
 '--allow-fs-read=package.json','--allow-fs-read='+active,process.argv[1],'read',active,engine],
 {env:{},stdio:['ignore','pipe','pipe'],maxBuffer:1<<20}));
const write=(data,expected,hash)=>{
 assert.equal(sha(fs.readFileSync(active)),expected,'Stale activation');
 assert.equal(sha(data),hash,'Modified activation');
 fs.writeFileSync(temp,data,{flag:'wx'});fs.renameSync(temp,active);
};
try {
 const original=fs.readFileSync('work/bundle_v151.json');
 assert.equal(sha(original),'bac2b436fd54326036699b7882cf05045974307da0404356670b6fb0ad5b549e');
 const stable=JSON.parse(original);
 const pins=new Map(fs.readFileSync('SHA256SUMS','utf8').trim().split('\n').map(row=>row.split(/\s+/).reverse()));
 for(const [key,meta] of Object.entries(stable.chunkManifest)){
   const file=key==='/artifacts/uor_admission_v2.rs'?'./work/uor_admission_v2.v1510.rs':'./work/live_'+key.slice(1).replaceAll('/','__');
   const data=fs.readFileSync(file);
   assert.equal(sha(data),pins.get(file),file);
   stable.assets[key]={contentType:meta.contentType,bodyBase64:data.toString('base64')};
 }
 stable.chunkManifest={};
 const old=Buffer.from(JSON.stringify(stable));
 fs.writeFileSync(active,old);
 const before=read(),portable={before:read('portable')};
 assert.deepEqual(before,portable.before);
 assert.equal(before.version,'1.51.0');
 const next=fs.readFileSync('build/bundle.json');
 const pin=JSON.parse(fs.readFileSync('verifier/policy.json')).seedSha256;
 assert.throws(()=>write(next,'stale',pin),/Stale activation/);
 assert.throws(()=>write(next.subarray(1),before.bundle,pin),/Modified activation/);
 assert.equal(sha(fs.readFileSync(active)),before.bundle);
 write(next,before.bundle,pin);
 const during=read();assert.equal(during.version,'1.52.0');assert.equal(during.bundle,pin);
 assert.equal(during.executed,81);
 portable.during=read('portable');
 assert.deepEqual(portable.during,during);
 assert.throws(()=>write(old,before.bundle,before.bundle),/Stale activation/);
 assert.throws(()=>write(old.subarray(1),during.bundle,before.bundle),/Modified activation/);
 assert.equal(sha(fs.readFileSync(active)),during.bundle);
 write(old,during.bundle,before.bundle);
 const after=read();assert.deepEqual(after,before);
 portable.after=read('portable');assert.deepEqual(portable.after,before);
 fs.writeFileSync('build/rollout-report.json',JSON.stringify({scope:'temporary offline slot, materialized v1.51 assets, no publisher writes',before,during,after,portable},null,2));
 console.log('Both cold engines verified activation and rollback. Stale and corrupt writes rejected in both directions.');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
