// The second version of the edge release rules. An incomplete read of the
// delegation ledger gives no operators. Everything else must stay the same.
//   node tests/release-trust.mjs [--update]      WORLDS=1500 random ledgers
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {caches,releaseLedgers} from './release-ledgers.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),b64=x=>Buffer.from(x).toString('base64'),edge='/artifacts/edge-translator-shim.js';
const parts=3,part=Number(process.argv[process.argv.indexOf('--part')+1])||0;
const others=part?[]:Array.from({length:parts-1},(_,i)=>promisify(execFile)(process.execPath,[...process.execArgv,process.argv[1],'--part',String(i+1)],{maxBuffer:1e7}));
const raws=['identity-fields','release-trust'].map(n=>fs.readFileSync('build/'+n+'.json')),[prior,image]=raws.map(r=>JSON.parse(r)),texts=[prior,image].map(b=>b.assets[edge].bodyText);
const names=['resolveEdgeKernel',...caches],load=text=>loadHost(text+'\nexport {'+names.join(',')+'};');
const [before,after]=await Promise.all(texts.map(load)),model=JSON.parse(image.assets[sourcePath].bodyText).runtime.releaseSelection,inline=JSON.stringify(model);
const changed=change=>{const other=structuredClone(model);change(other);assert.equal(texts[1].split(inline).length,2);return load(texts[1].replace(inline,()=>JSON.stringify(other)))};
const {worlds,observe,parties,entry,types,tag,wasm}=releaseLedgers(after.blake3Hex);

// The translator before this change, with the same decision made by the test
// itself. The test's server knows what it answered.
let reads,ledger;
const probe=(visit,kind,query,ids)=>{
 const mark=reads[visit]??={asked:false,index:false,wanted:new Set(),given:new Set()};
 if(kind.startsWith('index')){if(query.hash!=='sha256:'+tag('#uor-agent-delegations-v1'))return;mark.asked=true;if(ids){mark.index=true;ids.forEach(id=>mark.wanted.add(id))}}
 else ids?.forEach(id=>mark.given.add(id));
};
const plain='async function resolveDelegatedOperatorKeys(';
assert.equal(texts[0].split(plain).length,2);
const oracle=await load(texts[0].replace(plain,()=>'async function resolveDelegatedOperatorKeys(tagged,keys){const found=await priorDelegated(tagged,keys);return globalThis.delegationTruth(found,keys)}async function priorDelegated('));
globalThis.delegationTruth=(found,keys)=>{
 const mark=reads.at(-1),rows=ledger.get(tag('#uor-agent-delegations-v1'))??[];
 if(!keys.size)return found;
 const whole=mark?.index&&[...mark.wanted].every(id=>mark.given.has(id));
 // A record that a maintainer signed, but without its content, may be a
 // revocation. A record that nobody can read may be one too.
 const signer=val=>JSON.parse(Buffer.from(val.body,'base64')).spec.content.envelope.signatures[0].publicKey;
 const raw=pem=>Object.values(parties).find(p=>b64(p.pem)===pem)?.raw;
 const unread=rows.some(([,val])=>val.body==='!!'||!val.attestation.data&&keys.has(raw(signer(val))));
 return whole&&!unread?found:new Set();
};
const watch=async(host,w)=>{reads=[];ledger=w.ledger;return observe(host,w,probe)};
const total=Number(process.env.WORLDS??1500),// Read every second ledger again with more delegation records than fit in one
// request, and with a quarter of them missing on the first visit.
 crowd=Array.from({length:12},()=>entry('stranger',types.other,{})),
 all=worlds(total).flatMap((w,i)=>{
  if(i%2)return [w];
  const at=tag('#uor-agent-delegations-v1'),list=w.ledger.get(at)??[],half=list.length>>1,longer=[...list.slice(0,half),...crowd.map((val,k)=>['f'+i+'x'+k,val]),...list.slice(half)],order=new Map(longer.map(([id,val],k)=>[id,[k,val]]));
  const answer=(visit,kind,query)=>visit===0&&i%6&&kind.startsWith('entries')&&query.entryUUIDs.some(id=>order.has(id))?Response.json(query.entryUUIDs.filter(id=>(order.get(id)[0]+(i>>1))%4).map(id=>({[id]:order.get(id)[1]}))):undefined;
  return [w,{...w,ledger:new Map(w.ledger).set(at,longer),answer}];
 }),mine=all.filter((_,i)=>i%parts===part);
const loose=await changed(m=>{m.delegation.complete=false}),expected=[];let stricter=0;
for(const [i,w] of mine.entries()){
 const got=await watch(after,w);assert.deepEqual(got,await watch(oracle,w),'world '+i);
 const old=await watch(before,w);
 // With that one rule off, every request and release is as before.
 assert.deepEqual(await watch(loose,w),old,'world '+i);
 if(JSON.stringify(old)!==JSON.stringify(got))stricter++;
 expected.push(JSON.stringify(got));
}
// Every rule matters: change one, and some ledger gives another answer.
const leaves=[];(function walk(x,path){if(x&&typeof x==='object')for(const k of Object.keys(x))walk(x[k],[...path,k]);else leaves.push(path)})(model,[]);
const rules=leaves.filter(p=>p[0]!=='type'),silent=[];
for(const [i,path] of rules.entries())if(i%parts===part){
 const name=path.join('.'),host=await changed(m=>{const at=path.slice(0,-1).reduce((v,k)=>v[k],m),k=path.at(-1),v=at[k];
  at[k]=typeof v==='boolean'?!v:v===null?1:typeof v==='number'?(name==='ledger.retry.from'?600:v===429?428:v>100?v+7000:v-1):path[0]==='sources'?'none':v==='same'?'greater':v==='greater'?'same':path[0]==='signers'?(v==='operator'?'maintainer':'operator'):v+'x'});
 let found=false;for(const [j,w] of mine.entries())if(JSON.stringify(await watch(host,w))!==expected[j]){found=true;break}
 if(!found)silent.push(name);
}
if(part===2){console.log(JSON.stringify({stricter,silent}));process.exit()}

// Named ledgers. A maintainer released 1.2.3 and an operator released 1.2.4.
let serial=0;
const release=(n,who,version,logIndex,ledger,strip)=>{
 const bytes=wasm(n),manifest={kernelArtifact:'edge-'+n+'.wasm',sha256:sha(bytes),number:n};
 const put=(hash,val)=>ledger.set(hash,[...ledger.get(hash)??[],['r'+serial++,val]]);
 put(tag('#uor-edge-kernel-head-v1'),{...entry(who,types.head,{version,kernelSha256:manifest.sha256}),logIndex});
 put(tag('#uor-edge-kernel-blob-v1:'+manifest.sha256),entry(who,types.release,{manifest,wasmBase64:b64(bytes),assets:{}}));
};
const log='#uor-agent-delegations-v1',uor='https://uor.foundation/predicates/';
const delegation=(type,predicate={},who='maintainer')=>entry(who,type,{agentPublicKeyRaw:parties.operator.raw,...predicate});
const grant=()=>delegation(types.grant,{role:'operator'}),revoke=()=>delegation(types.revoke);
const noise=n=>Array.from({length:n},()=>entry('stranger',types.other,{}));
const scene=(records,more={})=>{
 const ledger=new Map();release(3,'maintainer','1.2.3',10,ledger);release(4,'operator','1.2.4',11,ledger);
 ledger.set(tag(log),records.map((val,i)=>['d'+i,{...val,logIndex:val.logIndex===undefined?undefined:100+i}]));
 return {ledger,documents:new Map(),names:new Map(),dns:{authKeys:[parties.maintainer.raw]},faults:[],visits:[[0,false]],...more};
};
const pick=async(host,w)=>(await observe(host,w)).outcomes.map(o=>o?.error??o?.manifest.number??null);
const cases={},both=async(name,w,old,now)=>{assert.deepEqual([await pick(before,w),await pick(after,w)],[old,now],name);cases[name]=[old,now]};
// The grant is in the first batch of ten, the revocation in the second.
const split=[grant(),...noise(9),revoke()],second=reply=>(visit,kind,query)=>kind.startsWith('entries')&&query.entryUUIDs.includes('d10')?reply(visit):undefined;
const row=val=>Response.json([{d10:{...split[10],logIndex:110,...val}}]);
const twice=[[0,false],[301000,false]];
if(part===1){
 await both('grant',scene([grant()]),[4],[4]);
 await both('grant, then revocation in a second batch',scene(split),[3],[3]);
 for(const [name,reply] of Object.entries({'the request fails':()=>'throw','status 500':()=>new Response('x',{status:500}),'status 400':()=>new Response('x',{status:400}),'not JSON':()=>new Response('x'),
  'null':()=>Response.json(null),'an object':()=>Response.json({}),'an empty list':()=>Response.json([]),'another record':()=>Response.json([{d99:{...split[9],logIndex:110}}]),
  'a record without its content':()=>row({attestation:{}}),'a record without its body':()=>row({body:undefined}),'a record without its place in the log':()=>row({logIndex:undefined}),'an unreadable body':()=>row({body:'!!'})}))
  // Without its place the old code read the revocation as the first record.
  await both('second batch: '+name,scene(split,{answer:second(reply)}),[4],[3]);
 // One of two records in the second batch is left out.
 const longer=[...split,...noise(1)];
 await both('second batch: a shorter list',scene(longer,{answer:second(()=>Response.json([{d11:{...longer[11],logIndex:111}}]))}),[4],[3]);
 await both('the index fails',scene([grant()],{answer:(v,kind,q)=>kind.startsWith('index')&&q.hash.endsWith(tag(log))?new Response('x',{status:503}):undefined}),[3],[3]);
 // A failure first, then a complete refresh.
 const once=second(visit=>visit===0?'throw':undefined);
 await both('failure, then a complete refresh with the revocation',scene(split,{answer:once,visits:twice}),[4,3],[3,3]);
 await both('failure, then a complete refresh without one',scene([grant(),...noise(10)],{answer:once,visits:twice}),[4,4],[3,4]);
 await both('complete, then a failed refresh',scene(split,{answer:second(visit=>visit===1?'throw':undefined),visits:twice}),[3,4],[3,3]);
 // Others can write to the same ledger. They cannot turn an operator off.
 const stranger=entry('stranger',types.revoke,{agentPublicKeyRaw:parties.operator.raw});
 await both('a stranger revokes',scene([grant(),stranger]),[4],[4]);
 await both('a stranger leaves a record without content',scene([grant(),{...stranger,attestation:{}}]),[4],[4]);
 await both('a stranger leaves another kind of record',scene([grant(),{...stranger,attestation:{},body:b64('{"kind":"hashedrekord","spec":{}}')}]),[4],[4]);
 await both('a stranger leaves a record with a broken key',scene([grant(),{...stranger,body:b64(JSON.stringify({spec:{content:{envelope:{signatures:[{publicKey:'%%',sig:'x'}]}}}}))}]),[4],[4]);
 // What counts as a grant and as a revocation.
 await both('a grant of another version',scene([delegation(uor+'agent-delegation/v2',{role:'operator'})]),[4],[3]);
 await both('a grant with a similar name',scene([delegation('https://example/not-agent-delegation/x',{role:'operator'})]),[4],[3]);
 await both('a revocation of another version',scene([grant(),delegation(uor+'agent-revocation/v2')]),[3],[3]);
 await both('a revocation that names a role',scene([grant(),delegation(types.revoke,{role:'contributor'})]),[3],[3]);
 await both('a grant of another role',scene([delegation(types.grant,{role:'contributor'})]),[3],[3]);
 console.log(JSON.stringify({stricter,silent,cases}));process.exit();
}

// The other choices behave as before, and changing one in the model works.
const choices={},choice=async(name,change,w,want,now)=>{const got=[await pick(after,w),await pick(await changed(change),w)];assert.deepEqual(got,[want,now],name);choices[name]=got};
const old=[[0,false],[301000,true],[602000,true],[903000,true]];
await choice('an old release for 10 minutes at most',m=>{m.staleSeconds=600},scene([grant()],{visits:old}),[4,4,4,4],[4,4,null,null]);
const bytes=wasm(5),files=manifest=>new Map(Object.entries({'/ipfs/site/edge-kernel-manifest.json':manifest,'/ipfs/site/edge-5.wasm':bytes}));
const only=documents=>({...scene([]),ledger:new Map(),documents});
await choice('the site must list a digest',m=>{m.site.digestRequired=true},only(files({kernelArtifact:'edge-5.wasm',number:5})),[5],[null]);
assert.deepEqual(await pick(after,only(files({kernelArtifact:'edge-5.wasm',number:5,sha256:'0'.repeat(64)}))),[null]);
const certified=(attestedClaims,authKeys)=>{const ledger=new Map();release(6,'certified','1.0.0',1,ledger);
 return {...scene([]),ledger,dns:{authKeys},names:new Map([['k51certs','/ipfs/certs']]),documents:new Map(Object.entries({'/ipfs/site/genesis-header.json':{certIpns:'k51certs'},'/ipfs/certs/proposals.json':{issuedCertificates:[{certificate:{publicKey:{raw:parties.certified.raw},attestedClaims}}]}}))}};
const google='https://accounts.google.com',strict=m=>{m.certificates.any=[{role:'maintainer',issuer:google}]};
await choice('certificate: a role alone',strict,certified([{role:'maintainer'}],[]),[6],[null]);
await choice('certificate: an issuer alone',strict,certified([{role:'contributor',issuer:google}],[]),[6],[null]);
await choice('certificate: both',strict,certified([{role:'maintainer',issuer:google}],[]),[6],[6]);
await choice('certificate: neither',strict,certified([{role:'contributor',issuer:'https://issuer.example'}],[]),[null],[null]);
await choice('certificates next to DNS keys',m=>{m.certificates.withDnsKeys=true},certified([{role:'maintainer'}],[parties.stranger.raw]),[null],[6]);

// The compiler refuses the same changes, and keeps the one open number.
const {assets,wasmBytes}=await after.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const run=await boot(after,wasmBytes,assets),expectedSource=image.manifest.sourceBlake3,refused={};
for(const [name,change] of Object.entries({'an incomplete read counts':m=>{m.delegation.complete=false},'any similar grant':m=>{m.delegation.grant={contains:'agent-delegation',role:'operator'}},'another certificate rule':m=>{m.certificates.any.push({issuer:'https://issuer.example'})},
 'certificates next to DNS keys':m=>{m.certificates.withDnsKeys=true},'another fallback order':m=>{m.sources.reverse()},'a limit on old releases':m=>{m.staleSeconds=600},'another path':m=>{m.paths.site='/other.json'},'a refresh above the bound':m=>{m.refreshSeconds=301},
 'the first version of the rules':(m,s)=>{s.runtime.releaseSelection=JSON.parse(prior.assets[sourcePath].bodyText).runtime.releaseSelection}})){
 const source=JSON.parse(image.assets[sourcePath].bodyText);change(source.runtime.releaseSelection,source);
 const r=await (await boot(after,wasmBytes,new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(source))})))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.equal(r.structuredContent.code,'INVALID_RELEASE_SELECTION',name);refused[name]=r.structuredContent.code;
}
const child=(await run({action:'rebuild_workspace',context:{expectedSource,view:'bundle',edits:[{op:'setReleaseRefresh',value:120}]}})).structuredContent.bundle;
assert.deepEqual(JSON.parse(child.assets[sourcePath].bodyText).runtime.releaseSelection,{...model,refreshSeconds:120});
// Only the edge functions, their rules and the check on them changed.
const [s,t]=[prior,image].map(b=>JSON.parse(b.assets[sourcePath].bodyText)),services=Object.keys(t.runtime.services).filter(k=>JSON.stringify(t.runtime.services[k])!==JSON.stringify(s.runtime.services[k]));
assert.deepEqual(services,['compiler.edgeHost']);assert.equal(image.assets['/manager-app.js'].bodyText,prior.assets['/manager-app.js'].bodyText);
let cases2;for(const {stdout} of await Promise.all(others)){const seen=JSON.parse(stdout);stricter+=seen.stricter;silent.push(...seen.silent);cases2??=seen.cases}
assert.ok(stricter>total/60&&stricter<all.length/2,String(stricter));
// Every random site manifest has a digest. The named case above has none.
assert.deepEqual(silent,['site.digestRequired']);
const report={type:'prism.release-trust.v1',before:sha(raws[0]),after:sha(raws[1]),bytes:raws[1].length,change:raws[1].length-raws[0].length,ledgers:all.length,sameAsTheTestsOwnDecision:all.length,sameWithTheRuleOff:all.length,otherAnswerThanBefore:stricter,
 releaseBeforeAndAfter:cases2,modelChoices:choices,rules:{decide:rules.length-silent.length,onlyInANamedCase:silent.sort()},refusedModels:Object.keys(refused)};
const evidence='../../docs/evidence/release-trust.json';
if(process.argv.includes('--update'))fs.writeFileSync(evidence,JSON.stringify(report,null,1)+'\n');else if(!process.env.WORLDS)assert.deepEqual(report,JSON.parse(fs.readFileSync(evidence)));
console.log(JSON.stringify(report,null,1));
