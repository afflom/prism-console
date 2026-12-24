// Temporary 1.52 signing on the pinned 1.51 host. Build offline, never edit an archived
// input, install a browser extension, or change the release distribution.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const hostHash='8de5976ea52c43a7d31b2887e655ab0f7eef752c9125e407ed498d84c59a9625';
const files='ed4136439254a7ad27fc10478d374bba6f4e2e5b22bf7f593e61e78db45c3283';
const head='414b3a75574ef421576420cf55146b0721c7e612e7ce2204b38f60a468750a61';
const original=readFileSync(new URL('../work/live_artifacts__edge-translator-shim.js',import.meta.url),'utf8');

// Browser logic for the two exact files selected by the maintainer.
// Retain the host ledger protocol. Verify each signature before submission.
function selectRelease(){
 const need=(ok,message)=>{if(!ok)throw Error(message)};
 async function selected(){
   const wait=req=>new Promise((resolve,reject)=>{
     req.onsuccess=()=>resolve(req.result);
     req.onerror=()=>reject(Error('Cannot read Prism Account. Check this browser profile.'));
   });
   const req=indexedDB.open('uor-identity-custody-v1',1);
   req.onupgradeneeded=()=>req.transaction.abort();
   const db=await wait(req);
   try{
     const store=db.transaction('keys','readonly').objectStore('keys');
     const id=await wait(store.get('active-key-id'));
     need(typeof id==='string'&&id,'No active key. Select your existing key in Prism Account.');
     need(AUTH_KEYS.includes(id),'The active key is not authorized by DNS. Select the publisher key in Prism Account.');
     const rec=await wait(store.get('vault:'+id));
     need(rec?.publicKeyRaw===id,'Selected key missing from Prism Account.');
     const kp=rec.keyPair;
     need(kp?.privateKey?.algorithm.name==='Ed25519'&&kp.privateKey.extractable===false&&
          kp.privateKey.usages.includes('sign'),'Expected a non-exportable Ed25519 signing key.');
     const raw=await crypto.subtle.exportKey('raw',kp.publicKey);
     need(b64e(new Uint8Array(raw)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')===id,'Device public key mismatch.');
     return {publicKeyRaw:id,keyPair:kp};
   }finally{db.close()}
 }
 let busy=false;
 const picker=el('pkgFile'),button=el('anchorBtn');
 el('pkgText').remove();
 const account=document.createElement('a');
 account.href='/#account';
 account.textContent='Open Prism Account';
 account.style.color='inherit';
 el('ks').after(account);
 const sync=()=>{button.disabled=busy||!keyRec||!pkgObj};
 selected().then(rec=>{
   keyRec=rec;
   el('bk').textContent=rec.publicKeyRaw;
   el('ks').textContent='Active Prism key matches DNS. Check the selected file before signing.';
   sync();
 }).catch(e=>{el('bk').textContent='Unavailable';el('ks').textContent=e.message});
 picker.addEventListener('change',async()=>{
   pkgObj=null;
   sync();
   const file=picker.files[0];
   if(!file){log('Choose a verified release file.','');return}
   try{
     need(file.size===28003513||file.size===39941,'Unexpected file size.');
     const bytes=await file.arrayBuffer();
     const hash=hex(await crypto.subtle.digest('SHA-256',bytes));
     need(hash===FILES||hash===HEAD,'File differs from the reviewed 1.52.0 package.');
     const pkg=JSON.parse(new TextDecoder().decode(bytes));
     need(pkg.edgeKernelLedgerTag===LEDGER_TAG,'Wrong publisher ledger.');
     if(picker.files[0]!==file)return;
     pkgObj=pkg;
     button.textContent=hash===HEAD?'Sign and activate 1.52.0':'Sign 233 parts without activating';
     log((hash===HEAD?'Kernel head. Confirm all parts were verified first.':'233 parts. No kernel head.')+' SHA-256 '+hash,'ok');
     sync();
   }catch(e){if(picker.files[0]===file)log(e.message,'err')}
 });
 button.addEventListener('click',async event=>{
   if(!event.isTrusted||busy||!keyRec||!pkgObj)return;
   busy=true;
   picker.disabled=true;
   sync();
   try{
     const current=await selected();
     need(current.publicKeyRaw===keyRec.publicKeyRaw,'Selected key changed. Reload Bootstrap.');
     keyRec=current;
     await postSelected();
   }catch(e){log(e.message,'err');el('ks').textContent='Reload to check the selected key.'}
   finally{if(button.disabled===false){busy=false;picker.disabled=false;sync()}}
 });
}

function once(text,from,to){
 assert.equal(text.split(from).length,2,'Unexpected translator source');
 return text.replace(from,()=>to);
}
export function buildVaultHost(source=original){
 assert.equal(createHash('sha256').update(source).digest('hex'),hostHash);
 const start=source.indexOf('function renderBootstrapAnchorHtml(');
 const end=source.indexOf('export default {',start);
 const render=source.slice(start,end);
 const a=render.indexOf('    "function syncBtn()');
 const b=render.indexOf('    "try{var pem=',a);
 assert.ok(start>0&&end>start&&a>0&&b>a);
 const page=once(once(render.slice(0,a),'renderBootstrapAnchorHtml','renderVaultBootstrap'),
   'Origin has no anchored edge WASM kernel on Sigstore Rekor and all public DHT gateways returned errors.',
   'Prism 1.52.0 · Review your active device key and select the verified parts or kernel head.');
 const script='const FILES='+JSON.stringify(files)+',HEAD='+JSON.stringify(head)+';('+selectRelease.toString()+')();async function postSelected(){';
 const signing=once(render.slice(b),'});})();</script>', '}})();</script>');
 const tail=once(signing,'var envObj={payloadType:',
   "if(!await crypto.subtle.verify('Ed25519',keyRec.keyPair.publicKey,sigBuf,pae))throw Error('Device signature does not match the authorized public key.');var envObj={payloadType:");
 const extra=page+'    '+JSON.stringify(script)+' +\n'+tail;
 const entry=once(source.slice(end),'return new Response(renderBootstrapAnchorHtml(ipnsName, edgeKernelLedgerTag, dnsAuth.authKeys || [], `cid=',
   'const renderer = url.origin === "https://prism.uor.foundation" ? renderVaultBootstrap : renderBootstrapAnchorHtml;\n      return new Response(renderer(ipnsName, edgeKernelLedgerTag, dnsAuth.authKeys || [], `cid=');
 const headers=entry.replace( '"cache-control": "no-store",\n          "content-security-policy":',
   '"cache-control": "no-store",\n          "x-frame-options": "DENY",\n          "content-security-policy":');
 return source.slice(0,end)+extra+headers;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 assert.ok(process.argv[2],'Supply a new output path');
 writeFileSync(process.argv[2],buildVaultHost(),{flag:'wx',mode:0o600});
}
