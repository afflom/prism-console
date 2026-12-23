// Keep at most 64 tag lookups per batch. Only a fully verified batch can
// advance to the next one. All reads stay inside the existing ledger ports.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';

export function installHeadCoverage(source,lib,host){
 const rules=source.runtime.services;
 const port=name=>lib.kernel.functions.find(row=>row.service===name);
 const digest=rule=>host.blake3Hex(Buffer.from(canonical(rule)));
 const head=rules['ledger.head'],coverage=rules['ledger.coverage'];
 const hp=port('ledger.head'),cp=port('ledger.coverage');
 for(const [p,r] of [[hp,head],[cp,coverage]])assert.deepEqual(p.layouts,[digest(r)]);
 const branch=head.output.$branch[1].$let[2].$branch;
 const requested={$input:head.output.$branch[1].$let[1][0]},state={$context:'releaseState'};
 const rest={$get:[state,'remainingTags']};
 const count={$length:requested};
 assert.ok([64,512].includes(branch[0].$all[3].$atLeast[0]));
 branch[0].$all[3]={$atLeast:[512,count]};
 // Retain the small historical control, while requiring full digests on
 // multi-batch inventories. The signature and tag checks still run per part.
 branch[0].$all.push({$any:[{$atLeast:[64,count]},{$every:{from:requested,as:'t',where:{$all:[
   {$equal:[{$type:{$input:'t'}},'text']},{$equal:[{$length:{$input:'t'}},64]}
 ]}}}]});
 const closure=rules['ledger.closure'],lp=port('ledger.closure');
 assert.deepEqual(lp.layouts,[digest(closure)]);
 // #45 binds chunk ordinals to the whole signed head. Only the coverage
 // bitmap is local to a batch. Keep global ordinals across continuations.
 const offset={$get:[state,'tagOffset']},total={$get:[state,'tagTotal']};
 let indices=0,counts=0;
 function bind(node){
   if(!node||typeof node!=='object')return;
   const eq=node.$equal,field=eq?.[0]?.$get?.[1];
   if(field==='chunkIndex'){
     eq[1]={$sum:[eq[1],{$first:[offset,0]}]};
     indices++;
   }else if(field==='chunkCount'){
     eq[1]={$first:[total,eq[1]]};
     counts++;
   }else Object.values(node).forEach(bind);
 }
 bind(closure.output);
 assert.deepEqual([indices,counts],[1,1],'Install staging inventory before head coverage');
 lp.layouts=[digest(closure)];
 const next=tags=>({$let:[
   ['b',{$item:[{$groups:[tags,64]},0]}],
   {$transition:[
     {pending:{$with:[state,{tagOffset:tags===rest?{$sum:[offset,64]}:0,tagTotal:tags===rest?total:count,reqTags:{$input:'b'},remainingTags:{$filter:{from:tags,as:'t',where:{$atLeast:[{$input:'t.index'},64]}}}}]}},
     {$transition:[{continueAt:28},{$project:['transport.batch',{$map:{from:{$input:'b'},as:'t',where:true,select:{$project:['ledger.find',{$input:'t'}]}}}]}]}
   ]}
 ]});
 branch[1]=next(requested);
 const covered=coverage.output.$branch;
 assert.equal(covered[1].$observe[0],'hashes');
 covered[1]={$branch:[{$atLeast:[{$length:rest},1]},next(rest),covered[1]]};
 cp.changes=structuredClone(hp.changes);
 cp.dependencies=[...new Set([...cp.dependencies,'transport.batch','ledger.find'])];
 hp.layouts=[digest(head)];
 cp.layouts=[digest(coverage)];
}
if(import.meta.main){
  const opt=name=>{const i=process.argv.indexOf(name);return i<0?null:process.argv[i+1];};
  const inPath=opt('--bundle')??'build/head-parent.json';
  const outPath=opt('--out')??'build/head-coverage.json';
  const raw=readFileSync(inPath);
  const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
  const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
  const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
  const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
  const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
  const pack=value=>Buffer.from(JSON.stringify(value));
  installHeadCoverage(source,lib,host);
  source.library='blake3:'+host.blake3Hex(pack(lib));
  assets.set(sourcePath,{body:pack(source)});
  assets.set(library,{body:pack(lib)});
  const run=await boot(host,wasmBytes,assets);
  const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
  assert.ok(!result.isError,JSON.stringify(result.structuredContent).slice(0,800));
  const bundle=pack(result.structuredContent.bundle);
  console.log(outPath,bundle.length,sha(bundle),'headroom='+(8388608-bundle.length));
  assert.ok(bundle.length<8388608,`bundle exceeds 8MiB limit: ${bundle.length}`);
  writeFileSync(outPath,bundle);
}
