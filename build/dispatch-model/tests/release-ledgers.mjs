// Signed release ledgers with random faults, and the requests and releases of
// an edge translator that reads them. release-selection.mjs and
// release-trust.mjs compare two translators with these.
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
const sha=x=>createHash('sha256').update(x).digest('hex'),b64=x=>Buffer.from(x).toString('base64');
export const caches=['KERNEL_CACHE','CHUNK_ASSET_CACHE','IMMUTABLE_CACHE','IPNS_CACHE','GW_COOLDOWN'];
export function releaseLedgers(blake3Hex){
let seed=0;
const random=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
const pick=list=>list[Math.floor(random()*list.length)],chance=p=>random()<p;
const party=()=>{const {publicKey,privateKey}=generateKeyPairSync('ed25519');return {raw:publicKey.export({format:'jwk'}).x,pem:publicKey.export({type:'spki',format:'pem'}),privateKey}};
const parties=Object.fromEntries(['maintainer','certified','operator','retired','viewer','stranger'].map(name=>[name,party()]));
const uleb=n=>{const out=[];do{out.push(n&127|(n>127?128:0));n>>>=7}while(n);return out};
const frame=bytes=>{const body=Buffer.concat([Buffer.from([0x55,0x4f,0x52,0x43,3,0,...uleb(bytes.length),...uleb(bytes.length)]),bytes]);return Buffer.concat([body,Buffer.from(blake3Hex(body),'hex')])};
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
   head.kernelBundleBlake3=(chance(.95)?'blake3:':'')+blake3Hex(raw);
   head.kernelChunks=[raw.subarray(0,half),raw.subarray(half)].map(part=>{
    const id='blake3:'+blake3Hex(part),hash=sha('chunk'+serial+++id),good=entry(chance(.85)?signer:pick(issuers),chance(.95)?types.chunk:types.other,{uorcChunkBase64:b64(frame(part))},fault(.05));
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
// First visit, inside the refresh time, just after it, then offline.
const usual=[[0,false],[299000,false],[301000,false],[900000,true]];
const RealDate=Date.now,realTimer=globalThis.setTimeout;let clock=1e12;
async function observe(host,{ledger,documents,names,dns,faults,cidFails,visits=usual,answer},probe){
 const log=[],count={};let visit=-1;clock=1e12;
 for(const name of caches)host[name].clear();
 const reply=(status,body)=>new Response(body,{status});
 let down=false;
 globalThis.setTimeout=(f,ms,...rest)=>{log.push('wait '+ms);return realTimer(f,ms,...rest)};
 globalThis.fetch=async (address,init={})=>{
  const url=new URL(address),kind=url.pathname.startsWith('/api/v1/')?url.pathname.split('/').slice(-2).join('/'):url.pathname.includes('/routing/')?'routing':'gateway';
  log.push([init.method??'GET',address,init.body??'',JSON.stringify(init.headers??null)].join(' '));
  const query=kind.endsWith('/retrieve')?JSON.parse(init.body):null,told=(...x)=>{if(query)probe?.(visit,kind,query,...x)};told(null);
  if(down)throw Error('offline');
  const own=answer?.(visit,kind,query);if(own!==undefined){if(own==='throw')throw Error('fault');return own}
  const n=count[kind]=(count[kind]??0)+1,bad=faults.find(f=>f.match===kind&&n>f.at&&n<=f.at+f.repeat);
  if(bad?.what==='throw')throw Error('fault');
  if(bad?.what==='text')return reply(200,'not JSON');
  if(bad?.what==='object')return reply(200,'{"a":1}');
  if(bad)return reply(bad.what,'x');
  if(kind.endsWith('/retrieve')){
   if(url.origin!=='https://rekor.sigstore.dev'||init.method!=='POST')return reply(404,'x');
   const body=JSON.parse(init.body);
   if(kind.startsWith('index')){const ids=(ledger.get(String(body.hash).slice(7))??[]).map(([id])=>id);told(ids);return Response.json(ids)}
   const wanted=new Set(body.entryUUIDs);if(wanted.size>10)return reply(400,'too many');
   const rows=[...ledger.values()].flat().filter(([id])=>wanted.has(id));told(rows.map(([id])=>id));return Response.json(rows.map(([id,val])=>({[id]:val})));
  }
  if(kind==='routing'){const cid=names.get(url.pathname.split('/').at(-1));return cid?reply(200,Buffer.from([10,cid.length,...Buffer.from(cid)])):reply(404,'x')}
  const doc=documents.get(url.pathname);
  return doc===undefined?reply(404,'x'):reply(200,Buffer.isBuffer(doc)?doc:JSON.stringify(doc));
 };
 Date.now=()=>clock;
 const outcomes=[];
 try{
  for(const [at,offline] of visits){visit++;
   clock=1e12+at;down=offline;log.push('visit');
   try{
    const val=await host.resolveEdgeKernel(site,async()=>{log.push('cid');if(cidFails)throw Error('no site');return '/ipfs/site'},dns);
    outcomes.push(val&&{fields:Object.keys(val).sort(),manifest:val.manifest,codec:val.codec,compiled:Object.keys(val.compiled),assets:[...val.assets].map(([k,a])=>[k,a.contentType,sha(a.body)]),chunks:[...val.chunkManifest],keys:[...val.trustedKeys]});
   }catch(error){outcomes.push({error:error.message})}
  }
 }finally{Date.now=RealDate;globalThis.setTimeout=realTimer}
 return {outcomes,log};
}
const worlds=(n,from=0)=>Array.from({length:n},(_,i)=>{seed=from+i;return world()});
return {worlds,observe,parties,entry,types,tag,wasm,frame};
}
