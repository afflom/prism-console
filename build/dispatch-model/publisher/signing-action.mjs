// Reviewed signing for one detached release, inside #scm of the 1.51.0 page.
// Runs in the maintainer's own browser with the key the page already holds.
// It calls the receiver's existing actions in the reviewed order and signs
// only statements that match the plan. It has no other route to the key.
const namespace='uor://uor/containers',mediaType='application/vnd.in-toto+json';
const rekor='https://rekor.sigstore.dev/api/v1/';
const encoder=new TextEncoder(),decoder=new TextDecoder();

export class Stop extends Error{}
const need=(ok,reason)=>{if(!ok)throw new Stop(reason)};
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const digest=async x=>hex(await crypto.subtle.digest('SHA-256',typeof x==='string'?encoder.encode(x):x));
const unbase64=text=>Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const base64=bytes=>{let s='';for(const b of new Uint8Array(bytes))s+=String.fromCharCode(b);return btoa(s)};
const base64url=bytes=>base64(bytes).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
// The same lexical object order as verifier/canonical.mjs.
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
const sleep=ms=>new Promise(done=>setTimeout(done,ms));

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

export function connect({origin,custody,fetch:send,pause=sleep}){
 const {publicKeyRaw,privateKey}=custody;
 need(privateKey?.extractable===false&&privateKey.algorithm?.name==='Ed25519','The device key must be non-extractable');
 const sign=async bytes=>new Uint8Array(await crypto.subtle.sign('Ed25519',privateKey,bytes));
 async function gql(query,variables={}){
   const claim='uor1.'+base64url(encoder.encode(JSON.stringify({publicKeyRaw,iat:Math.floor(Date.now()/1000)})));
   const authorization='Bearer '+claim+'.'+base64url(await sign(encoder.encode(claim)));
   const response=await send(origin+'/mcp',{method:'POST',credentials:'omit',headers:{'content-type':'application/json',authorization},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}})});
   const reply=await response.json(),result=reply.result?.structuredContent;
   const error=reply.error?.message??result?.errors?.[0]?.message;
   if(error||!response.ok||!result?.data)throw Error(error??'Publisher returned HTTP '+response.status);
   return result.data;
 }
 async function ledger(path,body){
   for(let attempt=1;;attempt++){
     const response=await send(rekor+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).catch(()=>null);
     if(response?.ok)return response.json();
     if(attempt===5)throw Error('The public ledger is unavailable');
     await pause(500*2**attempt);
   }
 }
 return {publicKeyRaw,sign,gql,pause,
   find:hash=>ledger('index/retrieve',{hash:'sha256:'+hash}),
   async read(entryUUIDs){return (await ledger('log/entries/retrieve',{entryUUIDs})).flatMap(x=>Object.entries(x))}};
}

// The statement of a ledger entry, if one of these keys signed it.
async function opened(entry,keys){
 if(!entry?.attestation?.data)return null;
 const payload=unbase64(entry.attestation.data);
 const item=JSON.parse(decoder.decode(unbase64(entry.body))).spec?.content?.envelope?.signatures?.[0];
 if(!item?.publicKey||!item.sig)return null;
 const pem=decoder.decode(unbase64(item.publicKey)).replace(/-----[^-]+-----|\s/g,'');
 const raw=unbase64(pem).slice(-32);
 if(!keys.includes(base64url(raw)))return null;
 const first=unbase64(item.sig),signature=first.length===64?first:unbase64(decoder.decode(first));
 const key=await crypto.subtle.importKey('raw',raw,'Ed25519',false,['verify']);
 return await crypto.subtle.verify('Ed25519',key,signature,pae(payload))?JSON.parse(decoder.decode(payload)):null;
}

export function openSigner(plan,link,progress=()=>{}){
 need(plan?.type==='prism.release-signing-plan.v1','Unknown signing plan');
 const groups=plan.groups,release=groups.at(-1),files=groups.slice(0,-1);
 const head=release.records.at(-1),all=groups.flatMap(g=>g.records);
 need(release.kind==='release'&&files.every(g=>g.kind==='files')&&head.head===true&&
   all.filter(r=>r.head).length===1&&new Set(all.map(r=>r.artifactUuid)).size===all.length,'Malformed signing plan');
 need(plan.signers.includes(link.publicKeyRaw),'This key cannot activate a release');
 const checked=new Set();
 let active=new Set(),uri;

 async function isActive(record){
   if(active.has(record.artifactUuid))return true;
   const ids=[...await link.find(record.tagSha256)].reverse();
   for(let i=0;i<ids.length;i+=10){
     for(const [,entry] of await link.read(ids.slice(i,i+10))){
       const statement=await opened(entry,plan.signers);
       if(statement&&await digest(canonical(statement))===record.statementSha256){
         active.add(record.artifactUuid);
         return true;
       }
     }
   }
   return false;
 }
 async function missing(records){
   const result=[];
   for(let i=0;i<records.length;i+=4){
     const part=records.slice(i,i+4),found=await Promise.all(part.map(isActive));
     result.push(...part.filter((_,j)=>!found[j]));
     progress('Reading signed records',i+part.length,records.length);
   }
   return result;
 }
 // Match the queue to the plan. Anything unexpected stops the run.
 async function queue(){
   if(!uri){
     const {whoAmI:me}=await link.gql('{ whoAmI }');
     need(me?.authenticated===true&&me.role==='maintainer','Sign in as a maintainer');
     uri=me.uri;
   }
   const {workspace,releaseProposals:list}=await link.gql('{ workspace { version revision } releaseProposals }');
   const proposals=[];
   for(const group of groups){
     const [p,...more]=list.filter(x=>x.releaseKappa===group.releaseKappa);
     need(!more.length,'The same group was submitted twice');
     proposals.push(p);
     if(!p)continue;
     need(p.expectedRevision===plan.parent.revision&&p.candidateRevision===plan.revision&&p.targetVersion===plan.version,'Changed group');
     need(p.proposerUri&&p.proposerUri!==uri,'The proposer cannot also approve');
     if(!checked.has(p.candidateUuid)){
       const [[id,entry]=[]]=await link.read([p.candidateUuid]);
       need(id===p.candidateUuid&&entry.attestation?.data&&
         await digest(unbase64(entry.attestation.data))===group.payloadSha256,'Changed group');
       checked.add(id);
     }
     if(group!==release)need(!p.approvals?.length&&['ready_to_sign','superseded'].includes(p.status),'A file group was approved or promoted');
   }
   const main=proposals.at(-1),promoted=main?.status==='promoted',live=promoted?plan:plan.parent;
   need(workspace.version===live.version&&workspace.revision===live.revision,'Stale parent');
   need(!main||['ready_to_sign','approved_ready_to_promote','promoted'].includes(main.status),'The release proposal was superseded');
   need(!list.some(p=>p!==main&&p.status==='approved_ready_to_promote'),'Another approved proposal is waiting');
   return {proposals,main,promoted};
 }
 async function review({fresh=false}={}){
   if(fresh)active=new Set();
   const {proposals,main,promoted}=await queue(),counts=[];
   let next;
   for(const [i,group] of groups.entries()){
     const wanted=group.records.filter(r=>r!==head),left=await missing(wanted);
     counts.push({kind:group.kind,submitted:!!proposals[i],status:proposals[i]?.status,signed:wanted.length-left.length,records:wanted.length});
     if(left.length)next??={index:i,left,proposal:proposals[i]};
   }
   const served=await isActive(head);
   need(promoted||!served,'The new version was switched on before its approval');
   need(!promoted||!next,'The release was promoted with file records missing');
   const stage=promoted?(served?'done':'head'):next?(next.proposal?'files':'wait'):
     main?(main.status==='approved_ready_to_promote'?'promote':'approve'):'wait';
   return {stage,counts,next,main,waitingFor:stage==='wait'?(next?.index??groups.length-1):undefined};
 }
 async function envelope(prepared,check){
   need(prepared?.payloadType===mediaType,'Unexpected signing request');
   const payload=unbase64(prepared.payloadBase64),text=decoder.decode(payload),statement=JSON.parse(text);
   need(JSON.stringify(statement)===text,'Ambiguous signing request');
   need(await check(statement),'The publisher asked for a different signature');
   const input=pae(payload);
   need(base64(input)===prepared.paeBase64,'The publisher asked for a different signature');
   return {payloadType:mediaType,payloadBase64:prepared.payloadBase64,publicKeyRaw:link.publicKeyRaw,signatureBase64:base64(await link.sign(input))};
 }
 async function activate(p,record){
   const u=record.artifactUuid;
   const {prepareArtifactCountersignStatement:prepared}=await link.gql(
     'mutation($p:String!,$u:String!){prepareArtifactCountersignStatement(proposal:$p,artifactUuid:$u)}',{p,u});
   const d=await envelope(prepared,async s=>await digest(canonical(s))===record.statementSha256);
   const {countersignReleaseArtifact:done}=await link.gql(
     'mutation($p:String!,$u:String!,$d:JSON!){countersignReleaseArtifact(proposal:$p,artifactUuid:$u,dsseEnvelope:$d)}',{p,u,d});
   need(done?.countersigned===true&&done.artifactUuid===u,'The publisher did not record the signature');
 }
 async function readBack(records){
   for(let attempt=0;attempt<6;attempt++){
     if(attempt)await link.pause(1000*2**attempt);
     const left=await missing(records);
     if(!left.length)return;
   }
   throw Error('Signed records are not visible on the ledger yet. Check again before continuing');
 }
 // Rebuilt from the plan, not copied from what the publisher offers.
 async function decision(kind,uuid){
   const common={candidateUuid:uuid,releaseKappa:release.releaseKappa,targetVersion:plan.version};
   const predicate=kind==='approval'?{type:'uor.release.approval.v1',...common,candidateRevision:plan.revision,decision:'approved'}:
     {type:'uor.channel.promotion.v1',...common,channel:'stable',predecessorRevision:plan.parent.revision,targetRevision:plan.revision};
   return canonical({_type:'https://in-toto.io/Statement/v1',predicate,
     predicateType:'https://uor.foundation/predicates/'+(kind==='approval'?'release-approval':'channel-promotion')+'/v1',
     subject:[{name:namespace,digest:{sha256:await digest(namespace+'#pure-kappa-ledger-v1')}},
       {name:namespace+'/'+kind+'/'+uuid,digest:{sha256:await digest(canonical(predicate))}}]});
 }
 return {
   plan,review,
   codes:{files:plan.bundleSha256.slice(0,12),release:release.releaseKappa.slice(7,19)},
   // Records that no version uses until the head is signed.
   async signFiles(code){
     need(code===this.codes.files,'Confirm the file digest first');
     const state=await review();
     need(state.stage==='files','There are no file records to sign now');
     const {left,proposal}=state.next;
     for(const [i,record] of left.entries()){
       if(i%10===0)await queue();
       await activate(proposal.candidateUuid,record);
       progress('Signing file records',i+1,left.length);
     }
     await readBack(left);
     return review();
   },
   // Approve, promote and switch without a pause between them.
   async release(code){
     need(code===this.codes.release,'Confirm the release digest first');
     let state=await review({fresh:true});
     need(['approve','promote','head'].includes(state.stage),'The release is not ready');
     // One proposal from here to the end, whatever else the queue offers.
     const p=state.main.candidateUuid;
     const same=async()=>{const now=await queue();need(now.main?.candidateUuid===p,'The release proposal changed');return now};
     if(state.stage==='approve'){
       progress('Approving',0,3);
       const {prepareReleaseApprovalStatement:prepared}=await link.gql('mutation($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',{p});
       const expected=await decision('approval',p);
       const d=await envelope(prepared,s=>canonical(s)===expected);
       await same();
       await link.gql('mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',{p,d});
       state={stage:'promote'};
     }
     if(state.stage==='promote'){
       progress('Promoting',1,3);
       const {main}=await same();
       need(main?.status==='approved_ready_to_promote','The release needs another approval');
       const {preparePromotionStatement:prepared}=await link.gql('mutation($p:String!){preparePromotionStatement(proposal:$p)}',{p});
       const expected=await decision('promotion',p);
       const d=await envelope(prepared,s=>canonical(s)===expected);
       const {deployApprovedRelease:done}=await link.gql('mutation($p:String!,$d:JSON!){deployApprovedRelease(proposal:$p,dsseEnvelope:$d)}',{p,d});
       need(done?.promoted===true,'The publisher did not promote the release');
     }
     progress('Switching to the new version',2,3);
     need((await same()).promoted,'The release was not promoted');
     await activate(p,head);
     await readBack([head]);
     return review();
   }
 };
}

// The page's own buttons sign the head early and promote file groups, so
// they stay off while this plan is open.
export function mount(document,signer,locks){
 const {plan,codes}=signer,panel=document.getElementById('prism-viewport-scm');
 need(panel&&!document.getElementById('release-signing'),'Unsupported page');
 document.addEventListener('click',event=>{
   if(!event.target?.closest?.('[data-uor-opm^="SignAndPromoteRelease"],#testnet-ratchet-btn'))return;
   event.preventDefault();
   event.stopImmediatePropagation();
   say('That button is off while this release is being signed. Use the steps in this card.');
 },true);
 const make=(tag,text,cls)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node};
 const card=make('div',null,'card'),status=make('p','Checking the release...','muted'),facts=make('ul'),steps=make('ol');
 card.id='release-signing';
 status.setAttribute('role','status');
 const say=text=>{status.textContent=text};
 const count=plan.groups.reduce((n,g)=>n+g.records.length,0);
 for(const [name,value] of [['Version',plan.parent.version+' to '+plan.version],['File SHA-256',plan.bundleSha256],
   ['Release',plan.groups.at(-1).releaseKappa],['Replaces revision',plan.parent.revision],['New revision',plan.revision],
   ['Summary',plan.summary],['Records to sign',String(count)]])facts.append(make('li',name+': '+value));
 const input=make('input',null,'field-input'),label=make('label'),button=make('button',null,'btn-primary'),refresh=make('button','Check again');
 input.id='release-signing-code';
 input.autocomplete='off';
 label.htmlFor=input.id;
 button.type=refresh.type='button';
 const row=make('div',null,'row-wrap');
 row.append(label,input,button,refresh);
 card.append(make('h3','Sign Prism '+plan.version),make('p','Compare these values with the independent review before you sign.','muted'),facts,steps,row,status);
 panel.append(card);
 let action,busy=false;
 function show({stage,counts,waitingFor}){
   steps.replaceChildren(...counts.map((g,i)=>make('li',(g.kind==='files'?'File group '+(i+1):'Release files')+': '+
     (g.submitted?g.signed+' of '+g.records+' signed':'not submitted yet'))));
   const files=stage==='files',ready=['approve','promote','head'].includes(stage);
   action=files?'signFiles':ready?'release':undefined;
   for(const node of [label,input,button])node.hidden=!action;
   input.value='';
   label.textContent=files?'Type the first 12 characters of the file SHA-256':'Type the first 12 characters after blake3: of the release';
   button.textContent=files?'Sign file records':stage==='approve'?'Approve and switch to '+plan.version:'Finish switching to '+plan.version;
   say(stage==='done'?'Prism '+plan.version+' is approved, promoted and switched on.':
     stage==='wait'?'Waiting for the operator to submit group '+(waitingFor+1)+' of '+counts.length+'.':
     files?'These records change nothing until the release is approved.':
     'All file records are signed and read back. This step makes the new version live. Keep this page open until it finishes.');
 }
 async function run(work){
   if(busy)return;
   busy=true;
   button.disabled=refresh.disabled=true;
   try{
     await locks.request('prism-release-signing',{ifAvailable:true},async lock=>{
       need(lock,'Signing is open in another tab');
       show(await work());
     });
   }catch(error){
     // Never continue from memory. The next check reads everything again.
     action=undefined;
     for(const node of [label,input,button])node.hidden=true;
     say('Stopped: '+error.message+(error instanceof Stop?'':'. Press Check again to read the current state'));
   }finally{busy=false;button.disabled=refresh.disabled=false}
 }
 const check=()=>run(()=>signer.review({fresh:true}));
 refresh.addEventListener('click',check);
 button.addEventListener('click',()=>{const name=action,code=input.value.trim();if(name)return run(()=>signer[name](code))});
 return {check,progress:(text,done,total)=>say(text+' '+done+' of '+total)};
}

async function boot(){
 const parts=new URL(import.meta.url).pathname.split('/'),origin=location.origin;
 let view;
 try{
   const bytes=await (await fetch(new URL('plan.json',import.meta.url),{cache:'no-store'})).arrayBuffer();
   need(await digest(bytes)===parts.at(-2),'The signing plan changed');
   const plan=JSON.parse(decoder.decode(bytes));
   const link=connect({origin,custody:await openCustody(indexedDB),fetch:(...a)=>fetch(...a)});
   view=mount(document,openSigner(plan,link,(...a)=>view?.progress(...a)),navigator.locks);
   await view.check();
 }catch(error){
   const note=document.createElement('p');
   note.setAttribute('role','status');
   note.textContent='Release signing is unavailable: '+error.message;
   document.getElementById('prism-viewport-scm')?.append(note);
 }
}
if(globalThis.document&&import.meta.url.startsWith('https:'))boot();
