// The reviewed #scm signing action against the archived 1.51.0 receiver and
// the selected measured parts. Disposable operator, maintainer and ledger only.
// The page is replaced by a small stand-in here. --signing-browser repeats
// the same journey in Chromium.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
import {connect,mount,openCustody,openSigner} from '../publisher/signing-action.mjs';
import {withReleaseSigning} from '../publisher/signing-route.mjs';
import {prepareDetachedGroups} from '../verifier/detached-preparation.mjs';
import {signingPlan} from '../verifier/signing-plan.mjs';
import {reviewDetached} from '../verifier/detached-review.mjs';
import {fixtureMutations} from './parent-cutover.mjs';

const origin='https://prism.uor.foundation',sha=x=>createHash('sha256').update(x).digest('hex');
const decode=x=>JSON.parse(Buffer.from(x,'base64'));

function standIn(){
 const byId=new Map(),capture=[];
 class Element{
   children=[];listeners={};attributes={};textContent='';hidden=false;disabled=false;value='';
   set id(x){this.name=x;byId.set(x,this)}
   get id(){return this.name}
   append(...x){this.children.push(...x)}
   replaceChildren(...x){this.children=x}
   setAttribute(k,v){this.attributes[k]=v}
   addEventListener(k,f){this.listeners[k]=f}
   closest(selector){return this.matches?.(selector)?this:null}
   async click(){
     const event={target:this,stopped:false,preventDefault(){},stopImmediatePropagation(){this.stopped=true}};
     for(const f of capture)f(event);
     if(!event.stopped&&!this.hidden&&!this.disabled)await this.listeners.click?.(event);
     return event;
   }
 }
 const panel=new Element();
 panel.id='prism-viewport-scm';
 return {panel,Element,document:{getElementById:x=>byId.get(x)??null,createElement:()=>new Element(),
   addEventListener(kind,f,first){assert.ok(kind==='click'&&first);capture.push(f)}}};
}

// The page's key store, holding only the given entries.
function keyStore(entries){
 const settle=(request,field,result)=>{queueMicrotask(()=>request[field]());return Object.assign(request,{result})};
 const db={closed:0,close(){this.closed++},transaction:()=>({objectStore:()=>({get:name=>settle({},'onsuccess',entries?.[name])})})};
 return {db,open:()=>settle({},entries?'onsuccess':'onerror',db)};
}

export async function signingAction(raw,{setup,propose,receipt,pair=false}){
 const s=await setup(),{h,request,directory,transport}=s,sends=[];
 try{
   const jwk=h.maintainerJwk(),load=(key,extractable)=>webcrypto.subtle.importKey('jwk',key,'Ed25519',extractable,['sign']);
   assert.equal(jwk.x,h.servingKey);
   const prepared=await prepareDetachedGroups(raw,request,directory,transport,(q,v)=>h.gql(q,v));
   const plan=signingPlan(raw,request,directory,transport,prepared,[h.servingKey]);
   const counts=plan.groups.map(g=>g.records.length);
   if(!pair)assert.deepEqual(counts,[60,60,47,67]);
   const records=plan.groups.flatMap(g=>g.records);
   const expected=[...request.stagedArtifacts.map(r=>r.artifactUuid),...transport.chunkIds];
   assert.equal(new Set(expected).size,expected.length);
   assert.deepEqual(records.map(r=>r.artifactUuid).sort(),expected.slice().sort());
   assert.deepEqual(records.filter(r=>r.head).map(r=>r.artifactUuid),[expected[0]]);
   assert.equal(records.at(-1).artifactUuid,expected[0]);
   console.log('Verified signing groups',counts.join('/'),'and complete inventory',records.length);
   assert.throws(()=>signingPlan(raw,request,directory,transport,prepared,[h.publicKeyRaw]),/not a maintainer/);
   const swapped=structuredClone(prepared);
   [swapped.groups[0],swapped.groups[1]]=[swapped.groups[1],swapped.groups[0]];
   assert.throws(()=>signingPlan(raw,request,directory,transport,swapped,[h.servingKey]),/Group differs/);

   // Requests go to the archived receiver or the in-memory ledger. A test can
   // alter one reply or cut the connection.
   let alter=(q,data)=>data,cut=()=>false,ledgerCut=()=>false;
   const ledger=globalThis.fetch;
   async function send(url,init){
     if(!url.startsWith(origin+'/')){
       if(ledgerCut())throw Error('offline');
       return ledger(url,init);
     }
     const {query,variables}=JSON.parse(init.body).params.arguments;
     if(cut(query,variables))throw Error('Connection lost');
     sends.push(query);
     const response=await h.fetch(new Request(url,{method:init.method,headers:init.headers,body:init.body}));
     const reply=await response.json();
     if(reply.result?.structuredContent?.data)reply.result.structuredContent.data=alter(query,reply.result.structuredContent.data);
     return new Response(JSON.stringify(reply),{status:response.status});
   }
   if(process.argv.includes('--signing-browser')){
     const {signingBrowser}=await import('./signing-browser.mjs');
     const publisher=process.argv.includes('--publisher-switch')
       ?await (await import('./publisher-switch.mjs')).switchReview({origin,plan,s,raw,receipt})
       :undefined;
     const submit=async(...args)=>{
       const result=await propose(...args);
       publisher?.submitted.push(result.p);
       return result;
     };
     await signingBrowser({s,h,plan,propose:submit,origin,publisher});
     // Compare cold resolution to the reviewed bytes before the disposable
     // ledger is closed. A version label alone cannot prove activation.
     const actual=await h.serving('cold browser replay'),doc=JSON.parse(raw);
     assert.equal(actual.source,'resolved');
     assert.equal(actual.kernelSha256,doc.manifest.sha256);
     assert.deepEqual(actual.assets,Object.fromEntries(Object.entries(doc.assets).map(([path,a])=>{
       const bytes=Buffer.from(a.bodyText??a.bodyBase64,a.bodyText===undefined?'base64':'utf8');
       return [path,createHash('sha256').update(bytes).digest('hex')];
     })));
     if(publisher)await publisher.review(actual);
     console.log('Verified',Object.keys(actual.assets).length,'files and kernel for',plan.bundleSha256);
     return;
   }
   const custody={publicKeyRaw:h.servingKey,privateKey:await load(jwk,false)};
   const open=(p=plan,c=custody,progress)=>openSigner(p,connect({origin,custody:c,fetch:send,pause:async()=>{}}),progress);
   const refused=[],writes=()=>h.rekorDb.size;
   async function refuse(name,run,reason){
     const before=writes();
     await assert.rejects(async()=>run(),reason,name);
     assert.equal(writes(),before,name+' wrote to the ledger');
     refused.push(name);
   }
   const edit=(name,change)=>(q,data)=>{if(q.includes(name)){data=structuredClone(data);change(data)}return data};
   const altered=async(name,filter,change,run,reason)=>{
     alter=edit(filter,change);
     try{await refuse(name,run,reason)}finally{alter=(q,d)=>d}
   };
   await refuse('exportable key',async()=>open(plan,{...custody,privateKey:await load(jwk,true)}),/non-extractable/);
   const id=custody.publicKeyRaw,missing=/^Error: No device key\. Sign in on this page first$/;
   for(const [name,entries] of [['no key store',null],['no active key',{}],['no stored key',{'active-key-id':id}],
     ['another stored key',{'active-key-id':id,['vault:'+id]:{publicKeyRaw:h.publicKeyRaw,keyPair:{privateKey:custody.privateKey}}}]]){
     const store=keyStore(entries);
     await refuse(name,()=>openCustody(store),missing);
     assert.equal(store.db.closed,entries?1:0);
   }
   const found=await openCustody(keyStore({'active-key-id':id,['vault:'+id]:{publicKeyRaw:id,keyPair:{privateKey:custody.privateKey}}}));
   assert.deepEqual(found,custody);
   await refuse('operator key',()=>open(plan,{...custody,publicKeyRaw:h.publicKeyRaw}),/cannot activate/);

   // The page, with its own signing buttons beside the new card.
   const page=standIn(),direct=fixtureMutations({gql:h.reviewGql});
   let view;
   const signer=open(plan,custody,(...a)=>view.progress(...a));
   const locks={request:(name,options,work)=>work({name})};
   view=mount(page.document,signer,locks);
   const [card]=page.panel.children,[,,facts,steps,row,status]=card.children,[,input,button,refresh]=row.children;
   assert.ok(facts.children.some(x=>x.textContent==='File SHA-256: '+plan.bundleSha256));
   for(const selector of ['[data-uor-opm^="SignAndPromoteRelease"]','#testnet-ratchet-btn']){
     const old=new page.Element();
     old.matches=x=>x.split(',').includes(selector);
     old.listeners.click=()=>assert.fail('Page button ran');
     assert.equal((await old.click()).stopped,true);
   }
   const press=async code=>{input.value=code;await button.click()};
   const state=()=>steps.children.map(x=>x.textContent);
   const parts=s.companions.map(c=>c.stagedArtifacts),release=s.release.stagedArtifacts,ids=[],stages=[];
   const served=async stage=>{
     const {source,assets}=await h.serving(stage),{workspace}=await h.queue();
     stages.push({stage,version:workspace.version,browser:source,files:Object.keys(assets).length});
     return source;
   };
   await view.check();
   assert.match(status.textContent,/submit group 1 of 4/);
   assert.equal(button.hidden,true);

   // Group 1: refusals first, then a lost connection and a resumed run.
   ids.push((await propose(s,'file parts 1',parts[0])).p);
   await refresh.click();
   assert.equal(button.textContent,'Sign file records');
   const before=writes();
   await press('000000000000');
   assert.match(status.textContent,/^Stopped: Confirm the file digest first/);
   assert.equal(writes(),before);
   const {files,release:releaseCode}=signer.codes,sign=()=>open().signFiles(files);
   const payload=(field,change)=>d=>{const p=d[field],x=decode(p.payloadBase64);change(x);p.payloadBase64=Buffer.from(JSON.stringify(x)).toString('base64');
     p.paeBase64=Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+Buffer.from(p.payloadBase64,'base64').length+' '),Buffer.from(p.payloadBase64,'base64')]).toString('base64')};
   const step='prepareArtifactCountersignStatement',list='releaseProposals';
   await altered('changed record',step,payload(step,x=>{x.predicate.chunkIndex++}),sign,/different signature/);
   await altered('head offered for a file',step,payload(step,x=>{x.predicateType='https://uor.foundation/predicates/edge-kernel-head/v1'}),sign,/different signature/);
   await altered('changed signing input',step,d=>{d[step].paeBase64=Buffer.from('DSSEv1 other').toString('base64')},sign,/different signature/);
   await altered('stale parent',list,d=>{d.workspace.revision=sha('later')},sign,/Stale parent/);
   await altered('newer version',list,d=>{d.workspace.version='1.51.1'},sign,/Stale parent/);
   await altered('changed group revision',list,d=>{d.releaseProposals[0].candidateRevision=sha('other')},sign,/Changed group/);
   await altered('approved file group',list,d=>{d.releaseProposals[0].status='approved_ready_to_promote'},sign,/file group was approved/);
   await altered('repeated group',list,d=>{d.releaseProposals.push(d.releaseProposals[0])},sign,/submitted twice/);
   await altered('another approved proposal',list,d=>{d.releaseProposals.push({status:'approved_ready_to_promote'})},sign,/Another approved/);
   await altered('not a maintainer','whoAmI',d=>{d.whoAmI.role='operator'},sign,/Sign in as a maintainer/);
   await altered('proposer signs own release','whoAmI',d=>{d.whoAmI.uri='uor://fixture-780-control'},sign,/proposer cannot/);
   const other=structuredClone(plan);
   other.groups[0].payloadSha256=sha('other');
   await refuse('changed ledger proposal',()=>open(other).signFiles(files),/Changed group/);
   await refuse('early approval',()=>open().release(releaseCode),/not ready/);
   let left=25;
   cut=q=>q.includes('countersignReleaseArtifact')&&left--===0;
   await refresh.click();
   await press(files);
   assert.match(status.textContent,/^Stopped: Connection lost\. Press Check again/);
   assert.equal(button.hidden,true);
   cut=()=>false;
   assert.equal(writes(),before+25);
   await refresh.click();
   assert.equal(state()[0],'File group 1: 25 of 60 signed');
   await press(files);
   assert.equal(writes(),before+60);
   assert.match(status.textContent,/submit group 2 of 4/);

   // The operator sends the rest. A superseded group can still be finished.
   for(const [i,rows] of parts.slice(1).entries())ids.push((await propose(s,'file parts '+(i+2),rows)).p);
   for(let i=0;i<2;i++){
     await refresh.click();
     await press(files);
   }
   assert.match(status.textContent,/submit group 4 of 4/);
   assert.equal(await served('file groups signed'),'archive');
   ids.push((await propose(s,'release',release)).p);
   const p=ids[3],pending={releaseKappa:prepared.groups[3].releaseKappa};
   await refresh.click();
   assert.equal(state()[3],'Release files: 0 of 66 signed');
   await press(files);
   assert.equal(button.textContent,'Approve and switch to 1.52.0');
   assert.equal(await served('release files signed'),'archive');
   const go=()=>open().release(releaseCode);
   await refuse('file code for release',()=>open().release(files),/release digest first/);
   ledgerCut=()=>true;
   await refuse('ledger unavailable',go,/ledger is unavailable/);
   ledgerCut=()=>false;
   const approve='prepareReleaseApprovalStatement';
   await altered('changed approval',approve,payload(approve,x=>{x.predicate.decision='rejected'}),go,/different signature/);
   await altered('approval for a file group',approve,payload(approve,x=>{x.predicate.candidateUuid=ids[0]}),go,/different signature/);
   await altered('superseded release',list,d=>{d.releaseProposals.find(x=>x.releaseKappa===pending.releaseKappa).status='superseded'},go,/superseded/);

   // The queue names another proposal for the same release after the vote is
   // prepared. The vote is not sent.
   let voted=false;
   alter=(q,data)=>{
     if(q.includes(approve))voted=true;
     if(!voted||!q.includes(list))return data;
     data=structuredClone(data);
     data.releaseProposals.find(x=>x.releaseKappa===pending.releaseKappa).candidateUuid=ids[2];
     return data;
   };
   await refuse('release proposal exchanged',go,/Changed group|release proposal changed/);
   alter=(q,data)=>data;

   // Lose the connection after approval, then after promotion.
   cut=q=>q.includes('deployApprovedRelease');
   await refresh.click();
   await press(releaseCode);
   assert.match(status.textContent,/Connection lost/);
   assert.equal(await served('approved, connection lost'),'archive');
   const promote='preparePromotionStatement';
   cut=()=>false;
   await altered('changed promotion',promote,payload(promote,x=>{x.predicate.targetRevision=sha('x')}),go,/different signature/);
   const head=release[0].artifactUuid;
   cut=(q,v)=>v?.u===head;
   await refresh.click();
   assert.equal(button.textContent,'Finish switching to 1.52.0');
   await press(releaseCode);
   assert.match(status.textContent,/Connection lost/);
   assert.equal(await served('promoted, connection lost'),'archive');
   cut=()=>false;
   await refresh.click();
   await press(releaseCode);
   assert.match(status.textContent,/approved, promoted and switched on/);
   assert.equal(button.hidden,true);
   assert.equal(await served('head signed'),'resolved');

   // Exactly one signature per record, one approval and one promotion. The
   // independent verifier accepts what the action left behind.
   const made=[...h.rekorDb].filter(([id])=>!transport.lookup.has(id)&&!ids.includes(id)).map(([id])=>receipt(h,id));
   const kind=r=>decode(r.envelope.payloadBase64).predicateType.split('/').at(-2);
   const count=Object.groupBy(made,kind);
   assert.deepEqual(Object.fromEntries(Object.entries(count).map(([k,v])=>[k,v.length])),
     {'uorc-chunk':233,'release-approval':1,'channel-promotion':1,'edge-kernel-head':1});
   const byPredicate=new Map(made.map(r=>[sha(JSON.stringify(decode(r.envelope.payloadBase64).predicate)),r.envelope]));
   const active=new Map([...request.stagedArtifacts,...release].map(r=>[r.artifactUuid,
     byPredicate.get(sha(JSON.stringify(decode(h.rekorDb.get(r.artifactUuid).attestation.data).predicate)))]));
   const queued=id=>({candidateUuid:id,submissionUuid:id,candidate:receipt(h,id).envelope,approvals:[]});
   const verdict=reviewDetached({raw,request,directory,transport,companions:ids.slice(0,3).map(queued),active,
     resolverKeys:new Set([h.servingKey]),head:true,
     queue:{...queued(p),approvals:[count['release-approval'][0].envelope],promotion:count['channel-promotion'][0].envelope}},1);
   assert.equal(verdict.promotionVerified,true);
   await refuse('finished release',go,/not ready/);

   // Delivery through the publisher's origin leaves every other reply alone.
   const action=readFileSync(new URL('../publisher/signing-action.mjs',import.meta.url)),planBytes=Buffer.from(JSON.stringify(plan));
   const plain=req=>h.fetch(req),wrapped=await withReleaseSigning({origin,fetch:plain,plan:planBytes,action});
   const get=async(handler,path)=>{const r=await handler(new Request(origin+path));return {r,b:Buffer.from(await r.arrayBuffer())}};
   const [was,now]=[await get(plain,'/'),await get(wrapped,'/')];
   const root='/release-signing/'+sha(action)+'/'+sha(planBytes)+'/';
   const tag='<script type="module" src="'+root+'action.mjs" integrity="sha256-'+createHash('sha256').update(action).digest('base64')+'"></script>';
   assert.equal(now.b.toString(),was.b.toString().replace(/<\/body><\/html>$/,tag+'</body></html>'));
   assert.equal(now.r.headers.get('content-security-policy'),was.r.headers.get('content-security-policy'));
   assert.ok((await get(wrapped,root+'action.mjs')).b.equals(action));
   assert.ok((await get(wrapped,root+'plan.json')).b.equals(planBytes));
   assert.equal((await get(wrapped,'/release-signing/other/plan.json')).r.status,404);
   for(const path of ['/manager-app.js','/sw.js','/mcp-manifest.json']){
     const [a,b]=[await get(plain,path),await get(wrapped,path)];
     assert.ok(a.b.equals(b.b)&&a.r.status===b.r.status,path);
   }
   const newer=await withReleaseSigning({origin,fetch:async()=>new Response('<html><body>1.52.0</body></html>'),plan:planBytes,action});
   assert.equal((await get(newer,'/')).b.toString(),'<html><body>1.52.0</body></html>');

   const report={scope:'Signing action with a stand-in page, archived 1.51.0 receiver, exact 497f1c97 parts, disposable identities and in-memory ledger. No Chromium and no live submission.',
     bundleSha256:plan.bundleSha256,groups:plan.groups.map(g=>g.records.length),planBytes:planBytes.length,actionBytes:action.length,
     signatures:{records:234,approval:1,promotion:1},stages,refused};
   const text=JSON.stringify(report,null,2)+'\n';
   assert.ok(!/signatureBase64|"d":|Bearer /.test(text));
   writeFileSync('build/signing-action.json',text);
   console.log('Signing action passed with',refused.length,'refusals and 3 interrupted steps');
   console.log(JSON.stringify(stages));
 }finally{h.close()}
}
