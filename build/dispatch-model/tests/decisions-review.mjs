import {deriveDecisions,checkDecisions} from '../verifier/check.mjs';
import {driverRegister} from '../verifier/driver-register.mjs';
import {bootstrap,edits} from './decisions-inputs.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
const read=k=>readFileSync('build/'+k+'.json','utf8');
const seed=read('decisions-seed'),previous=read('factor-seed'),base=JSON.parse(seed);
assert.equal(hash(seed),bootstrap);
console.log(driverRegister(base).unresolved);
const saved=deriveDecisions(seed,[]);
assert.ok(JSON.stringify(saved)===seed,Object.keys(base.assets).filter(k=>saved.assets[k].bodyText!==base.assets[k].bodyText).join(','));
if(process.argv.includes('--seed')){
 const review=checkDecisions(previous,seed,seed,[]);
 console.log(review.built.functions,review.releaseReady);
 process.exit(0);
}
const lines=readFileSync('build/decisions-loop.log','utf8').trim().split('\n');
const results=[];
let child,report;
for(let n=0;n<=edits.length;n++){
 globalThis.gc?.();
 const requests=edits.slice(0,n);
 const bundle=deriveDecisions(seed,requests);
 child=JSON.stringify(bundle);
 const id=hash(child),kernel=bundle.manifest.sha256;
 assert.equal(kernel,base.manifest.sha256);
 if(n)assert.equal(lines[n-1],'Child '+id+' '+kernel);
 report=checkDecisions(previous,seed,child,requests);
 assert.equal(report.bundleSha256,id);
 assert.deepEqual([report.assets,report.built.byteIdentical,report.built.functions,report.releaseReady],[42,true,816,false]);
 results.push({bundle:id,kernel,requests});
 console.log('Independently reproduced',id);
}
assert.equal(lines[2],'Restored '+hash(child)+' '+base.manifest.sha256);
const doc=JSON.parse(child),register=driverRegister(doc);
const changed=Object.keys(base.assets).filter(k=>doc.assets[k].bodyText!==base.assets[k].bodyText);
assert.ok(changed.includes('/manager-app.js'));
assert.ok(!changed.includes('/artifacts/edge-translator-shim.js'));
assert.ok(!changed.includes('/artifacts/runtime-capabilities.json'));
for(const path of ['/manager-app.js','/artifacts/edge-translator-shim.js','/artifacts/prism-runtime-library.json']){
 const bad=JSON.parse(child);
 bad.assets[path].bodyText+=' ';
 assert.throws(()=>checkDecisions(previous,seed,JSON.stringify(bad),edits),/Projection bundle drift/);
}
assert.throws(()=>checkDecisions(previous,seed,child,edits.slice(0,1)),/Projection bundle drift/);
const write=(name,value)=>writeFileSync('build/decisions-'+name+'.json',JSON.stringify(value,null,2)+'\n');
writeFileSync('build/decisions-child.json',child);
write('inspection',report);
write('review',{scope:'Offline seed, edits and exact independent reconstruction',results,changed,refusals:4,
 unresolved:register.unresolved,releaseReady:report.releaseReady});
