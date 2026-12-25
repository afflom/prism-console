// Offline one-release assembler. The ordinary translator remains the default.
// Only an explicit publisher visit to the pinned parent can open this page.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const shimDigest='8919b0bbbae929f566d500fa9f062e96c5f77b7685511d1f8df7c364adb640b1';
const pin={
  route:'/?bootstrap=1&release=1.52.1',
  ipns:'bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa',
  ledgerTag:'31d858259f4d947fd1b42fa91bcdaca18bd8bfa5bdd2cad757a5fd0a707a2e6c',
  parentSha256:'f33f31b0159cc5430864e4e7a8ff67c19e27ea486221cdd545a95f5b6bd3758a',
  parentKernel:'41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730',
  childSha256:'0077ef2d3f893f20f8b6d9838e3d366ffc9d15a74c1a12c62593d800585ca357',
  nextKernel:'ed0aab03b8901612bc5f8ecda8d452bba1b6049e9d1e4ea01c01192736b3a357',
  bundle:'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb',
  packageSha256:'6497bd6005dae1a9f508d68d1d301ed83c32b4405cc6b502aefe64fb709646b0',
  packageBytes:28097242,files:233
};

// Executed in publisherHost's closure. Re-read the authorized DNS keys and
// independently verify the latest head. Cached fallback is never enough.
async function releaseGate(url){
 const headers={...HOST_HDR,'cache-control':'no-store','referrer-policy':'no-referrer',
   'x-frame-options':'DENY','x-content-type-options':'nosniff'};
 try{
   const dns=await resolveDnsAuthority(publicHost(url.hostname),true);
   if(dns.ipns!==pin.ipns||!dns.authKeys.length||
      await sha256Hex(pin.ipns+releaseModel.tags.release)!==pin.ledgerTag)throw Error();
   const keys=dns.authKeys;
   const tag=await sha256Hex(pin.ipns+releaseModel.tags.head);
   const entries=await rekorFetchSortedEntries(tag,true);
   const maintainers=new Set(keys);
   const delegated=await resolveDelegatedOperatorKeys(rekorFetchSortedEntriesTag,maintainers);
   async function rekorFetchSortedEntriesTag(name,suffix,strict){
     return rekorFetchSortedEntries(await sha256Hex(pin.ipns+releaseModel.tags[name]+suffix),strict);
   }
   const authorized=new Set([...maintainers,...delegated]);
   const latest=await firstVerified(entries,async row=>{
     const statement=await verifyRekorEnvelope(row,authorized,true);
     if(statement?.predicateType!==releaseModel.records.head||statement.subject[0].digest.sha256!==tag)return;
     return {statement,signer:recordSigner(row),digest:await sha256Hex(b64ToBytes(row.attestation.data))};
   });
   const verify=url.searchParams.has('verify');
   const wanted=verify?pin.nextKernel:pin.parentKernel;
   if(!latest||!maintainers.has(latest.signer)||latest.digest!==(verify?pin.childSha256:pin.parentSha256)||
      latest.statement.predicate.version!==(verify?'1.52.1':'1.52.0')||
      latest.statement.predicate.kernelSha256!==wanted)throw Error();
   const kernel=await resolveEdgeKernel(pin.ipns,()=>resolveIpnsCid(pin.ipns),dns);
   if(verify)return Response.json({signed:true,active:kernel?.manifest?.sha256===wanted},{headers});
   if(kernel?.manifest?.sha256!==wanted)throw Error();
   const {packageSha256,ledgerTag,parentSha256}=pin;
   if(url.searchParams.has('check'))return Response.json({packageSha256,ledgerTag,parentSha256,keys},{headers});
   const page=edgeDispatch.entry.page;
   const policy=page['content-security-policy'].map(e=>e==='ledger'?releaseModel.ledger.origin:e).join('');
   const config=JSON.stringify([keys,ledgerTag,releaseModel.ledger.origin,edgeDisplay.recovery,pin])
     .replaceAll('<','\\u003c');
   return new Response(bootstrapMarkup.replace('BOOTSTRAP_CONFIG',()=>config),{headers:{
     ...headers,'content-type':page['content-type'],
     'content-security-policy':policy+"; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
 }catch{
   return new Response('Prism 1.52.1 direct activation unavailable. Verify the current signed release and publisher.',{status:409,headers});
 }
}

// Installed in the first-party review page only. All statements stay local
// until an operator intentionally clicks the corresponding approval.
function bootstrapBrowser([keys,tag,origin,{package:p,custody:c,statement:s,submission:q},pin]){
 const by=id=>document.getElementById(id),button=by('anchorBtn'),activate=by('activateBtn'),file=by('pkgFile');
 const utf=s=>new TextEncoder().encode(s);
 const log=(text,ok=false)=>{by('out').className=ok?'ok':'err';by('out').textContent=text};
 const require=value=>{if(!value)throw Error('Verification failed')};
 ORIGINAL_HELPERS();
 const hash=async bytes=>hex(await crypto.subtle.digest(s.digest,bytes));
 const lock='uor.sessionLocked.v1';
 let db,keyid,plan,busy=false,confirmed=false,invalid=false;
 function stop(){
   invalid=true;
   file.disabled=button.disabled=activate.disabled=true;
   db?.close();
   log('Account locked, unavailable or changed. Reopen this page with the selected authorized account.');
 }
 function unlocked(){
   try{require(!invalid&&localStorage.getItem(lock)!=='1')}catch{stop();throw Error('Account unavailable')}
 }
 addEventListener('storage',e=>{if(e.key===null||e.key===lock&&e.newValue==='1')stop()});
 addEventListener('pagehide',stop);
 const read=req=>new Promise((resolve,reject)=>{
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>reject(Error('Account unavailable'));
 });
 async function selected(){
   try{
     unlocked();
     const store=db.transaction(c.store,'readonly').objectStore(c.store);
     const id=await read(store.get('active-key-id'));
     require(typeof id==='string'&&/^[\w-]{43}$/.test(id)&&keys.includes(id)&&(!keyid||id===keyid));
     const current=await read(store.get('vault:'+id));
     unlocked();
     require(current?.[c.identity]===id&&current[c.pair]?.privateKey?.type==='private');
     keyid=id;
     return current;
   }catch{stop();throw Error('Selected publisher account unavailable')}
 }
 async function gate(){
   await selected();
   const response=await fetch(pin.route+'&check=1',{cache:'no-store',redirect:'error',credentials:'omit'});
   require(response.ok);
   const current=await response.json();
   require(current.parentSha256===pin.parentSha256&&current.packageSha256===pin.packageSha256&&
     current.ledgerTag===tag&&current.keys.includes(keyid));
   await selected();
 }
 async function start(){
   try{
     require(window===window.top&&location.pathname+location.search===pin.route);
     unlocked();
     const opening=indexedDB.open(c.database,c.version);
     opening.onupgradeneeded=()=>opening.transaction.abort();
     db=await read(opening);
     db.onversionchange=stop;
     await selected();
     by('bk').textContent=keyid.slice(0,10)+'…'+keyid.slice(-6);
     file.disabled=false;
     log('Choose the reviewed 1.52.1 statement file.',true);
   }catch{stop()}
 }
 file.addEventListener('change',async()=>{
   if(busy||invalid||confirmed)return;
   plan=null;
   button.disabled=true;
   file.disabled=true;
   const chosen=file.files[0];
   try{
     require(chosen?.size===pin.packageBytes);
     const raw=await chosen.arrayBuffer();
     require(await hash(raw)===pin.packageSha256);
     const pkg=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
     require(pkg.version==='1.52.1'&&pkg.distributionSha256===pin.bundle&&pkg[p.tag]===tag&&
       pkg.chunkStatements.length===pin.files&&pkg[p.type]==='application/vnd.in-toto+json');
     const head=check(pkg,pkg[p.type]);
     const statement=JSON.parse(new TextDecoder().decode(head.bytes));
     require(statement.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&
       statement.predicate.version==='1.52.1'&&statement.predicate.kernelSha256===pin.nextKernel);
     const files=pkg.chunkStatements.map(item=>check(item,pkg[p.type]));
     await selected();
     require(file.files[0]===chosen);
     plan={chosen,files,head,receipts:[]};
     button.disabled=false;
     log('Verified '+files.length+' file statements. File approval does not activate the release.',true);
   }catch{if(!invalid)log('Use the exact verified 1.52.1 package. This file was not accepted.')}
   finally{if(!invalid)file.disabled=false}
 });
 async function verifyReceipt(response,content){
   require(q.accepted.includes(response.status));
   let id,row;
   if(response.status===409){
     const text=(response.headers.get('location')||'')+' '+await response.text();
     id=text.match(/\b(?:[a-f0-9]{80}|[a-f0-9]{64})\b/i)?.[0];
     require(id);
     const entry=await fetch(origin+q.path+'/'+id,{cache:'no-store',redirect:'error',credentials:'omit'});
     require(entry.ok);
     row=(await entry.json())[id];
   }else{
     const entries=Object.entries(await response.json());
     require(entries.length===1);
     [id,row]=entries[0];
   }
   require(/^(?:[a-f0-9]{64}|[a-f0-9]{80})$/.test(id));
   const item={id,index:row.logIndex,sig:content.envelope.signatures[0],hash:content.payloadHash.value};
   verifyEntry(row,item,atob(content.envelope.payload),false);
   return item;
 }
 function verifyEntry(row,item,payload,retrieved){
   require(Number.isSafeInteger(row.logIndex)&&row.logIndex>=0&&row.logIndex===item.index);
   const got=JSON.parse(atob(row.body)).spec.content;
   const sig=got.envelope.signatures[0];
   require(got.envelope.payloadType==='application/vnd.in-toto+json'&&
     got.envelope.signatures.length===1&&sig.sig===item.sig.sig&&sig.keyid===keyid&&sig.publicKey===item.sig.publicKey&&
     got.payloadHash?.algorithm==='sha256'&&got.payloadHash.value===item.hash);
   if(retrieved||row.attestation)require(row.attestation?.data===payload);
 }
 async function readback(){
   const {receipts,files}=plan;
   require(receipts.length===files.length&&new Set(receipts.map(x=>x.id)).size===files.length);
   for(let i=0;i<receipts.length;i+=10){
     await selected();
     const batch=receipts.slice(i,i+10);
     const response=await fetch(origin+q.path+'/retrieve',{method:q.method,redirect:q.redirect,credentials:'omit',
       headers:{'content-type':q.media},body:JSON.stringify({entryUUIDs:batch.map(x=>x.id)})});
     require(response.ok);
     const rows=await response.json();
     require(Array.isArray(rows)&&rows.length===batch.length);
     for(const [n,item] of batch.entries()){
       const row=rows.find(entry=>Object.hasOwn(entry,item.id));
       require(row);
       verifyEntry(row[item.id],item,files[i+n].body,true);
     }
   }
   await selected();
 }
 async function visibility(){
   try{
     const response=await fetch(pin.route+'&verify=1',{cache:'no-store',redirect:'error',credentials:'omit'});
     const state=await response.json();
     if(response.ok&&state.signed&&state.active)return 'The signed release is active.';
     if(response.ok&&state.signed)return 'The signed head is visible. The active kernel is refreshing.';
   }catch{}
   return 'Verify the active release in Prism.';
 }
 async function approve(event,isHead){
   if(!event.isTrusted||busy||invalid||!plan||confirmed!==isHead||
      (isHead?activate:button).disabled)return;
   busy=true;
   button.disabled=activate.disabled=file.disabled=true;
   let count=isHead?0:plan.receipts.length;
   try{
     require(plan.chosen===file.files[0]);
     if(isHead)await readback();
     await gate();
     const raw=atob(keyid.replaceAll('-','+').replaceAll('_','/')+'=');
     require(raw.length===32&&btoa(raw).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')===keyid);
     const publicKey=await crypto.subtle.importKey('raw',Uint8Array.from(raw,ch=>ch.charCodeAt(0)),s.signature,false,['verify']);
     // Ed25519 SubjectPublicKeyInfo prefix and the selected public identifier.
     const spki='MCowBQYDK2VwAyEA'+btoa(raw);
     const pem='-----BEGIN PUBLIC KEY-----\n'+spki.match(/.{1,64}/g).join('\n')+'\n-----END PUBLIC KEY-----\n';
     for(const {type,body,bytes,pae} of isHead?[plan.head]:plan.files.slice(count)){
       const privateKey=(await selected())[c.pair].privateKey;
       unlocked();
       ORIGINAL_SIGNATURE();
       await selected();
       unlocked();
       const response=await fetch(origin+q.path,{method:q.method,redirect:q.redirect,credentials:'omit',
         headers:{'content-type':q.media},body:JSON.stringify({apiVersion:q.version,kind:q.kind,spec:{content}})});
       const item=await verifyReceipt(response,content);
       if(!isHead)plan.receipts.push(item);
       await selected();
       count++;
       if(!isHead)log('Confirmed '+count+' of '+pin.files+' file statements.',true);
     }
     if(isHead){
       log('1.52.1 activation submitted. '+await visibility(),true);
       plan=null;
       db.close();
     }else{
       await readback();
       confirmed=true;
       activate.disabled=false;
       log(count+' file statements confirmed. Review the activating head and approve it separately.',true);
     }
   }catch{
     if(!invalid){
       if(!isHead){
         button.disabled=false;
         button.textContent='Retry file verification and publish remaining files';
       }
       log('Stopped after '+count+' confirmed statements in this step. Check the current release and receipts before retrying.');
     }
   }finally{busy=false}
 }
 button.addEventListener('click',e=>approve(e,false));
 activate.addEventListener('click',e=>approve(e,true));
 start();
}

function once(text,from,to){
 const at=text.indexOf(from);
 if(at<0||at!==text.lastIndexOf(from))throw Error('Unexpected release translator layout');
 return text.replace(from,()=>to);
}
export function assembleBootstrapHost(shim){
 if(typeof shim!=='string'||sha(shim)!==shimDigest)throw Error('Unexpected 1.52.1 translator');
 const browser=shim.slice(shim.indexOf('function renderBootstrapAnchorHtml('),shim.indexOf('async function serveEntry('));
 const helpers=browser.slice(browser.indexOf('function encode(bytes)'),browser.indexOf('function enabled()'));
 const signature=browser.slice(browser.indexOf('const signature=await crypto.subtle.sign('),browser.indexOf('current();const response=await fetch(origin+q.path'));
 if(!helpers.includes('function check(')||!signature.includes('const content=')||signature.includes('exportKey'))
   throw Error('Missing original publisher statement implementation');
 const script=once(once(bootstrapBrowser.toString(),'ORIGINAL_HELPERS();',helpers),'ORIGINAL_SIGNATURE();',signature);
 const markup=`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Prism · Activate 1.52.1</title>
<style>body{font:16px/1.5 system-ui;margin:4rem auto;padding:0 1.5rem;max-width:48rem;color:#1a2532}
small{color:#475569}code{overflow-wrap:anywhere}button,input{font:inherit}button{padding:.6rem .95rem;background:#1748ad;color:white;border:0;border-radius:.4rem}button:disabled{background:#e6eaf0;color:#566175}section{border-top:1px solid #ccd3dc;margin-top:1.5rem;padding:1rem 0}#out{padding:1rem}.ok{background:#e8f6ee}.err{background:#fff1e9;color:#902800}</style></head><body>
<main><small>Prism Console · uor://uor.foundation</small><h1>Activate Prism 1.52.1</h1>
<p>The signed parent is 1.52.0. Direct bootstrap publishes outside SCM. It does not update the SCM revision or record a proposal, review or promotion.</p>
<p>Selected publisher key <code id="bk">Checking…</code></p>
<section><h2>1. Check the release</h2><p>Statement file SHA-256<br><code>${pin.packageSha256}</code></p>
<label>Choose edge-kernel-rekor-statement.json<br><input type="file" id="pkgFile" accept=".json,application/json" disabled></label></section>
<section><h2>2. Publish files</h2><p>This signs and publishes 233 file statements to the public ledger. The current kernel stays active.</p>
<button type="button" id="anchorBtn" disabled>Sign and publish files</button></section>
<p id="out" role="status" aria-live="polite"></p>
<section><h2>3. Activate the kernel</h2><p>Kernel SHA-256<br><code>${pin.nextKernel}</code></p>
<button type="button" id="activateBtn" disabled>Sign and activate 1.52.1</button></section></main>
<script>(${script})(BOOTSTRAP_CONFIG);</script></body></html>`;
 const entry='async function serveEntry(n,r){';
 const support='const pin='+JSON.stringify(pin)+',bootstrapMarkup='+JSON.stringify(markup)+';\n'+releaseGate.toString()+'\n';
 const dispatch=`if(!installation&&n.method==='GET'){
 const url=new URL(n.url);
 if(url.origin===ISSUER.discovery.issuer&&(url.pathname+url.search===pin.route||
    url.pathname+url.search===pin.route+'&check=1'||url.pathname+url.search===pin.route+'&verify=1'))return releaseGate(url);
 }`;
 const source=once(shim,'function resolveDnsAuthority(b){const g=DNS_CACHE.get(b);',
   'function resolveDnsAuthority(b,fresh=false){const g=!fresh&&DNS_CACHE.get(b);');
 return once(source,entry,support+entry+dispatch);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv.length!==4)throw Error('Expected final-bundle.json and new module file');
 const bundle=readFileSync(process.argv[2]);
 if(sha(bundle)!==pin.bundle)throw Error('Unreviewed final bundle');
 const source=assembleBootstrapHost(JSON.parse(bundle).assets['/artifacts/edge-translator-shim.js'].bodyText);
 writeFileSync(process.argv[3],source,{flag:'wx',mode:0o600});
 console.log(sha(source)+'  '+process.argv[3]);
}
