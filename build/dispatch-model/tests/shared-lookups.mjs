// The size pass in bootstrap/shared-lookups.mjs reads a repeated lookup once.
// Undo it, and give the compiler before and after the same workspaces, valid
// and damaged. Every reply must be the same.
//   --bundle build/x.json --child build/y.json   the images to compare
//   --cases 60                                   how many damaged workspaces
//   --portable                                   rebuild with the portable engine
//   --coverage                                   break each shared lookup in turn
//   --only compiler.x:a,compiler.y:b             in coverage, only these
//   --update                                     write the report under docs/evidence
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {shareLookups,restoreLookups,narrow,wide} from '../bootstrap/shared-lookups.mjs';
const option=(name,other)=>{const at=process.argv.indexOf(name);return at<0?other:process.argv[at+1]};
const hash=x=>createHash('sha256').update(x).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x)),clone=structuredClone;
const libraryPath='/artifacts/prism-runtime-library.json',[part,parts]=option('--part','0/4').split('/').map(Number);
const files=[option('--bundle','build/signing-journey-combined.json'),option('--child','build/shared-lookups.json')];
const raws=files.map(f=>fs.readFileSync(f)),[before,after]=raws.map(x=>JSON.parse(x));
const read=(bundle,path)=>JSON.parse(bundle.assets[path].bodyText);
const report={type:'prism.shared-lookups.v1',before:hash(raws[0]),after:hash(raws[1]),bytes:raws[1].length,change:raws[1].length-raws[0].length};

if(part===0){
 // 1. What the pass may and may not move.
 const at=(...keys)=>({$get:[{$data:{one:1,two:2,three:'a long value that is worth reading only once'}},...keys]}),x={$input:'x'},eq=(a,b)=>({$equal:[a,b]});
 const chain=(...rows)=>rows.reduceRight((rest,row)=>({$branch:[row,'yes',rest]}),'no');
 const small=(output,count,chains=narrow)=>{const service={inputs:['x','y'],output},copy=clone(service),shared=shareLookups(service,chains);assert.equal(shared.length,count,JSON.stringify(output).slice(0,200));assert.deepEqual(restoreLookups(service,shared),copy);return service};
 small(chain(eq(at(x),1),eq(at(x),2),eq(at(x),3)),1);
 // The first read may depend on another answer, so moving it could read more.
 small(chain({$all:[eq(x,1),eq(at(x),1)]},{$all:[eq(x,2),eq(at(x),2)]}),0);
 small({$branch:[eq(x,1),at(x),at(x)]},0);
 // Only the wide pass takes a list of tests, by the same two rules.
 const list=[eq(at(x),1),eq(at(x),2),eq(at(x),3)];small({$all:list},0);small({$all:list},1,wide);small({$any:[eq(x,1),...list]},0,wide);
 // The same words under a new local mean another value.
 const inner=small({$branch:[eq(at(x),1),{$let:[['x','other'],[at(x),at(x)]]},[at(x),at(x)]]},1);
 assert.deepEqual(inner.output.$let[1].$branch[1],{$let:[['x','other'],[at(x),at(x)]]});
 const loop=small({$branch:[eq(at(x),1),{$map:{from:at(x),as:'x',where:true,select:at(x)}},at(x)]},1);
 assert.deepEqual(loop.output.$let[1].$branch[1].$map.select,at(x));
 // A call may do something, so it is never moved.
 const call={$send:['variable',x,'a long name that is worth reading only once, or so it seems to the pass']};
 small(chain(eq(call,1),eq(call,2),eq(call,3)),0);

 // 2. Undoing the pass gives back every service, and nothing else changed.
 const [a,b]=[before,after].map(x=>read(x,sourcePath)),map=JSON.parse(fs.readFileSync(files[1].replace(/\.json$/,'-map.json')));
 assert.notDeepEqual(a.runtime.services,b.runtime.services);
 for(const [name,shared] of Object.entries(map)){
  assert.ok(name.startsWith('compiler.'));
  b.runtime.services[name]=restoreLookups(b.runtime.services[name],shared);
 }
 assert.notEqual(a.library,b.library);b.library=a.library;assert.deepEqual(b,a);
 const [p,q]=[before,after].map(x=>read(x,libraryPath));let layouts=0;
 p.kernel.functions.forEach((f,i)=>{const g=q.kernel.functions[i];if(JSON.stringify(f)!==JSON.stringify(g)){assert.ok(Object.hasOwn(map,f.service));g.layouts=f.layouts;layouts++}});
 assert.deepEqual(q,p);assert.equal(layouts,Object.keys(map).length);
 report.services=layouts;report.lookups=Object.values(map).flat().length;
 report.assetsChanged=Object.keys(before.assets).filter(k=>JSON.stringify(before.assets[k])!==JSON.stringify(after.assets[k]));
 for(const path of ['/manager-app.js','/artifacts/edge-translator-shim.js','/mcp-manifest.json'])assert.ok(!report.assetsChanged.includes(path),path);
}

// 3. The same compiler input, for the compiler before and after.
const host=await loadHost(before.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decode=b=>host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
const [old,fresh]=[await decode(before),await decode(after)];
const rebuild={action:'rebuild_workspace',context:{view:'bundle'}};
if(process.argv.includes('--portable')){
 const r=await (await boot(host,fresh.wasmBytes,fresh.assets,true))(rebuild);
 assert.ok(pack(r.structuredContent.bundle).equals(raws[1]));
 console.log('portable reproduces',report.after);process.exit();
}
const ask=async(kernel,assets,args)=>{try{return (await (await boot(host,kernel,assets))(args)).structuredContent}catch(e){return {thrown:String(e.message)}}};
const same=async(assets,args)=>{const [x,y]=[await ask(old.wasmBytes,assets,args),await ask(fresh.wasmBytes,assets,args)];assert.ok(JSON.stringify(x)===JSON.stringify(y),JSON.stringify([x,y].map(z=>JSON.stringify(z).slice(0,300))));return x};
// Rules that a valid workspace never breaks: each identity rule and equal domains.
const identities=Object.keys(read(before,sourcePath).graph.identityKeys),rules=change=>source=>change(source.graph.identityKeys);
const named=[...identities.flatMap(key=>[g=>{delete g[key]},g=>{g[key].domain=''},g=>{g[key].input='other'},g=>{g[key].digest='md5'},g=>{g[key].extra=1}].map(rules)),
 ...identities.flatMap((a,i)=>identities.slice(i+1).map(b=>rules(g=>{g[b].domain=g[a].domain})))];
const damaged=change=>{const source=JSON.parse(Buffer.from(old.assets.get(sourcePath).body));change(source);return new Map(old.assets).set(sourcePath,{...old.assets.get(sourcePath),body:pack(source)})};
if(process.argv.includes('--coverage')){
 // Break one shared lookup at a time. The comparison has to notice.
 const wanted=JSON.stringify(await ask(old.wasmBytes,old.assets,rebuild)),models=read(before,'/artifacts/console-ui-model.json').builtInPrisms;
 const guests=[];for(const prismModel of models)guests.push(JSON.stringify(await ask(old.wasmBytes,old.assets,{action:'compile_wasm',prismModel})));
 const rows=Object.entries(JSON.parse(fs.readFileSync(files[1].replace(/\.json$/,'-map.json')))).flatMap(([service,shared])=>shared.map(([name])=>[service,name])).filter(([service,name])=>!option('--only')||option('--only').split(',').includes(service+':'+name));
 const seen=[];
 for(const [i,[service,name]] of rows.entries())if(i%parts===part){
  const [source,lib]=[sourcePath,libraryPath].map(p=>JSON.parse(Buffer.from(fresh.assets.get(p).body))),target=source.runtime.services[service];
  let hits=0;(function visit(x){if(!x||typeof x!=='object')return;if(Array.isArray(x.$let)&&x.$let.length===2&&x.$let[0][0]===name){x.$let[0][1]={$absent:true};hits++}Object.values(x).forEach(visit)})(target.output);assert.equal(hits,1);
  const {canonical}=await import('../verifier/canonical.mjs');
  lib.kernel.functions.find(f=>f.service===service).layouts=[host.blake3Hex(Buffer.from(canonical(target)))];source.library='blake3:'+host.blake3Hex(pack(lib));
  const assets=new Map(fresh.assets);assets.set(sourcePath,{...assets.get(sourcePath),body:pack(source)});assets.set(libraryPath,{...assets.get(libraryPath),body:pack(lib)});
  const made=await ask(old.wasmBytes,assets,rebuild);let how='not noticed';
  if(!made.bundle)how='no kernel: '+(made.code??made.thrown);
  else{
   const bad=Buffer.from(made.bundle.wasmBase64,'base64');
   if(JSON.stringify(await ask(bad,old.assets,rebuild))!==wanted)how='rebuild';
   else for(const [j,prismModel] of models.entries())if(JSON.stringify(await ask(bad,old.assets,{action:'compile_wasm',prismModel}))!==guests[j]){how='guest';break}
   // A check that is never broken by a valid workspace shows up in a broken one.
   if(how==='not noticed')for(const change of named.toReversed()){const assets=damaged(change);if(JSON.stringify(await ask(bad,assets,rebuild))!==JSON.stringify(await ask(old.wasmBytes,assets,rebuild))){how='broken rule';break}}
  }
  seen.push([service,name,how]);
 }
 console.log(JSON.stringify(seen));process.exit();
}
if(part===0){
 const own=await ask(fresh.wasmBytes,fresh.assets,rebuild);assert.ok(pack(own.bundle).equals(raws[1]));
 report.targets=0;
 for(const prismModel of read(before,'/artifacts/console-ui-model.json').builtInPrisms){const r=await same(old.assets,{action:'compile_wasm',prismModel});assert.ok(WebAssembly.validate(Buffer.from(r.wasmBase64,'base64')));report.targets++}
}
// Damage one value at a time in what the compiler reads, not its services.
let seed=20261223;const random=n=>{seed=Math.imul(seed^seed>>>15,seed|1);seed^=seed+Math.imul(seed^seed>>>7,seed|61);return ((seed^seed>>>14)>>>0)%n};
const roots=[s=>s.runtime.projectionContracts,s=>s.runtime.lexicon,s=>s.runtime.spans,s=>s.runtime.diagnostics,s=>s.graph,s=>s.projections,(s,l)=>l.kernel.functions.filter(f=>f.derive&&f.derive!=='projection'),(s,l)=>l.kernel.functions.filter(f=>!f.derive),(s,l)=>l.kernel.exports,(s,l)=>l.kernel.contextCells,s=>s.models['/artifacts/catalog.json'],s=>s.models['/artifacts/console-ui-model.json']];
const outcomes={},rulesSeen={};let agreed=0;
const others=part||option('--part')?[]:Promise.all(Array.from({length:parts-1},(_,i)=>promisify(execFile)(process.execPath,[...process.execArgv,process.argv[1],...process.argv.slice(2).filter(a=>a!=='--update'),'--part',(i+1)+'/'+parts],{maxBuffer:1e8})));
// First every identity rule that the workspace check reads, then random places.
for(const [i,damage] of named.entries())if(i%parts===part){
 const r=await same(damaged(damage),rebuild),name=r.code??'built';
 rulesSeen[name]=(rulesSeen[name]??0)+1;agreed++;console.error('rule',i,name);
}
const cases=Number(option('--cases','60'));
for(let i=0;i<cases;i++){
 const picks=Array.from({length:16},()=>random(1e6));if(i%parts!==part)continue;
 const [source,lib]=[sourcePath,libraryPath].map(p=>JSON.parse(Buffer.from(old.assets.get(p).body)));
 let node=roots[i%roots.length](source,lib),k=0,holder=null,key=null;
 while(node&&typeof node==='object'&&Object.keys(node).length&&k<14){const keys=Object.keys(node);holder=node;key=keys[picks[k++]%keys.length];node=node[key];if(k>3&&picks[k]%5===0)break}
 if(!holder)continue;
 const value=holder[key],how=picks[15]%3;
 if(how===0||value===null)Array.isArray(holder)?holder.splice(Number(key),1):delete holder[key];
 else if(typeof value==='number')holder[key]=value+1;else if(typeof value==='string')holder[key]=how===1?value+'x':'';else if(typeof value==='boolean')holder[key]=!value;
 else holder[key]=Array.isArray(value)?value.slice(0,-1):'text';
 source.library='blake3:'+host.blake3Hex(pack(lib));
 const assets=new Map(old.assets);assets.set(sourcePath,{...assets.get(sourcePath),body:pack(source)});assets.set(libraryPath,{...assets.get(libraryPath),body:pack(lib)});
 const r=await same(assets,rebuild),name=r.bundle?'built':r.thrown?'thrown: '+r.thrown.slice(0,60):r.code??'no code';
 outcomes[name]=(outcomes[name]??0)+1;agreed++;console.error(part,i,name);
}
if(part)console.log(JSON.stringify([outcomes,rulesSeen]));
else{
 for(const {stdout} of await others)JSON.parse(stdout.trim().split('\n').at(-1)).forEach((seen,i)=>{for(const [k,v] of Object.entries(seen)){const all=[outcomes,rulesSeen][i];all[k]=(all[k]??0)+v;agreed+=v}});
 const sorted=x=>Object.fromEntries(Object.entries(x).sort((a,b)=>b[1]-a[1]));
 report.damaged={same:agreed,outcomes:sorted(outcomes),identityRules:sorted(rulesSeen)};
 if(process.argv.includes('--update'))fs.writeFileSync('../../docs/evidence/'+files[1].split('/').at(-1),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,1));
}
