// Build-only lowering of the replay projection into the reviewed translator.
// It does not dispatch, sign, assign a caller identity or install a directory.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {membershipOperations} from '../../verifier/membership-policy.mjs';

function pinned(text,digest){
 if(createHash('sha256').update(text).digest('hex')!==digest)throw Error('Ledger projection source changed');
 return text;
}
const load=(file,digest)=>pinned(readFileSync(new URL('../../'+file,import.meta.url),'utf8'),digest);
function edit(text,needle,replacement){
 if(text.indexOf(needle)<0||text.indexOf(needle)!==text.lastIndexOf(needle))throw Error('Unknown projection layout');
 return text.replace(needle,()=>replacement);
}

// Keep the verifier's checks, grouping and exact row semantics identical.
// The host provides Web Crypto, text decoding and base64url primitives.
// Its private, per-activation capability replaces the offline stamp comparison.
function projection(){
 const policy=load('models/ledger-genesis.json','c89b85eb5c5a3e55d5f77a16247adcbe5d78babcbb8a46603b5f50c72da0568e');
 const root=load('models/authority-root.json','0478e33bbcbf1eb08ba3e3f64654ee0e7f5122cf7e2e506cf4ae64d59f645d09');
 const {publisher,scope,binding,fields:{role}}=JSON.parse(load('models/membership-policy.json','11e8508450cc5178e5ba0836f733bffc6aadfad5afc34407b2e95d0e1f50d9b1'));
 load('verifier/membership-policy.mjs','141f41f37267fb129206ed19750579c62680b0c1c8767f27dba78f6829b4dbda');
 const src=load('verifier/ledger-genesis.mjs','35c98f2c0af69493232ebd28d2223af5c0ce8d9e59052d4ad2bbaa72784f69ee');
 let body=src.slice(src.indexOf('function check('),src.indexOf('export function ledgerGenesis('));
 body=edit(body,"Buffer.from(value,'base64url').toString('base64url')",'bytesToB64(b64ToBytes(value,true),true)');
 body=edit(body,'function observe(','async function observe(');
 body=edit(body,'Buffer.from(assets.get(path).body)','TD.decode(assets.get(path).body)');
 body=edit(body,'hash(canonical(certificate))','await sha256Hex(canonicalJson(certificate))');
 body=edit(body,',stamp:[hash(canonical(head)),hash(identity),hash(body)]','');
 return `
const {activation,workspace,binding,unavailable}=${policy};
const root=${root};
const model=${JSON.stringify({publisher,scope,binding})};
const {publisher,scope}=model,schema=${JSON.stringify({properties:{role}})};
const personal=new RegExp(binding.subjectPattern);
const same=(a,b)=>canonicalJson(a)===canonicalJson(b);
${membershipOperations}
${body}`;
}

// Capture the actual bundle bytes or authenticated chunk descriptors at the
// decoder, before a later request can populate any lazy asset cache.
function rememberGenesis(head,source,ipns){
 const assets=new Map(),chunks=new Map(),keys=new Set(source.trustedKeys);
 for(const path of [activation.certificate,activation.snapshot]){
   const body=source.assets.get(path)?.body,spec=source.chunkManifest.get(path);
   if(body&&spec)return null;
   if(body)assets.set(path,{body:new Uint8Array(body)});
   else if(spec)chunks.set(path,structuredClone(spec));
   else return null;
 }
 return {ipns,async project(){
   for(const [path,spec] of chunks){
     const asset=await resolveChunkedAsset(spec,keys);
     check(asset?.body&&'blake3:'+blake3Hex(asset.body)===spec.blake3);
     assets.set(path,{body:asset.body});
   }
   return project(await observe(()=>({head,assets})));
 }};
}

async function resolveLedgerGenesis(kernel,requestUrl){
 const {unavailable}=ledgerGenesisHooks;
 try{
   const grant=ledgerGenesisHooks.approved.get(kernel);
   if(!grant||arguments.length!==2||requestUrl.origin!==ISSUER.discovery.issuer||
      requestUrl.username||requestUrl.password||requestUrl.hash||
      [...edgeDispatch.request,...edgeDispatch.entry.steps].some(x=>x.query&&requestUrl.searchParams.has(x.query))||
      kernel.manifest.previewParam&&requestUrl.searchParams.has(kernel.manifest.previewParam))throw Error(unavailable);
   const assertCurrent=()=>{
     const cache=KERNEL_CACHE.get(grant.ipns),age=Date.now()-grant.at;
     if(cache?.val!==kernel||cache.since!==grant.at||cache.at!==grant.at||
        !(age>=0&&age<releaseModel.refreshSeconds*1000))throw Error(unavailable);
   };
   assertCurrent();
   const issuedCertificates=await (grant.result??=grant.project());
   assertCurrent();
   return {available:true,issuedCertificates:structuredClone(issuedCertificates),assertCurrent};
 }catch{return {available:false,error:unavailable}}
}

export function installGenesis(source){
 let text=pinned(source,'0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
 const start='async function resolveEdgeKernel(v,G,E=null){';
 text=edit(text,start,`
const ledgerGenesisHooks=(()=>{
${projection()}
${rememberGenesis}
return {approved:new WeakMap(),rememberGenesis,unavailable};
})();
${start}let selectedHead,reviewed;`);
 // Only the first verified maintainer head, never a fallback blob, gateway,
 // stale cache reuse or delegated operator change, can introduce reviewers.
 const selector='return j?.predicateType===L.head&&j.predicate?.version;';
 text=edit(text,selector,'if(j?.predicateType===L.head&&j.predicate?.version)selectedHead=canonicalJson(j);'+selector);
 text=edit(text,'if(F)return F;',`if(F){
   if(u&&!k&&H===C.role&&selectedHead===canonicalJson(j))
     reviewed=ledgerGenesisHooks.rememberGenesis(j,F,v);
   return F;}`);
 const cache='if(b)KERNEL_CACHE.set(v,{at:r,since:I?e.since:r,val:b});';
 text=edit(text,cache,cache+'if(b&&!I&&reviewed)ledgerGenesisHooks.approved.set(b,{...reviewed,at:r});');
 const entry='async function serveEntry(n,r){';
 return edit(text,entry,String(resolveLedgerGenesis)+'\n'+entry);
}
