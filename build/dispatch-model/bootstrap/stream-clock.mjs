import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {addLimit,changer} from './handoff-review.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const edge='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json';
const input=$input=>({$input}),get=(...keys)=>({$get:keys});
const op='setStreamKeepalive',key='streamKeepaliveMs',min=15000,max=30000;
export function installStreamClock(source,lib,host){
 const change=changer(source,lib,host);
 assert.equal(source.runtime.edgeCalls[key],min);
 const next={op,key,min,max,model:'edgeCalls',after:'setReleaseRefresh',
   label:'Event stream keepalive (15000–30000 milliseconds)'};
 // Reuse the editor schema and its limit tables. Selecting a limit must
 // not consume another binding or another nested branch per operation.
 addLimit(source,(service,apply)=>change(service,plan=>{
   const opName=input('input.op'),value=input('input.value');
   const decision=plan.value.$branch;
   const members=decision[0].$present.$get[0].$data;
   const other=plan.bindings.find(b=>b[0]==='nonTextEdit')[1].$any;
   const rows=plan.checks.find(c=>c.error==='UNSUPPORTED_EDIT').unless.$all;
   const ranges=rows.find(c=>c.$let?.[0]?.[0]==='limitRange').$let[0][1].$get[0].$data;
   assert.deepEqual(ranges.setReleaseRefresh,[60,300]);
   // Let the existing transform populate the graph and operation allow-list.
   const original=decision[1];
   decision[0]={$any:[]};
   apply(plan);
   const match={$equal:[opName,op]};
   assert.deepEqual(decision[0].$any,[match]);
   assert.deepEqual(other.pop(),match);
   assert.deepEqual(rows.pop(),{$any:[{$not:match},{$all:[input('isUnsigned'),{$atLeast:[value,min]},{$atLeast:[max,value]}]}]});
   ranges[op]=[min,max];
   members[op]=true;
   other.find(t=>t.$present).$present.$get[0].$data[op]=true;
   decision[0]={$present:get({$data:members},opName)};
   decision[1]=original;
   const studio=original.$branch;
   const [limits,split,rest]=studio[2].$branch;
   const [refresh,release,review]=split.$branch;
   assert.deepEqual(limits.$any,[refresh,{$equal:[opName,'setReviewPartLimit']}]);
   const account=rest.$branch,[draft,frame,fallback]=account[2].$branch;
   const models={},fields={};
   for(const [test,action] of [[refresh,release],[draft,frame],[match,{target:get(input('root'),'runtime','edgeCalls'),key,value}]]){
     const name=test.$equal[1],model=action.target.$get[2];
     assert.deepEqual(action,{target:get(input('root'),'runtime',model),key:action.key,value});
     models[name]=model;fields[name]=action.key;
   }
   assert.deepEqual(Object.keys(models),['setReleaseRefresh','setDraftFrameLimit',op]);
   account[2]=fallback;
   const model=get({$data:models},opName);
   studio[2]={$branch:[{$present:model},{target:get(input('root'),'runtime',model),key:get({$data:fields},opName),value},
     {$branch:[limits.$any[1],review,rest]}]};
 }),next);
 change('compiler.edgeHost',output=>{
   const check=output.checks.find(c=>c.error==='INVALID_RELEASE_SELECTION');
   const [release,rule]=check.unless.$all;
   const [hash,digest]=rule.$equal,field=get(input('runtime'),'edgeCalls');
   assert.deepEqual(hash,{$blake3:{$canonical:field}});
   const ms=get(field,key);
   check.unless={$all:[release,{$equal:[{$type:ms},'integer']},{$equal:[ms,{$integer:ms}]},
     {$atLeast:[ms,min]},{$atLeast:[max,ms]},{$equal:[{$blake3:{$canonical:{$with:[field,{[key]:min}]}}},digest]}]};
 });
}
if(import.meta.main){
 const raw=readFileSync('build/edge-calls.json');
 assert.equal(sha(raw),'378ec355e89e3c733bc616e11cfff44bc0ecbb9e707fb81eee28e28298673408');
 const base=JSON.parse(raw),host=await loadHost(base.assets[edge].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
 installStreamClock(source,lib,host);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const run=await boot(host,wasmBytes,assets);
 const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!result.isError,result.structuredContent.code);
 assert.equal(result.structuredContent.releaseReady,false);
 const first=result.structuredContent.bundle;
 const rebuild=await boot(host,Buffer.from(first.wasmBase64,"base64"),assets);
 const second=await rebuild({action:"rebuild_workspace",context:{view:"bundle"}});
 assert.ok(!second.isError,second.structuredContent.code);
 const final=second.structuredContent.bundle;
 assert.ok(first.wasmBase64===final.wasmBase64);
 assert.ok(final.assets[edge].bodyText.includes("const edgeCalls="+JSON.stringify(source.runtime.edgeCalls)));
 const child=pack(final);
 assert.ok(child.length<8388608);
 console.log(sha(child),child.length);
 writeFileSync('build/stream-clock.json',child);
}
