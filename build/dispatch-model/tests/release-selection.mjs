// Compare the edge release rules in the source model with the code they
// replace. Both published translators read the same signed ledgers, with the
// same faults, and must send the same requests and choose the same release.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const portable=process.argv.includes('--portable'),engine=portable?'portable':'native';
const sha=x=>createHash('sha256').update(x).digest('hex'),b64=x=>Buffer.from(x).toString('base64');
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
const names=['resolveEdgeKernel','resolveChunkedAsset','rekorPostJson','KERNEL_CACHE','CHUNK_ASSET_CACHE','IMMUTABLE_CACHE','IPNS_CACHE','GW_COOLDOWN'];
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
let seed=0;
const random=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
const pick=list=>list[Math.floor(random()*list.length)],chance=p=>random()<p;
const party=()=>{const {publicKey,privateKey}=generateKeyPairSync('ed25519');return {raw:publicKey.export({format:'jwk'}).x,pem:publicKey.export({type:'spki',format:'pem'}),privateKey}};
const parties=Object.fromEntries(['maintainer','certified','operator','retired','viewer','stranger'].map(name=>[name,party()]));
const uleb=n=>{const out=[];do{out.push(n&127|(n>127?128:0));n>>>=7}while(n);return out};
const frame=bytes=>{const body=Buffer.concat([Buffer.from([0x55,0x4f,0x52,0x43,3,0,...uleb(bytes.length),...uleb(bytes.length)]),bytes]);return Buffer.concat([body,Buffer.from(after.blake3Hex(body),'hex')])};
const pae=(type,body)=>Buffer.concat([Buffer.from('DSSEv1 '+type.length+' '+type+' '+body.length+' '),body]);
const uor='https://uor.foundation/predicates/',types={head:uor+'edge-kernel-head/v1',release:uor+'edge-kernel/v1',chunk:uor+'uorc-chunk/v1',other:uor+'something/v1',grant:uor+'agent-delegation/v1',revoke:uor+'agent-revocation/v1'};
let serial=0;
function entry(who,type,predicate,fault){
 const key=parties[who],body=Buffer.from(JSON.stringify({predicateType:type,predicate})),sig=sign(null,pae('application/vnd.in-toto+json',body),key.privateKey);
 if(fault==='signature')sig[0]^=1;
 const signature={publicKey:b64(key.pem),sig:fault==='rawSignature'?b64(sig):b64(b64(sig))};
 if(fault==='unsigned')delete signature.sig;
 return {logIndex:Math.floor(random()*1000),attestation:fault==='empty'?{}:{data:b64(body)},body:fault==='garbage'?'!!':b64(JSON.stringify({spec:{content:{envelope:{signatures:[signature]}}}}))};
}
const fault=(p=.12)=>chance(p)?pick(['signature','unsigned','empty','garbage','rawSignature']):null;
const site='k51fixture',tag=(suffix,name=site)=>sha(name+suffix);
const wasm=n=>Buffer.from([0,97,115,109,1,0,0,0,0,5,3,...Buffer.from('fix'),n]);
// A third of the ledgers have an operator head in front of a maintainer one.
// Random ones reach that case too rarely to test the operator rules.
function world(){
 const operating=chance(.33);
 const ledger=new Map(),add=(hash,...values)=>{const list=ledger.get(hash)??[];for(const val of values)list.push([(serial++).toString(16),val]);ledger.set(hash,list)};
 const documents=new Map(),names=new Map();
 const dns=operating?{authKeys:[parties.maintainer.raw]}:pick([null,{},{authKeys:[]},{authKeys:[parties.maintainer.raw]},{authKeys:[parties.maintainer.raw]},{authKeys:[parties.maintainer.raw]},{authKeys:[parties.stranger.raw]}]);
 const signer=operating?'maintainer':pick(['maintainer','certified']);
 const claims=()=>pick([[{role:'maintainer'}],[{role:'contributor'}],[{issuer:'https://accounts.google.com'}],[{issuer:'uor://uor'}],[{issuer:'https://issuer.example'}],[],null]);
 const certificates={issuedCertificates:Object.entries(parties).filter(([k])=>!['stranger'].includes(k)&&(k==='certified'||k===signer||chance(.2))).map(([k,p])=>({certificate:{publicKey:{raw:p.raw},attestedClaims:k===signer&&chance(.6)?[{role:'maintainer'}]:claims()}}))};
 const path=pick(['/proposals.json','/certificates.json']),pointer={certIpns:'k51certs',...path==='/proposals.json'?{}:{certPath:path}};
 const genesis=pick([pointer,pointer,{snapPath:'site-snapshot.json'},{},null]);
 if(genesis)documents.set('/ipfs/site/genesis-header.json',genesis);
 if(chance(.8))documents.set('/ipfs/site/release.json',{artifacts:[{name:'x.json'},{name:'site-snapshot.json'}]});
 if(chance(.8))documents.set('/ipfs/site/site-snapshot.json',chance(.5)?pointer:{proposalIpns:'k51certs',...path==='/proposals.json'?{}:{certPath:path}});
 names.set('k51certs','/ipfs/certs');if(chance(.9))documents.set('/ipfs/certs'+path,certificates);
 const release=n=>{
  const bytes=wasm(n),manifest={kernelArtifact:'edge-'+n+'.wasm',sha256:sha(bytes),number:n};
  const chunks=chance(.3)?{'chunk.bin':{contentType:'text/plain',blake3:'blake3:'+'0'.repeat(64),chunks:[{}]},'/bad':{blake3:'x'}}:undefined;
  return {bytes,manifest,bundle:{manifest,wasmBase64:b64(bytes),assets:{'/a.txt':{bodyText:'asset '+n,contentType:'text/plain'},'b.bin':{bodyBase64:b64([n])}},...chunks?{chunkManifest:chunks}:{}}};
 };
 const statement=r=>{
  const wrong=chance(.1)?{...r.bundle,wasmBase64:b64(wasm(99))}:r.bundle;
  return chance(.5)?{uorcBundleBase64:b64(frame(Buffer.from(JSON.stringify(wrong)))),manifest:r.manifest}:wrong;
 };
 const issuers=[signer,signer,'maintainer','operator','retired','viewer','stranger'],versions=['1.2.3','1.2.3','1.2.4','v1.2.5','1.2.4','1.3.0','2.0.0','1.2','1.2.-1','1.2.x',undefined];
 for(let i=Math.floor(random()*5);i>0;i--){
  const r=release(i),want=chance(.85)?r.manifest.sha256:undefined,head={version:pick(versions),kernelSha256:want};
  const who=pick(issuers);
  if(chance(.5)){
   const raw=Buffer.from(JSON.stringify(r.bundle)),half=raw.length>>1;
   head.kernelBundleBlake3=(chance(.95)?'blake3:':'')+after.blake3Hex(raw);
   head.kernelChunks=[raw.subarray(0,half),raw.subarray(half)].map(part=>{
    const id='blake3:'+after.blake3Hex(part),hash=sha('chunk'+serial+++id),good=entry(chance(.85)?signer:pick(issuers),chance(.95)?types.chunk:types.other,{uorcChunkBase64:b64(frame(part))},fault(.05));
    const noise=Array.from({length:chance(.3)?Math.floor(random()*8):0},()=>entry('stranger',types.chunk,{uorcChunkBase64:b64(frame(part))}));
    add(hash,...noise,good);
    return chance(.03)?{blake3:id}:{tagSha256:hash,blake3:id};
   });
  }
  const blob=chance(.4)?sha('blob'+serial++):undefined;if(blob)head.blobTagSha256=blob;
  if(chance(.8))add(blob??tag('#uor-edge-kernel-blob-v1:'+want),entry(pick(issuers),chance(.95)?types.release:types.other,statement(r),fault()),entry(chance(.6)?signer:pick(issuers),types.release,statement(r),fault()));
  add(tag('#uor-edge-kernel-head-v1'),entry(who,chance(.93)?types.head:types.other,chance(.98)?head:undefined,fault()));
 }
 if(chance(.15))add(tag('#uor-edge-kernel-head-v1'),...Array.from({length:12},()=>entry('stranger',types.head,{version:'9.9.9'})));
 for(let i=Math.floor(random()*5);i>0;i--)add(tag('#uor-agent-delegations-v1'),entry(chance(.8)?signer:pick(issuers),chance(.7)?types.grant:types.revoke,{role:pick(['operator','operator','operator','contributor',undefined]),agentPublicKeyRaw:parties[pick(['operator','operator','retired','viewer'])].raw},fault()));
 for(let i=Math.floor(random()*3);i>0;i--){const r=release(10+i);add(tag('#uor-edge-kernel-v1'),entry(chance(.5)?signer:pick(issuers),chance(.9)?types.release:types.other,statement(r),fault()))}
 if(chance(.6)){const r=release(20);documents.set('/ipfs/site/edge-kernel-manifest.json',chance(.9)?{...r.manifest,...chance(.15)?{sha256:'0'.repeat(64)}:{}}:{});if(chance(.9))documents.set('/ipfs/site/edge-20.wasm',r.bytes)}
 if(operating){
  const [older,newer]=[release(8),release(9)],heads=[[older,'maintainer','1.2.3',2000],[newer,'operator',pick(['1.2.4','1.2.4','1.2.4','1.3.4','2.2.4','1.2.2','1.2.3']),2001]];
  for(const [r,who,version,logIndex] of heads){
   add(tag('#uor-edge-kernel-head-v1'),{...entry(who,types.head,{version,kernelSha256:r.manifest.sha256}),logIndex});
   add(tag('#uor-edge-kernel-blob-v1:'+r.manifest.sha256),entry(who,types.release,r.bundle));
  }
  const at=(type,role,logIndex)=>add(tag('#uor-agent-delegations-v1'),{...entry('maintainer',type,{role,agentPublicKeyRaw:parties.operator.raw}),logIndex});
  at(types.grant,pick(['operator','operator','operator','contributor']),3000);if(chance(.25))at(types.revoke,undefined,3001);
 }
 // Faults hit the nth matching request.
 const faults=[];
 if(!operating)while(chance(.35))faults.push({match:pick(['index/retrieve','entries/retrieve','gateway','routing']),at:Math.floor(random()*5),what:pick([429,500,503,404,400,'throw','text','object']),repeat:pick([1,1,2,3])});
 return {ledger,documents,names,dns,faults,cidFails:chance(.04)};
}
const RealDate=Date.now,realTimer=globalThis.setTimeout;let clock=1e12;
async function observe(host,{ledger,documents,names,dns,faults,cidFails}){
 const log=[],count={};clock=1e12;
 for(const name of names_caches)host[name].clear();
 const reply=(status,body)=>new Response(body,{status});
 let down=false;
 globalThis.setTimeout=(f,ms,...rest)=>{log.push('wait '+ms);return realTimer(f,ms,...rest)};
 globalThis.fetch=async (address,init={})=>{
  const url=new URL(address),kind=url.pathname.startsWith('/api/v1/')?url.pathname.split('/').slice(-2).join('/'):url.pathname.includes('/routing/')?'routing':'gateway';
  log.push([init.method??'GET',address,init.body??'',JSON.stringify(init.headers??null)].join(' '));
  if(down)throw Error('offline');
  const n=count[kind]=(count[kind]??0)+1,bad=faults.find(f=>f.match===kind&&n>f.at&&n<=f.at+f.repeat);
  if(bad?.what==='throw')throw Error('fault');
  if(bad?.what==='text')return reply(200,'not JSON');
  if(bad?.what==='object')return reply(200,'{"a":1}');
  if(bad)return reply(bad.what,'x');
  if(kind.endsWith('/retrieve')){
   if(url.origin!=='https://rekor.sigstore.dev'||init.method!=='POST')return reply(404,'x');
   const body=JSON.parse(init.body);
   if(kind.startsWith('index'))return Response.json((ledger.get(String(body.hash).slice(7))??[]).map(([id])=>id));
   const wanted=new Set(body.entryUUIDs);if(wanted.size>10)return reply(400,'too many');
   return Response.json([...ledger.values()].flat().filter(([id])=>wanted.has(id)).map(([id,val])=>({[id]:val})));
  }
  if(kind==='routing'){const cid=names.get(url.pathname.split('/').at(-1));return cid?reply(200,Buffer.from([10,cid.length,...Buffer.from(cid)])):reply(404,'x')}
  const doc=documents.get(url.pathname);
  return doc===undefined?reply(404,'x'):reply(200,Buffer.isBuffer(doc)?doc:JSON.stringify(doc));
 };
 Date.now=()=>clock;
 const outcomes=[];
 try{
  // First visit, inside the refresh time, just after it, then offline.
  for(const [at,offline] of [[0,false],[299000,false],[301000,false],[900000,true]]){
   clock=1e12+at;down=offline;log.push('visit');
   try{
    const val=await host.resolveEdgeKernel(site,async()=>{log.push('cid');if(cidFails)throw Error('no site');return '/ipfs/site'},dns);
    outcomes.push(val&&{fields:Object.keys(val).sort(),manifest:val.manifest,codec:val.codec,compiled:Object.keys(val.compiled),assets:[...val.assets].map(([k,a])=>[k,a.contentType,sha(a.body)]),chunks:[...val.chunkManifest],keys:[...val.trustedKeys]});
   }catch(error){outcomes.push({error:error.message})}
  }
 }finally{Date.now=RealDate;globalThis.setTimeout=realTimer}
 return {outcomes,log};
}
const names_caches=names.slice(3);
const worlds=(n,from=0)=>Array.from({length:n},(_,i)=>{seed=from+i;return world()});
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
