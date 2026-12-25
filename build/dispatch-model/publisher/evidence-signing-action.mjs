// Reviewed browser evidence-signing action inside #scm of the pinned 1.51.0 page.
// Zero imports so it can be served standalone with SRI integrity alongside the
// public-commitment plan.json only. Private statement.json and optional
// request.pae are NEVER served by the route: the active maintainer selects them
// locally in-browser, where full 64-hex SHA-256 digests are verified before
// signing exact binary DSSEv1 request.pae with nonexportable Ed25519 custody.
// Contains no generic GraphQL caller, no mutations, no Rekor client, and no
// release approval, promotion, or publication path.
const mediaType='application/vnd.in-toto+json';
const evidencePredicateType='https://uor.foundation/predicates/prism-evidence-review/v1';
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});

export class Stop extends Error{}
const need=(ok,reason)=>{if(!ok)throw new Stop(reason)};
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const digest=async x=>hex(await crypto.subtle.digest('SHA-256',typeof x==='string'?encoder.encode(x):x));
const base64=bytes=>{let s='';for(const b of new Uint8Array(bytes))s+=String.fromCharCode(b);return btoa(s)};
const base64url=bytes=>base64(bytes).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const isHex64=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const isKeyRaw=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);

// Same lexical object order as verifier/canonical.mjs.
function canonical(value){
  if(value===null||typeof value!=='object')return JSON.stringify(value);
  if(Array.isArray(value))return '['+value.map(x=>canonical(x)??'null').join(',')+']';
  return '{'+Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
}

function pae(payload){
  const head=encoder.encode('DSSEv1 '+mediaType.length+' '+mediaType+' '+payload.length+' ');
  const all=new Uint8Array(head.length+payload.length);
  all.set(head);
  all.set(payload,head.length);
  return all;
}

// Only the page's stored key, and only while it cannot be exported.
export async function openCustody(indexedDB){
  const wait=request=>new Promise((done,fail)=>{request.onsuccess=()=>done(request.result);request.onerror=()=>fail(request.error)});
  const opening=indexedDB.open('uor-identity-custody-v1',1);
  opening.onupgradeneeded=()=>opening.transaction.abort();
  const db=await wait(opening).catch(()=>null);
  need(db,'No device key. Sign in on this page first');
  try{
    const get=name=>wait(db.transaction('keys','readonly').objectStore('keys').get(name));
    const id=await get('active-key-id');
    const record=id&&(await get('vault:'+id));
    need(id&&record?.publicKeyRaw===id,'No device key. Sign in on this page first');
    return {publicKeyRaw:id,privateKey:record.keyPair?.privateKey};
  }finally{db.close()}
}

export function connect({origin,custody,fetch:send}){
  const {publicKeyRaw,privateKey}=custody??{};
  need(isKeyRaw(publicKeyRaw),'Invalid device key identifier');
  need(privateKey?.extractable===false&&privateKey.algorithm?.name==='Ed25519','The device key must be non-extractable');
  const sign=async bytes=>new Uint8Array(await crypto.subtle.sign('Ed25519',privateKey,bytes));
  async function whoAmI(){
    const claim='uor1.'+base64url(encoder.encode(JSON.stringify({publicKeyRaw,iat:Math.floor(Date.now()/1000)})));
    const authorization='Bearer '+claim+'.'+base64url(await sign(encoder.encode(claim)));
    const response=await send(origin+'/mcp',{
      method:'POST',
      credentials:'omit',
      headers:{'content-type':'application/json',authorization},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:{query:'{ whoAmI }',variables:{}}}}),
    });
    const reply=await response.json(),result=reply.result?.structuredContent;
    const error=reply.error?.message??result?.errors?.[0]?.message;
    if(error||!response.ok||!result?.data)throw Error(error??'Publisher returned HTTP '+response.status);
    return result.data.whoAmI;
  }
  return {publicKeyRaw,sign,whoAmI};
}

function checkPlan(plan){
  need(plan&&typeof plan==='object'&&!Array.isArray(plan),'Missing evidence signing plan');
  need(plan.type==='prism.evidence-signing-plan.v1','Unexpected evidence signing plan');
  need(plan.payloadType===mediaType,'Unexpected plan payloadType');
  need(plan.predicateType===evidencePredicateType,'Unexpected plan predicateType');
  need(isKeyRaw(plan.publicKeyRaw),'Invalid plan reviewer key');
  need(typeof plan.reviewer==='string'&&plan.reviewer.trim().length>0,'Invalid plan reviewer');
  need(typeof plan.publisher==='string'&&plan.publisher.trim().length>0,'Invalid plan publisher');
  need(typeof plan.reviewSubjectBlake3==='string'&&plan.reviewSubjectBlake3.trim().length>0,'Invalid plan reviewSubjectBlake3');
  need(Number.isInteger(plan.statementBytes)&&plan.statementBytes>0,'Invalid plan statementBytes');
  for(const key of ['parentRevision','reviewedBundleSha256','finalBundleSha256','statementSha256','paeSha256']){
    need(isHex64(plan[key]),'Invalid plan digest: '+key);
  }
}

export function openEvidenceSigner(plan,link){
  checkPlan(plan);
  need(link&&typeof link.sign==='function'&&typeof link.whoAmI==='function','Invalid signer link');
  const code=plan.statementSha256.slice(0,12);

  async function verifyStatement(statementInput,paeInput){
    need(statementInput!=null,'Select the reviewed local statement.json file first');
    const statementBytes=statementInput instanceof Uint8Array?statementInput.slice():new Uint8Array(statementInput);
    need(statementBytes.length>0,'Select the reviewed local statement.json file first');
    need(statementBytes.length===plan.statementBytes,'Evidence statement size changed');
    need(await digest(statementBytes)===plan.statementSha256,'Evidence statement digest changed');
    let text,statement;
    try{
      text=decoder.decode(statementBytes);
      statement=JSON.parse(text);
    }catch{
      throw new Stop('Evidence statement is not valid UTF-8 JSON');
    }
    need(canonical(statement)===text,'Evidence statement must be canonical JSON');
    need(statement._type==='https://in-toto.io/Statement/v1','Unexpected statement _type');
    need(statement.predicateType===evidencePredicateType,'Unexpected statement predicateType');
    need(statement.predicate?.scope==='attached-evidence','Evidence statement must cover attached-evidence');
    need(statement.predicate?.publisher===plan.publisher,'Evidence statement publisher mismatch');
    need(statement.predicate?.parentRevision===plan.parentRevision,'Evidence statement parentRevision mismatch');
    need(statement.predicate?.reviewSubjectBlake3===plan.reviewSubjectBlake3,'Evidence statement reviewSubjectBlake3 mismatch');
    need(statement.predicate?.releaseBinding?.reviewer===plan.reviewer,'Evidence statement reviewer mismatch');
    need(Array.isArray(statement.subject),'Evidence statement subject must be an array');
    const subjectDigest=name=>{
      const matches=statement.subject.filter(s=>s?.name===name);
      need(matches.length===1,'Evidence statement must name '+name+' once');
      return matches[0]?.digest?.sha256;
    };
    need(subjectDigest('reviewed-bundle.json')===plan.reviewedBundleSha256,'Reviewed bundle digest mismatch');
    need(subjectDigest('final-bundle.json')===plan.finalBundleSha256,'Final bundle digest mismatch');
    const paeBytes=pae(statementBytes);
    need(await digest(paeBytes)===plan.paeSha256,'DSSEv1 PAE digest changed');
    if(paeInput!=null){
      const suppliedPae=paeInput instanceof Uint8Array?paeInput:new Uint8Array(paeInput);
      need(
        suppliedPae.length===paeBytes.length&&suppliedPae.every((b,i)=>b===paeBytes[i]),
        'Selected request.pae does not match the DSSEv1 PAE of statement.json',
      );
    }
    return {statementBytes,paeBytes};
  }

  async function review(){
    need(link.publicKeyRaw===plan.publicKeyRaw,'Active device key does not match the pinned reviewer');
    const me=await link.whoAmI();
    need(me?.authenticated===true&&me.role==='maintainer'&&me.uri===plan.reviewer,'Sign in as the pinned active maintainer');
    return {
      stage:'ready',
      reviewer:me.uri,
      publicKeyRaw:link.publicKeyRaw,
      statementSha256:plan.statementSha256,
      paeSha256:plan.paeSha256,
    };
  }

  async function signEvidence({statementBytes:statementInput,paeBytes:paeInput,code:entered,confirmed}={}){
    need(confirmed===true,'Confirm that you independently reviewed statement.json and request.pae');
    need(entered===code,'Confirm the statement digest first');
    const {statementBytes,paeBytes}=await verifyStatement(statementInput,paeInput);
    await review();
    const signature=new Uint8Array(await link.sign(paeBytes));
    need(signature.length===64,'Unexpected Ed25519 signature length');
    return {
      payloadType:mediaType,
      publicKeyRaw:link.publicKeyRaw,
      payloadBase64:base64(statementBytes),
      signatureBase64:base64(signature),
    };
  }

  return {plan,codes:{evidence:code},review,verifyStatement,signEvidence};
}

// Keep the page's own release buttons off while an evidence review is open.
export function mount(document,signer,locks,{download}={}){
  const {plan,codes}=signer,panel=document.getElementById('prism-viewport-scm');
  need(panel&&!document.getElementById('evidence-signing'),'Unsupported page');
  const card=document.createElement('section'),title=document.createElement('h2'),
    meta=document.createElement('dl'),status=document.createElement('p'),
    statementLabel=document.createElement('label'),statementInput=document.createElement('input'),
    paeLabel=document.createElement('label'),paeInput=document.createElement('input'),
    checkWrap=document.createElement('label'),confirmBox=document.createElement('input'),
    confirmText=document.createElement('span'),label=document.createElement('label'),
    input=document.createElement('input'),button=document.createElement('button'),
    refresh=document.createElement('button');
  card.id='evidence-signing';
  card.className='card';
  title.textContent='Evidence review signing (private detached envelope)';
  status.setAttribute('role','status');
  const addRow=(k,v)=>{
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=k;
    dd.textContent=v;
    meta.append(dt,dd);
  };
  addRow('Reviewer',plan.reviewer);
  addRow('Parent revision',plan.parentRevision);
  addRow('Reviewed bundle SHA-256',plan.reviewedBundleSha256);
  addRow('Final bundle SHA-256',plan.finalBundleSha256);
  addRow('Statement SHA-256',plan.statementSha256);
  addRow('PAE SHA-256',plan.paeSha256);

  statementLabel.textContent='Select local reviewed statement.json (never uploaded) ';
  statementInput.id='evidence-statement-file';
  statementInput.type='file';
  statementInput.accept='.json,application/json';
  statementLabel.append(statementInput);

  paeLabel.textContent='Optional: select local request.pae to cross-check (never uploaded) ';
  paeInput.id='evidence-pae-file';
  paeInput.type='file';
  paeInput.accept='.pae,application/octet-stream';
  paeLabel.append(paeInput);

  confirmBox.id='evidence-confirm';
  confirmBox.type='checkbox';
  confirmBox.checked=false;
  confirmText.textContent=' I independently reviewed statement.json and request.pae. Signing does not approve or publish a release.';
  checkWrap.append(confirmBox,confirmText);

  label.textContent='Type statement digest prefix '+codes.evidence+' to sign ';
  input.id='evidence-code';
  input.autocomplete='off';
  label.append(input);

  button.id='evidence-sign-btn';
  button.type='button';
  button.className='btn-primary';
  button.textContent='Sign and download private envelope';

  refresh.type='button';
  refresh.textContent='Check again';

  card.append(title,meta,status,statementLabel,paeLabel,checkWrap,label,button,refresh);
  panel.prepend(card);

  const say=text=>{status.textContent=text};
  document.addEventListener('click',event=>{
    if(!event.target?.closest?.('[data-uor-opm^="SignAndPromoteRelease"],#testnet-ratchet-btn'))return;
    event.preventDefault();
    event.stopImmediatePropagation();
    say('That button is off while evidence review signing is open.');
  },true);

  let busy=false,ready=false;
  const setControls=enabled=>{
    for(const node of [statementLabel,statementInput,paeLabel,paeInput,confirmBox,checkWrap,label,input,button]){
      node.hidden=!enabled;
    }
  };
  setControls(false);

  const emitDownload=envelope=>{
    if(download){download(envelope);return}
    const blob=new Blob([JSON.stringify(envelope,null,2)+'\n'],{type:'application/json'});
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url;
    link.download='evidence-review-envelope.json';
    link.rel='noopener';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),0);
  };

  async function run(work){
    if(busy)return;
    busy=true;
    button.disabled=refresh.disabled=true;
    try{
      await locks.request('prism-evidence-signing',{ifAvailable:true},async lock=>{
        need(lock,'Evidence signing is open in another tab');
        await work();
      });
    }catch(error){
      ready=false;
      setControls(false);
      say('Stopped: '+error.message);
    }finally{
      busy=false;
      button.disabled=refresh.disabled=false;
    }
  }

  const check=()=>run(async()=>{
    await signer.review();
    ready=true;
    statementInput.value='';
    paeInput.value='';
    confirmBox.checked=false;
    input.value='';
    setControls(true);
    say('Ready for private detached evidence review signing. Select local statement.json; no release approval or publication will occur.');
  });

  refresh.addEventListener('click',check);
  button.addEventListener('click',()=>{
    if(!ready)return;
    const statementFile=statementInput.files?.[0]??null;
    const paeFile=paeInput.files?.[0]??null;
    const confirmed=confirmBox.checked===true;
    const entered=input.value.trim();
    return run(async()=>{
      need(statementFile,'Select the reviewed local statement.json file first');
      const statementBytes=new Uint8Array(await statementFile.arrayBuffer());
      const paeBytes=paeFile?new Uint8Array(await paeFile.arrayBuffer()):undefined;
      const envelope=await signer.signEvidence({statementBytes,paeBytes,code:entered,confirmed});
      emitDownload(envelope);
      say('Private evidence review envelope signed and downloaded. No release approval or publication occurred.');
    });
  });

  return {check};
}

async function boot(){
  const parts=new URL(import.meta.url).pathname.split('/'),origin=location.origin;
  try{
    const planBytes=new Uint8Array(await (await fetch(new URL('plan.json',import.meta.url),{cache:'no-store'})).arrayBuffer());
    need(await digest(planBytes)===parts.at(-2),'The evidence signing plan changed');
    const plan=JSON.parse(decoder.decode(planBytes));
    const link=connect({origin,custody:await openCustody(indexedDB),fetch:(...a)=>fetch(...a)});
    const view=mount(document,openEvidenceSigner(plan,link),navigator.locks);
    await view.check();
  }catch(error){
    const note=document.createElement('p');
    note.setAttribute('role','status');
    note.textContent='Evidence signing is unavailable: '+error.message;
    document.getElementById('prism-viewport-scm')?.append(note);
  }
}

if(globalThis.document&&import.meta.url.startsWith('https:'))boot();
