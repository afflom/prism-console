// Independent review of ensureLocalCustodyKey (66 open callbacks) on e78f20a3.
// Clears 26 strictly pure shared encoding, display, comparator, crypto-derivation,
// and field-projection helpers (412 -> 386 open on e78f20a3) and keeps 40
// custody, proposal-qualification, selection, signing, and workflow-order callbacks open.
//   node tests/signing-helpers-review.mjs
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {classifyCallbacks,runtimeReview} from '../verifier/runtime-interface.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {openSigningHelpers,reviewedSigningHelpers} from '../verifier/signing-helpers-review.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync('build/issuer-transport.json');
assert.equal(sha(bytes),'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536');
const bundle=JSON.parse(bytes);
const appPath='/manager-app.js';
const appText=bundle.assets[appPath].bodyText;
const tree=parse(appText,{ecmaVersion:'latest',sourceType:'module',locations:true});
const lines=appText.split('\n');
const lineStarts=[];let acc=0;for(const l of lines){lineStarts.push(acc);acc+=l.length+1;}
const offsetOf=c=>lineStarts[c.line-1]+c.column;

// 1. Complete inventory partition on e78f20a3.
const review=runtimeReview(bundle);
const inv=classifyCallbacks(bundle);
const appMod=inv.modules.find(m=>m.path===appPath);
const row=appMod.rows.find(r=>r.entry==='ensureLocalCustodyKey');
assert.equal(reviewedSigningHelpers.length,26);
assert.equal(openSigningHelpers.length,40);
assert.equal(review.decisions.counts.modelTargetCallbacks,386);
assert.equal(review.decisions.counts.genericCallbacks,592);

const openActual=row.callbacks.filter(c=>!c.category&&!c.reviewed)
 .map(c=>['ensureLocalCustodyKey',c.name,c.sha256]);
assert.deepEqual(openActual,openSigningHelpers,'ensureLocalCustodyKey open callbacks mismatch');

for(const [,name,digest,category,[holder]] of reviewedSigningHelpers){
 const node=tree.body.find(s=>(s.declaration??s).id?.name===holder);
 assert.ok(node,'Missing owner '+holder);
 const hits=row.callbacks.filter(c=>c.name===name&&c.sha256===digest&&
  offsetOf(c)>=node.start&&offsetOf(c)<node.end);
 assert.equal(hits.length,1,name+' '+digest);
 assert.equal(hits[0].reviewed?.category,category,name);
 assert.equal(hits[0].reviewed?.owner,holder,name);
}
const openGroup=review.decisions.modelTargets.find(g=>g.path===appPath&&g.entry==='ensureLocalCustodyKey');
assert.deepEqual([openGroup.library,openGroup.mixed],[40,0]);

// 2. Pre-issuer isolation: none of the 26 sites are cleared on 352aa7f3.
const preBytes=readFileSync('build/combined-paths.json');
assert.equal(sha(preBytes),'352aa7f31b7ddfb61dbd8fbfa22680b70b646aa9e228a2c2a1080f0e8bf225c8');
const preRow=classifyCallbacks(JSON.parse(preBytes)).modules.find(m=>m.path===appPath)
 .rows.find(r=>r.entry==='ensureLocalCustodyKey');
for(const [,name,digest] of reviewedSigningHelpers){
 const hit=preRow.callbacks.find(c=>c.name===name&&c.sha256===digest);
 if(hit)assert.equal(hit.reviewed,undefined,'Unexpected pre-issuer clearance: '+name);
}

// Extract emitted source slices directly from e78f20a3.
const runtime=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
const signingModel=structuredClone(runtime.signingJourney);
const fnSrc=name=>{
 const n=tree.body.find(s=>(s.declaration??s).type==='FunctionDeclaration'&&(s.declaration??s).id.name===name);
 assert.ok(n,'Missing function '+name);
 return appText.slice((n.declaration??n).start,(n.declaration??n).end);
};
const cbSrc=digest=>{
 const c=row.callbacks.find(x=>x.sha256===digest);
 assert.ok(c,'Missing callback '+digest);
 const s=offsetOf(c);
 return appText.slice(s,s+c.bytes);
};

// 3. Emitted-code behavioral + WebCrypto + model-substitution tests for all 26 cleared sites.
// 3a. journeyOwner, changeKey, patchSeries, patchNumber (+ inner callback).
{
 let state={issuance:{certificate:{subject:'uor://alice/device/1'}}};
 const api=new Function('env',`
  const {getState,proposalLogIndex}=env;
  const state=new Proxy({},{get:(_,k)=>getState()[k]});
  ${['journeyOwner','changeKey','patchSeries','patchNumber'].map(fnSrc).join('\n')}
  return {journeyOwner,changeKey,patchSeries,patchNumber};
 `)({getState:()=>state,proposalLogIndex:p=>p.logIndex});

 assert.equal(api.journeyOwner(),'uor://alice');
 state={};
 assert.equal(api.journeyOwner(),undefined);

 assert.equal(api.changeKey({prism:'p',op:'edit',payload:{id:'x'},uri:'u'}),JSON.stringify(['p','edit','x']));
 assert.equal(api.changeKey({prism:'p',op:'edit',uri:'u'}),JSON.stringify(['p','edit','u']));
 assert.equal(api.changeKey({prism:'p',op:'edit'}),JSON.stringify(['p','edit',null]));

 const p1={proposerUri:'a',targetVersion:'1.0.1',logIndex:1,operations:[{op:'edit',prism:'p',payload:{id:'x'}}]};
 const p2={proposerUri:'a',targetVersion:'1.0.1',logIndex:3,operations:[{op:'edit',prism:'p',payload:{id:'x'}}]};
 const pOther={proposerUri:'b',targetVersion:'1.0.1',logIndex:2,operations:[{op:'edit',prism:'p',payload:{id:'x'}}]};
 assert.equal(api.patchSeries(p1),api.patchSeries(p2));
 assert.notEqual(api.patchSeries(p1),api.patchSeries(pOther));
 assert.equal(api.patchNumber(p1,[p1,p2,pOther]),1);
 assert.equal(api.patchNumber(p2,[p1,p2,pOther]),2);
 assert.equal(api.patchNumber(pOther,[p1,p2,pOther]),1);
}

// 3b. deriveDraftKey (real non-extractable WebCrypto Ed25519 + SHA-256 + model substitution).
{
 const kp=await crypto.subtle.generateKey({name:'Ed25519'},false,['sign','verify']);
 const b64u=buf=>Buffer.from(buf).toString('base64url');
 const UOR_TE=new TextEncoder();
 const mkDerive=(state,signing)=>new Function('env',`
  const {state,signing,crypto,UOR_TE,b64u}=env;
  ${fnSrc('deriveDraftKey')}
  return deriveDraftKey;
 `)({state,signing,crypto,UOR_TE,b64u});

 const sMissing={};
 assert.equal(await mkDerive(sMissing,structuredClone(signingModel))(),null);
 const state={issuance:{certificate:{subject:'uor://alice'}},custody:{keyPair:kp}};
 const s1=structuredClone(signingModel);
 const k1=await mkDerive(state,s1)();
 const k2=await mkDerive(state,s1)();
 assert.equal(typeof k1,'string');
 assert.equal(k1.length,43);
 assert.equal(k1,k2);

 const s2=structuredClone(signingModel);
 s2.terms.keyLabel='uor.alt-draft-key.v2:';
 const kAlt=await mkDerive(state,s2)();
 assert.notEqual(kAlt,k1);
}

// 3c. queueControls (+ inner click callback) with substituted pages and pageSize.
{
 const runQueue=async(pages,pageSize,initialOffset,filteredCount)=>{
  const appended=[],buttons=[];
  let loads=0,queueOffset=initialOffset;
  const nav={attrs:new Map(),setAttribute(k,v){this.attrs.set(k,v);},append(a){appended.push(a);}};
  const document={createElement:tag=>{assert.equal(tag,'nav');return nav;}};
  const signing=structuredClone(signingModel);
  signing.queue.pages=pages;
  const config={scmReview:{pageSize}};
  const parent={children:[],append(n){this.children.push(n);}};
  const queueControls=new Function('env',`
   const {document,config,signing,journeyView,filteredCount,getOffset,setOffset,loadPlatformData}=env;
   ${fnSrc('queueControls').replace(/queueOffset\+=([^;]+)/,'setOffset(getOffset()+$1)').replaceAll('queueOffset','getOffset()')}
   return queueControls;
  `)({
   document,config,signing,filteredCount,
   getOffset:()=>queueOffset,setOffset:v=>{queueOffset=v;},
   journeyView:spec=>{
    const btn={spec,disabled:false,handlers:{},addEventListener(ev,fn){this.handlers[ev]=fn;}};
    buttons.push(btn);return [btn];
   },
   loadPlatformData:async()=>{loads++;},
  });
  queueControls(parent);
  return {nav,parent,appended,buttons,getOffset:()=>queueOffset,getLoads:()=>loads};
 };
 const q1=await runQueue(signingModel.queue.pages,10,0,25);
 assert.equal(q1.nav.attrs.get('aria-label'),'Proposal pages');
 assert.equal(q1.buttons[0].disabled,true); // Previous at 0
 assert.equal(q1.buttons[1].disabled,false); // Next enabled
 await q1.buttons[1].handlers.click();
 assert.equal(q1.buttons[1].disabled,true);
 assert.equal(q1.getOffset(),10);
 assert.equal(q1.getLoads(),1);

 const q2=await runQueue([['Back',-1],['Forward',2]],5,10,12);
 assert.equal(q2.buttons[0].disabled,false);
 assert.equal(q2.buttons[1].disabled,true); // 10 + 5 >= 12
 await q2.buttons[0].handlers.click();
 assert.equal(q2.getOffset(),5);
}

// 3d. All 18 nested utility closures extracted by exact digest and executed.
{
 // countersignParts: i, artifactUuid filter, comparator.
 const r=signingModel.staging.last;
 const iFn=new Function('r','return '+cbSrc('e230c2dd22c3da2dced3b75bacac82fc6553c336ab3a089e82c9a20d9c7eeb5b'))(r);
 const hasUuid=new Function('return '+cbSrc('62e1fa74ad3ef72e7790c72c399785c7055dbf1e5e6d3837c18d59476f507128'))();
 const cmp=new Function('i','return '+cbSrc('3f5b520f10612fc11cdca300827c295c8f901e490ecfa92a2cfd7f25ffa2d477'))(iFn);
 const parts=[{artifactUuid:'a',kind:'kernel-head'},{kind:'kernel'},{artifactUuid:'b',kind:'kernel'},{artifactUuid:'c',kind:'chunk'}];
 assert.deepEqual(parts.filter(hasUuid).sort(cmp).map(x=>x.artifactUuid),['c','b','a']);

 // signAndPromoteProposal: o and inner (n,of)=>f(w,{n,of}).
 const seen=[];
 const f=(w,d)=>seen.push([w,d]);
 const oFn=new Function('f','return '+cbSrc('e7949e5925ef8d7d3bc7e439cb8cc2f1c51639434dab10d94588203f5ac84e8b'))(f);
 const oInner=new Function('f','w','return '+cbSrc('1cdb3ad631b441d4994c560259df33ea70f844993f4efd3c041955c328983a3c'))(f,'stage');
 oFn('p')(2,5);oInner(3,5);
 assert.deepEqual(seen,[['p',{n:2,of:5}],['stage',{n:3,of:5}]]);

 // reviewDecision: a=>a.approverUri, h=>graphValue(b,h)?.length.
 const getApprover=new Function('return '+cbSrc('9f1188323d0cbbbc373af2445c90dbb95681d1dde5f8139dfe0d77a0fcce9520'))();
 assert.deepEqual([{approverUri:'u1'},{approverUri:'u2'}].map(getApprover),['u1','u2']);
 const graphValue=(obj,path)=>path.split('.').reduce((o,k)=>o?.[k],obj);
 const hasLen=new Function('b','graphValue','return '+cbSrc('ad825aad2ee85555a1fb1915e7a786f1b628363b93df1f13c08e1756fd91951d'))(
  {admission:{contradictions:['c1']},blockers:[]},graphValue);
 assert.equal(hasLen('admission.contradictions'),1);
 assert.equal(hasLen('blockers'),0);

 // visibleProposals: k (Object.hasOwn), h, log, version, scaled comparator.
 const kFn=new Function('return '+cbSrc('8752c99cf3c0108c65cbe72b8ee339a16f90bd97fa82d23eec195e003b9947e2'))();
 assert.equal(kFn({a:1},'a',9),1);
 assert.equal(kFn({a:1},'toString',9),9);
 const hFn=new Function('proposalLogIndex','return '+cbSrc('33d3d1abb3609070e53337ecd74c72aabe022ba14298de786f78767409ccad51'))(p=>p.i);
 const logCmp=new Function('h','return '+cbSrc('fcc618cc9cb302fdfd76f32f9848c7574c279962ca1b0f9d023a343b3755a0f8'))(hFn);
 const cmpSemver=(a,b)=>{const pa=a.split('.').map(Number),pb=b.split('.').map(Number);for(let x=0;x<3;x++)if(pa[x]!==pb[x])return pa[x]-pb[x];return 0;};
 const verCmp=new Function('cmpSemver','return '+cbSrc('f6ad447abccdb867b226bd06f48ea0fe298863dfcc5c57af2afdc278aa42a416'))(cmpSemver);
 const scaleDesc=new Function('q','p','d','return '+cbSrc('f16a7c9fe202a92a9a34a9483660eeecfc4be7a62726b6e8c81c2bbca1d0b222'))(-1,{log:logCmp,version:verCmp},'log');
 const scaleAsc=new Function('q','p','d','return '+cbSrc('f16a7c9fe202a92a9a34a9483660eeecfc4be7a62726b6e8c81c2bbca1d0b222'))(1,{log:logCmp,version:verCmp},'version');
 const rows=[{i:1,targetVersion:'1.10.0'},{i:5,targetVersion:'1.2.0'},{i:2,targetVersion:'2.0.0'}];
 assert.deepEqual([...rows].sort(scaleDesc).map(x=>x.i),[5,2,1]);
 assert.deepEqual([...rows].sort(scaleAsc).map(x=>x.targetVersion),['1.2.0','1.10.0','2.0.0']);

 // stageRelease: c=>c.tagSha256, t=>[t,k[t]].
 const tagFn=new Function('return '+cbSrc('3fd4b8d6e0479f665b6e6587a3e9f43c31dab818e26e62293775f014ee902ac2'))();
 assert.deepEqual([{tagSha256:'t1'},{tagSha256:'t2'}].map(tagFn),['t1','t2']);
 const pairFn=new Function('k','return '+cbSrc('980b70b54dcb9b050b15bed90847be04ddfe00dc8c420b517077cd9f932dd50c'))({x:10,y:20});
 assert.deepEqual(['x','y'].map(pairFn),[['x',10],['y',20]]);

 // signAndSubmitDraft: progress and awaitSubmit forwarders.
 const statusCalls=[];
 const c=(kind,data)=>statusCalls.push([kind,data]);
 const progFn=new Function('c','return '+cbSrc('072cf869da314fef5b41b064d47fea55e104d70f42606c8f7301d86b83194dd5'))(c);
 const awaitFn=new Function('c','return '+cbSrc('25d6c33b8eb880f6687ddaa80c0a3d202fd2b637583691187c067e08eefaaad4'))(c);
 progFn('working');awaitFn(1,4);
 assert.deepEqual(statusCalls,[['progress',{text:'working'}],['awaitSubmit',{n:1,of:4}]]);

 // refreshScmDrafts: personalDraft view mapper & complete projector.
 const viewCalls=[];
 const viewFn=new Function('journeyView','n','return '+cbSrc('4767264dd2e97d98ac8b046b5faae1945fbce78e17c2c9b287f6b752490d20db'))((v,d)=>{viewCalls.push([v,d]);return 'V';},{personalDraft:'pd'});
 assert.equal(viewFn({id:7}),'V');
 assert.deepEqual(viewCalls,[['pd',{draft:{id:7}}]]);
 const doneFn=new Function('return '+cbSrc('d8ed9dcb0e37902806ee9dedf100a534d45c2b57b99b8bb722f25d5c11becd8a'))();
 assert.equal(doneFn({complete:true}),true);
 assert.equal(doneFn({complete:false}),false);
}

// 4. Mutation & relocation refusal controls (26 mutations + 1 move = 27).
const bare=structuredClone(appMod.rows);
for(const r of bare)for(const c of r.callbacks)delete c.reviewed;
const check=primitiveReviewSnapshot(bundle);
let refused=0;
for(const [entry,name,digest] of reviewedSigningHelpers){
 const changed=structuredClone(bare);
 const targetRow=changed.find(r=>r.entry===entry);
 const cb=targetRow.callbacks.find(c=>c.name===name&&c.sha256===digest);
 assert.ok(cb,'Missing bare callback '+name);
 cb.sha256='0'.repeat(64);
 assert.throws(()=>check(appPath,changed,tree),/Unreviewed host helper ensureLocalCustodyKey/);
 refused++;
}
{
 const moved=structuredClone(bare);
 const targetRow=moved.find(r=>r.entry==='ensureLocalCustodyKey');
 const cb=targetRow.callbacks.find(c=>c.name==='journeyOwner'&&c.sha256==='90bc5d805a88d762d883c1f14c6c3f07cdb1a97dafa54701130cd1d94fa7f09f');
 cb.line=0;
 assert.throws(()=>check(appPath,moved,tree),/Moved host helper/);
 refused++;
}

// 5. Verify composed-review browserSites count on e78f20a3 (306 = 280 + 26).
const browserSites=appMod.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed)).length;
assert.equal(browserSites,306,'Expected 306 reviewed browser sites on e78f20a3');

console.log({
 counts:review.decisions.counts,
 cleared:reviewedSigningHelpers.length,
 open:{ensureLocalCustodyKey:openGroup.library,total:openSigningHelpers.length},
 browserSites,
 refused
});
