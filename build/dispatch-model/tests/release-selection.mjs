// Compare the edge release rules in the source model with the code they
// replace. Both published translators read the same signed ledgers, with the
// same faults, and must send the same requests and choose the same release.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {caches,releaseLedgers} from './release-ledgers.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const portable=process.argv.includes('--portable'),engine=portable?'portable':'native';
const sha=x=>createHash('sha256').update(x).digest('hex');
const edge='/artifacts/edge-translator-shim.js',read=name=>fs.readFileSync('build/'+name+'.json');
// --combined compares the integrated #8 build with and without this change.
// --short uses the build from nested-locals.mjs.
const selection=process.argv.includes('--selection-scopes');
const combined=process.argv.includes('--combined'),[from,to,pin]=selection?
 ['measurement-combined','selection-measurement-combined-short','b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547']:combined?['lexical','release-selection-combined'+(process.argv.includes('--short')?'-short':''),'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc']:
 ['handoff-review','release-selection','8b7d41de9787745ac0f8750626b16d65a59fad788c3e806ca27d0b0a3340510b'];
const priorRaw=read(from),imageRaw=read(to),prior=JSON.parse(priorRaw),image=JSON.parse(imageRaw);
assert.equal(sha(priorRaw),pin);
if(selection)assert.equal(sha(imageRaw),'fe8d04ec7eafbc39189e390a46f4011831a6631c3149b2797d229544a2a55600');
const names=['resolveEdgeKernel','resolveChunkedAsset','rekorPostJson',...caches];
const load=text=>loadHost(text+'\nexport {'+names.join(',')+'};');
const texts=[prior,image].map(b=>b.assets[edge].bodyText),[before,after]=await Promise.all(texts.map(load));

// 1. The image rebuilds itself, and Prism edits only the one open number.
const {assets,wasmBytes}=await after.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const run=await boot(after,wasmBytes,assets,portable),expectedSource=image.manifest.sourceBlake3;
const compile=context=>run({action:'rebuild_workspace',context});
const same=await compile({expectedSource,view:'bundle'});
assert.equal(sha(JSON.stringify(same.structuredContent.bundle)),sha(imageRaw));
const edit={op:'setReleaseRefresh',value:120},changed=await compile({expectedSource,view:'bundle',edits:[edit]});
assert.ok(!changed.isError,changed.structuredContent.code);assert.deepEqual(changed.structuredContent.checkpoint.operations,[edit]);
const child=changed.structuredContent.bundle,childText=child.assets[edge].bodyText;
assert.equal(changed.structuredContent.releaseReady,false);
assert.equal(JSON.parse(child.assets[sourcePath].bodyText).runtime.releaseSelection.refreshSeconds,120);
fs.writeFileSync('build/'+to+'-'+engine+'.json',JSON.stringify(child));
// The portable engine is slow. It repeats the edits at and past each bound.
const refusedEdits=[],some=list=>portable?list.slice(0,2):list;
for(const change of some([59,301,0,-60,90.5,'120',null,true,{},[]].map(value=>({...edit,value})).concat([{...edit,path:'/x'},{...edit,control:'signers'}]))){
 const r=await compile({expectedSource,view:'edit',edits:[change]});
 assert.ok(r.isError,JSON.stringify(change));refusedEdits.push(r.structuredContent.code);
}
for(const value of [60,300])assert.ok(!(await compile({expectedSource,view:'edit',edits:[{...edit,value}]})).isError);
// The three limits share one range test now. Each keeps its own range.
for(const [op,low,high] of [['setDraftFrameLimit',65536,98304],['setReviewPartLimit',1024,38500]])for(const [value,want] of some([[low-1,true],[low,false],[high,false],[high+1,true],[low+.5,true],[String(low),true]]))
 assert.equal((await compile({expectedSource,view:'edit',edits:[{op,value}]})).isError===true,want,op+' '+value);
// The compiler refuses changed rules even when the source carries them.
const model=JSON.parse(image.assets[sourcePath].bodyText).runtime.releaseSelection,refusedModels={};
for(const [name,change] of some(Object.entries({
 'an operator may publish any version':m=>{delete m.signers[1].version},
 'another delegated role may publish':m=>{m.delegation.role='contributor'},
 'another certificate issuer is trusted':m=>{m.certificates.issuers.push('https://issuer.example')},
 'another ledger':m=>{m.ledger.origin='https://ledger.example'},
 'the unsigned site first':m=>{m.sources.reverse()},
 'a refresh above the bound':m=>{m.refreshSeconds=301}
}))){
 const source=JSON.parse(image.assets[sourcePath].bodyText);change(source.runtime.releaseSelection);
 const altered=new Map(assets);altered.set(sourcePath,{body:Buffer.from(JSON.stringify(source))});
 const r=await (await boot(after,wasmBytes,altered,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(r.isError,name);refusedModels[name]=r.structuredContent.code;
}
assert.deepEqual([...new Set(Object.values(refusedModels))],['INVALID_RELEASE_SELECTION']);

// 2. Signed ledgers.
const {worlds,observe,parties}=releaseLedgers(after.blake3Hex);
const total=portable?60:Number(process.env.WORLDS??4000),all=worlds(total),kinds={},requests={count:0};
// Without compile, the translator uses its own portable reader for a release.
if(portable)WebAssembly.compile=undefined;
const expected=[];
for(const [i,w] of all.entries()){
 const [a,b]=[await observe(before,w),await observe(after,w)];
 assert.deepEqual(b,a,'world '+i);expected.push(JSON.stringify(a));
 requests.count+=a.log.filter(x=>x.startsWith('POST')||x.startsWith('GET')).length;
 const [first]=a.outcomes,operatorKeys=[parties.operator.raw,parties.retired.raw,parties.viewer.raw];
 const kind=!first?'none':first.error?'error':first.manifest.number===20?'site':first.manifest.number>10?'release ledger':
  'head, '+(first.keys.some(k=>operatorKeys.includes(k))?'after a delegation':'maintainer only')+(first.codec.endsWith('chunks')?', in parts':', whole');
 kinds[kind]=(kinds[kind]??0)+1;
}
// 3. Every rule matters: change one, and some ledger gives another answer.
const inline=JSON.stringify(model),decides={},silent=[];
if(!portable){
 const leaves=[];(function walk(x,path){if(x&&typeof x==='object')for(const k of Object.keys(x))walk(x[k],[...path,k]);else leaves.push(path)})(model,[]);
 const cases=leaves.filter(p=>p[0]!=='type').map(path=>[path.join('.'),m=>{const at=path.slice(0,-1).reduce((v,k)=>v[k],m),k=path.at(-1),v=at[k];at[k]=typeof v==='number'?(path.join('.')==='ledger.retry.from'?600:v===429?428:v>100?v+7000:v-1):path[0]==='sources'?'none':v==='same'?'greater':v==='greater'?'same':path[0]==='signers'?(v==='operator'?'maintainer':'operator'):v+'x'}]);
 cases.push(['signers: no version rule',m=>{delete m.signers[1].version}],['signers: no operator',m=>{m.signers.pop()}],['sources: site first',m=>{m.sources.reverse()}],['sources: release first',m=>{m.sources=['release','head','site']}],['sources: no site',m=>{m.sources.pop()}],['ledger.candidates: more',m=>{m.ledger.candidates=9}]);
 for(const [name,change] of cases){
  const other=structuredClone(model);change(other);assert.equal(texts[1].split(inline).length,2);
  const host=await load(texts[1].replace(inline,()=>JSON.stringify(other)));let found=-1;
  for(const [i,w] of all.entries())if(JSON.stringify(await observe(host,w))!==expected[i]){found=i;break}
  if(found<0)silent.push(name);else decides[name]=found;
 }
}
// 4. The edited child follows its new refresh time and nothing else changes.
const edited=await load(childText);let refreshed=0;
for(const [i,w] of all.slice(0,200).entries()){
 const got=await observe(edited,w),want=JSON.parse(expected[i]);
 assert.deepEqual(got.outcomes[0],JSON.parse(JSON.stringify(want.outcomes[0])));
 const visit=(log,n)=>log.join('\n').split('visit')[n];
 if(want.outcomes[0]&&!want.outcomes[0].error){assert.equal(visit(want.log,2).trim(),'');assert.notEqual(visit(got.log,2).trim(),'');refreshed++}
}
assert.ok(refreshed>10);
const report={type:'prism.release-selection.comparison.v1',engine,before:sha(priorRaw),after:sha(imageRaw),bytes:imageRaw.length,change:imageRaw.length-priorRaw.length,rebuilt:true,
 edit:{...edit,child:sha(JSON.stringify(child)),refused:refusedEdits},refusedModels,ledgers:total,visits:total*4,requests:requests.count,firstVisit:kinds,rules:{decide:Object.keys(decides).length,silent},childRefreshedEarlier:refreshed};
if(process.argv.includes('--update'))fs.writeFileSync('../../docs/evidence/'+to+'-'+engine+'.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,1));
