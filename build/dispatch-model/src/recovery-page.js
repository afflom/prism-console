// Installed inline by bootstrap/recovery-page.mjs. Keep DNS and other
// runtime strings in the escaped JSON argument, outside this program.
(function([keys,tag,origin]){
 const by=id=>document.getElementById(id),button=by('anchorBtn'),input=by('pkgText'),file=by('pkgFile'),utf=s=>new TextEncoder().encode(s);
 let record,plan,busy=false,revision=0;
 function log(message,style='err'){by('out').className=style;by('out').textContent=message;}
 function encode(bytes){
  let text='';
  for(const byte of new Uint8Array(bytes))text+=String.fromCharCode(byte);
  return btoa(text);
 }
 function hex(bytes){return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');}
 function check(item,type){
  const {payloadBase64:body,paeBase64,edgeKernelLedgerTag}=item;
  if(edgeKernelLedgerTag!==undefined&&edgeKernelLedgerTag!==tag)throw Error('Ledger tag mismatch');
  if(!body||typeof body!=='string'||!paeBase64||typeof type!=='string'||!type)throw Error('Missing payloadBase64/paeBase64/payloadType');
  const raw=atob(body),head=utf('DSSEv1 '+utf(type).length+' '+type+' '+raw.length+' ');
  const bytes=new Uint8Array(raw.length),pae=new Uint8Array(head.length+raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  pae.set(head);pae.set(bytes,head.length);
  if(btoa(raw)!==body||encode(pae)!==paeBase64)throw Error('Statement bytes do not match package');
  return {type,body,bytes,pae};
 }
 function enabled(){button.disabled=!!(busy||!record||!plan);}
 function parse(text){
  revision++;plan=null;
  try{
   if(!text.trim())return;
   const pkg=JSON.parse(text),type=pkg.payloadType;
   check(pkg,type);
   const {chunkStatements=[],kernelHeadStatement:head,kernelBlobStatement:blob}=pkg;
   if(!Array.isArray(chunkStatements))throw Error('Invalid chunk list');
   const items=chunkStatements.slice();
   if(head&&blob&&!blob.v2ChunkedOnly)items.push(blob);
   items.push(head||pkg);
   const statements=items.map(item=>check(item,item.payloadType??type));
   plan={text,statements};
   log('Checked '+items.length+' statement(s).','ok');
  }catch(e){log('Invalid JSON package: '+e.message);}
  finally{enabled();}
 }
 file.addEventListener('change',async e=>{
  const selected=e.target.files?.[0],id=++revision;
  plan=null;enabled();
  if(!selected||busy)return;
  const text=await selected.text();
  if(id===revision&&!busy)parse(input.value=text);
 });
 input.addEventListener('input',e=>parse(e.target.value));
 try{
  const request=indexedDB.open('uor-identity-custody-v1',1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('keys'))db.createObjectStore('keys');};
  request.onerror=()=>{by('bk').textContent='IndexedDB error';};
  request.onsuccess=()=>{
   const get=request.result.transaction('keys','readonly').objectStore('keys').get('ed25519-keypair');
   get.onerror=()=>{by('bk').textContent='read error';};
   get.onsuccess=()=>{
    const key=get.result,id=key?.publicKeyRaw;
    by('bk').textContent=id||'not found';
    if(id&&Array.isArray(keys)&&keys.includes(id)&&key.keyPair?.privateKey&&key.keyPair.publicKey)record=key;
    by('ks').textContent=record?'Listed publisher key.':'Use a publisher key listed in DNS.';
    enabled();
   };
  };
 }catch(e){by('bk').textContent=e.message;}
 button.addEventListener('click',async()=>{
  if(busy||!plan||!record||plan.text!==input.value)return;
  busy=true;enabled();input.disabled=file.disabled=true;
  const selected=plan,{keyPair:{privateKey,publicKey},publicKeyRaw:keyid}=record;
  try{
   const raw=encode(await crypto.subtle.exportKey('raw',publicKey));
   if(raw!==keyid||!keys.includes(raw))throw Error('Unauthorized publisher key');
   const spki=encode(await crypto.subtle.exportKey('spki',publicKey));
   const pem='-----BEGIN PUBLIC KEY-----\n'+spki.match(/.{1,64}/g).join('\n')+'\n-----END PUBLIC KEY-----\n';
   const hash=async bytes=>hex(await crypto.subtle.digest('SHA-256',bytes));
   function current(){if(plan!==selected||input.value!==selected.text)throw Error('Package changed');}
   let step=0;
   for(const {type,body,bytes,pae} of selected.statements){
    current();
    const signature=await crypto.subtle.sign('Ed25519',privateKey,pae);
    if(!await crypto.subtle.verify('Ed25519',publicKey,signature,pae))throw Error('Key pair mismatch');
    const envelope={payloadType:type,payload:btoa(body),signatures:[{keyid,sig:btoa(encode(signature)),publicKey:btoa(pem)}]};
    const content={envelope,hash:{algorithm:'sha256',value:await hash(utf(JSON.stringify(envelope)))},payloadHash:{algorithm:'sha256',value:await hash(bytes)}};
    current();
    const response=await fetch(origin+'/api/v1/log/entries',{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify({apiVersion:'0.0.2',kind:'intoto',spec:{content}})});
    step++;
    if(![201,409].includes(response.status))throw Error('HTTP '+response.status+' on step '+step);
   }
   log('Anchored '+step+' statement(s).','ok');
   setTimeout(()=>{location.href='/';},1500);
  }catch(e){log('Sign/anchor error: '+e.message);busy=false;enabled();input.disabled=file.disabled=false;}
 });
})
