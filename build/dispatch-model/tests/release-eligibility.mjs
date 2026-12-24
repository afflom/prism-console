// The third version of the edge release rules. Without DNS keys, only a current
// maintainer of the publisher directory can sign a release, and a site manifest
// needs its digest. Everything else must stay as in release-trust.mjs.
//   node tests/release-eligibility.mjs [--update]      WORLDS=1200 random ledgers
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {caches,releaseLedgers} from './release-ledgers.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),b64=x=>Buffer.from(x).toString('base64'),edge='/artifacts/edge-translator-shim.js';
const raws=['release-trust','release-eligibility'].map(n=>fs.readFileSync('build/'+n+'.json')),[prior,image]=raws.map(r=>JSON.parse(r)),texts=[prior,image].map(b=>b.assets[edge].bodyText);
const load=text=>loadHost(text+'\nexport {'+['resolveEdgeKernel',...caches].join(',')+'};');
const models=[prior,image].map(b=>JSON.parse(b.assets[sourcePath].bodyText).runtime.releaseSelection),model=models[1];
const changed=(at,change)=>{const other=structuredClone(models[at]),inline=JSON.stringify(models[at]);change(other);assert.equal(texts[at].split(inline).length,2);return load(texts[at].replace(inline,()=>JSON.stringify(other)))};
const [before,after,control]=await Promise.all([load(texts[0]),load(texts[1]),changed(0,m=>{m.site.digestRequired=true})]);
const {worlds,observe,parties,entry,types,tag,wasm}=releaseLedgers(after.blake3Hex);
const google='https://accounts.google.com';

// The test's own reading of a directory: who may sign.
function maintainers(doc){
 const rows=doc?.issuedCertificates;
 if(doc?.type!=='prism.publisher.directory.v1'||doc.publisher!=='uor://uor.foundation'||!Array.isArray(rows))return [];
 const seen=[];
 for(const row of rows){
  const c=row?.certificate;
  if(!c||!['uor://uor.foundation','uor://uor'].includes(c.issuer)||!['maintainer','contributor'].includes(c.role)||![true,false].includes(c.revoked)||String(c.publicKey?.raw).length!==43||!String(c.subject).startsWith('uor://')||seen.includes(c.publicKey.raw)||c.role==='maintainer'&&!c.revoked&&c.attestedClaims!==undefined&&!Array.isArray(c.attestedClaims))return [];
  seen.push(c.publicKey.raw);
 }
 return rows.map(r=>r.certificate).filter(c=>c.role==='maintainer'&&!c.revoked).map(c=>c.publicKey.raw);
}
let seed=7;
const random=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296},chance=p=>random()<p,pick=list=>list[Math.floor(random()*list.length)];
const row=(name,more={})=>({certificate:{subject:'uor://'+name+'.example',issuer:'uor://uor',role:'maintainer',revoked:false,publicKey:{raw:parties[name].raw},...more}});
const directory=(rows,more={})=>({type:'prism.publisher.directory.v1',publisher:'uor://uor.foundation',issuedCertificates:rows,...more});
const claims=()=>pick([undefined,[],[{role:'maintainer'}],[{issuer:google,subject:'a'}],[{issuer:'uor://uor'}]]);
function randomDirectory(old){
 const rows=old.issuedCertificates.map(({certificate:{publicKey}})=>row(Object.keys(parties).find(k=>parties[k].raw===publicKey.raw),{issuer:pick(['uor://uor','uor://uor.foundation']),role:chance(.75)?'maintainer':'contributor',revoked:chance(.2),attestedClaims:claims()}));
 if(chance(.05))rows.push(structuredClone(pick(rows)));
 if(chance(.12))Object.assign(pick(rows).certificate,pick([{issuer:google},{issuer:undefined},{role:'operator'},{role:undefined},{revoked:undefined},{revoked:'false'},{publicKey:{raw:'short'}},{publicKey:undefined},{subject:'someone'},{attestedClaims:'x'}]));
 return directory(rows,chance(.06)?pick([{type:undefined},{publisher:'uor://other'},{issuedCertificates:{}}]):{});
}
const total=Number(process.env.WORLDS??1200),all=[];
for(const w of worlds(total)){
 const documents=new Map(w.documents),same=new Map(w.documents);
 for(const [path,doc] of w.documents){
  if(path.startsWith('/ipfs/certs/')){
   const next=randomDirectory(doc);documents.set(path,next);
   same.set(path,{issuedCertificates:maintainers(next).map(raw=>({certificate:{publicKey:{raw},attestedClaims:[{role:'maintainer'}]}}))});
  }else if(path.endsWith('manifest.json')&&chance(.3)){const {sha256,...rest}=doc;documents.set(path,rest);same.set(path,rest)}
 }
 all.push([{...w,documents},{...w,documents:same}]);
}
// The old rules on a directory that the test has reduced to who may sign.
const expected=[];let differs=0,released=0;
for(const [i,[w,reduced]] of all.entries()){
 const got=await observe(after,w);
 assert.deepEqual(got,await observe(control,reduced),'ledger '+i);
 if(JSON.stringify((await observe(before,w)).outcomes)!==JSON.stringify(got.outcomes))differs++;
 if(got.outcomes.some(o=>o?.manifest))released++;
 expected.push(JSON.stringify(got));
}
for(const [name,change] of Object.entries({role:m=>{m.certificates.role='contributor'},withDnsKeys:m=>{m.certificates.withDnsKeys=true},digest:m=>{m.site.digestRequired=false}})){
 const host=await changed(1,change);let found=false;
 for(const [i,[w]] of all.entries())if(JSON.stringify(await observe(host,w))!==expected[i]){found=true;break}
 assert.ok(found,name);
}

// Named cases. Every release is signed by the "certified" key, and DNS lists none.
let serial=0;
const release=(n,who,logIndex,ledger)=>{
 const bytes=wasm(n),manifest={kernelArtifact:'edge-'+n+'.wasm',sha256:sha(bytes),number:n},put=(hash,val)=>ledger.set(hash,[...ledger.get(hash)??[],['r'+serial++,val]]);
 put(tag('#uor-edge-kernel-head-v1'),{...entry(who,types.head,{version:'1.0.'+n,kernelSha256:manifest.sha256}),logIndex});
 put(tag('#uor-edge-kernel-blob-v1:'+manifest.sha256),entry(who,types.release,{manifest,wasmBase64:b64(bytes),assets:{}}));
};
const twice=[[0,false],[301000,false]];
const scene=(doc,{signers=['certified'],authKeys=[],later}={})=>{
 const ledger=new Map();signers.forEach((who,i)=>release(6-i,who,10-i,ledger));
 const documents=new Map(Object.entries({'/ipfs/site/genesis-header.json':{certIpns:'k51certs'},'/ipfs/certs/proposals.json':doc}));
 const names=new Map([['k51certs','/ipfs/certs']]);if(later)documents.set('/ipfs/later/proposals.json',later);
 return {ledger,documents,names,dns:{authKeys},faults:[],visits:later?twice:[[0,false]],answer:visit=>{names.set('k51certs',visit?'/ipfs/later':'/ipfs/certs')}};
};
const chosen=async(host,w)=>(await observe(host,w)).outcomes.map(o=>o?.error??o?.manifest.number??null),cases={};
const both=async(name,make,old,now)=>{assert.deepEqual([await chosen(before,make()),await chosen(after,make())],[old,now],name);cases[name]=[old,now]};
const one=(name,more,old,now,top)=>both(name,()=>scene(directory([row('certified',more)],top)),[old],[now]);
const linked={attestedClaims:[{issuer:google,subject:'a@example.invalid'}]},named={attestedClaims:[{role:'maintainer'}]};
await one('a current maintainer',{},null,6);
await one('a current maintainer with a linked account',linked,6,6);
await one('a contributor',{role:'contributor'},null,null);
await one('a contributor with a linked account',{role:'contributor',...linked},6,null);
await one('a contributor whose claim says maintainer',{role:'contributor',...named},6,null);
await one('a revoked maintainer',{revoked:true},null,null);
await one('a revoked maintainer with a linked account',{revoked:true,...linked},6,null);
await one('a revoked maintainer whose claim says maintainer',{revoked:true,...named},6,null);
await one('no word on revocation',{revoked:undefined,...linked},6,null);
await one('a certificate from another issuer',{issuer:google,...linked},6,null);
await one('a directory of another publisher',linked,6,null,{publisher:'uor://other'});
await both('the same key, once revoked and once not',()=>scene(directory([row('certified',{revoked:true}),row('certified',linked)])),[6],[null]);
await both('the older format without a type',()=>scene({issuedCertificates:[row('certified',linked)]}),[6],[null]);
await both('no directory',()=>scene(null),[null],[null]);
// The newest release is by a maintainer who is revoked before the next refresh.
const others=revoked=>directory([row('certified',{revoked,...linked}),row('maintainer',linked)]);
await both('revoked, and another maintainer has a release',()=>scene(others(false),{signers:['certified','maintainer'],later:others(true)}),[6,6],[6,5]);
await both('revoked, and no other release exists',()=>scene(others(false),{later:others(true)}),[6,6],[6,6]);
await both('revoked by DNS keys instead',()=>scene(directory([row('certified',linked)]),{authKeys:[parties.stranger.raw]}),[null],[null]);
const site=async(name,digest,old,now)=>both('site: '+name,()=>{const bytes=wasm(5);return {...scene(null),ledger:new Map(),documents:new Map(Object.entries({'/ipfs/site/edge-kernel-manifest.json':{kernelArtifact:'edge-5.wasm',number:5,...digest&&{sha256:digest(bytes)}},'/ipfs/site/edge-5.wasm':bytes}))}},[old],[now]);
await site('the right digest',sha,5,5);
await site('no digest',null,5,null);
await site('another digest',()=>'0'.repeat(64),null,null);

// The compiler refuses the older rules and any change, and keeps the open number.
const {assets,wasmBytes}=await after.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const refused={};
for(const [name,change] of Object.entries({'the rules of release-trust':(m,s)=>{s.runtime.releaseSelection=models[0]},'contributors':m=>{m.certificates.role='contributor'},'no role':m=>{delete m.certificates.role},'certificates next to DNS keys':m=>{m.certificates.withDnsKeys=true},
 'no digest':m=>{m.site.digestRequired=false},'an issuer again':m=>{m.certificates.any=[{issuer:google}]},'a refresh above the bound':m=>{m.refreshSeconds=301}})){
 const source=JSON.parse(image.assets[sourcePath].bodyText);change(source.runtime.releaseSelection,source);
 const r=await (await boot(after,wasmBytes,new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(source))})))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.equal(r.structuredContent.code,'INVALID_RELEASE_SELECTION',name);refused[name]=r.structuredContent.code;
}
const child=(await (await boot(after,wasmBytes,assets))({action:'rebuild_workspace',context:{expectedSource:image.manifest.sourceBlake3,view:'bundle',edits:[{op:'setReleaseRefresh',value:120}]}})).structuredContent.bundle;
assert.deepEqual(JSON.parse(child.assets[sourcePath].bodyText).runtime.releaseSelection,{...model,refreshSeconds:120});
const {certificates,site:rule,type,...rest}=model,{certificates:c,site:r,type:t,...old}=models[0];
assert.deepEqual(rest,old);assert.deepEqual([certificates,rule],[{withDnsKeys:false,role:'maintainer'},{digestRequired:true}]);
const report={type:'prism.release-eligibility.v1',before:sha(raws[0]),after:sha(raws[1]),bytes:raws[1].length,change:raws[1].length-raws[0].length,ledgers:total,withARelease:released,otherReleaseThanBefore:differs,releaseBeforeAndAfter:cases,refusedModels:Object.keys(refused)};
const evidence='../../docs/evidence/release-eligibility.json';
if(process.argv.includes('--update'))fs.writeFileSync(evidence,JSON.stringify(report,null,1)+'\n');else if(!process.env.WORLDS)assert.deepEqual(report,JSON.parse(fs.readFileSync(evidence)));
console.log(JSON.stringify(report,null,1));
