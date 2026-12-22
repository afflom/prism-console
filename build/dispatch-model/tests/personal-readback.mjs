import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const config=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
const plans=config.userJourneys.filter(j=>j.execution?.type==='personal.readback.v1');
assert.equal(plans.length,2);
const source=fs.readFileSync('src/personal-journey.js','utf8').trim();
assert.ok(bundle.assets['/manager-app.js'].bodyText.includes(source));
const release=fs.readFileSync('src/release.js','utf8');
const code=release.slice(0,release.indexOf('function draftFiles'))+
 release.slice(release.indexOf('function preparedStatement'),release.indexOf('// Keep only the public identifiers'))+
 source+'\n;({checkPersonalStatement,recordPersonalCommit,stageAction,observePersonal,privateIdentity})';
const canon=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=v=>'blake3:'+Buffer.from(blake3(Buffer.from(canon(v)))).toString('hex');
const ns='uor://private-probe',prism='demo',uri=ns+'/prisms/'+prism,dk='fixture',modelKappa=digest({prism});
const target={version:config.controlPlaneSpecVersion,revision:'revision'};
const version='0.2.0',parentRevision='parent',commitRevision=sha(['uor-ns-rev-v1',ns,parentRevision,modelKappa,version].join(':'));
const prepared={admissible:true,namespace:ns,uri,prism,version,visibility:'private',sealed:true,modelKappa,parentRevision,commitRevision,
 emissionReceipt:{target:uri,graphqlOp:'prepareNamespaceCommitStatement',sourceModelKappa:modelKappa}};
const published={...prepared,published:true,rekorUuid:'a'.repeat(80),rekorLogIndex:201};
const vars={ns,dk,pm:{uri,prism},ver:version,vis:'private'};
const {admissible,...binding}=prepared;
const statement={_type:'https://in-toto.io/Statement/v1',predicateType:'https://uor.foundation/predicates/namespace-commit/v1',
 subject:[{name:ns+'/prisms/sealed',digest:{sha256:sha('uor-ns-sealed:v1:'+dk)}}],
 predicate:{type:'uor.namespace-commit.v1',...binding,cipherB64:'YQ==',nonceHex:'0'.repeat(32),mac:'a'.repeat(64)}};
function encode(s){
 const payloadType='application/vnd.in-toto+json',payload=JSON.stringify(s);
 const base64=s=>Buffer.from(s).toString('base64');
 return {...structuredClone(prepared),payloadType,payloadBase64:base64(payload),
   dssePaeBase64:base64('DSSEv1 '+payloadType.length+' '+payloadType+' '+Buffer.byteLength(payload)+' '+payload)};
}
function session(){
 const state={custody:{publicKeyRaw:'test'},issuance:{certificate:{subject:ns}},browser:{},
  installedPrisms:[{uri,personal:true,pinned:true,launchMode:'app-stage'}]};
 const exec={uri,modelKappa,status:'executed',runtime:'uor-containers-wasm-sandbox',guestNetworkGrant:'uor.guest-network.zero-egress.v1',
  portableOpcodesOnly:true,wasmBytes:100,wasmSha256:'e'.repeat(64),umlEventIndex:{bind:0},umlStateIndex:{Bound:1},
  executionResult:{state:0,event:0,nextState:1,nextStateName:'Bound'},emissionReceipt:{sourceModelKappa:modelKappa,target:uri}};
 const st={uri,exec,checkedMedia:true,receipt:exec.emissionReceipt,html:'<main></main>'};
 state.browser.appStage=st;
 const fixture={frame:{sandbox:'',srcdoc:st.html},replay:structuredClone(exec),system:{...target},dk,
   state,st,prior:structuredClone(exec),plan:structuredClone(plans),args:{uri,state:0,event:'bind'},
   index:{namespace:ns,containers:[{...published,revision:commitRevision}]},reads:[],store:new Map(),calls:[]};
 fixture.open=()=>vm.runInNewContext(code,{
   state,config,accountPage:randomUUID(),accountMarker:digest,canonJsonStr:canon,uorSha256Hex:sha,
   UOR_TE:new TextEncoder(),TextDecoder,b64d:v=>Buffer.from(v,'base64'),deriveDraftKey:async()=>fixture.dk,
   el:()=>({querySelector:()=>({getAttribute:k=>fixture.frame[k]})}),
   sessionStorage:{removeItem:k=>fixture.store.delete(k),getItem:k=>fixture.store.get(k),setItem:(k,v)=>fixture.store.set(k,v)},
   gql:async(q,args,opt)=>{
     fixture.reads.push({q,args,opt});
     if(fixture.switchAccount)state.custody.publicKeyRaw='other';
     if(q.includes('namespacePrisms'))return {namespacePrisms:fixture.index};
     if(q.includes('workspace'))return {workspace:fixture.system};
     throw Error('Unexpected query');
   },
   mcpCall:async(method,call,opts)=>{
     fixture.calls.push({method,call,opts});
     if(fixture.lock)state.sessionLocked=true;
     return {structuredContent:fixture.replay};
   }
 });
 return fixture;
}
const signer=session().open();
assert.equal(await signer.checkPersonalStatement(encode(statement),vars),signer.privateIdentity());
let failures=0;
for(const mutate of [s=>s.subject[0].name=uri,s=>s.subject[0].digest.sha256='a'.repeat(64),s=>s.subject.push(s.subject[0]),
 s=>s.predicateType='other',s=>s.predicate.namespace='uor://other',s=>s.predicate.prism='other',s=>s.predicate.sealed=false,
 s=>s.predicate.modelKappa='changed',s=>s.predicate.visibility='public',s=>s.predicate.version='1.0.0',s=>s.predicate.parentRevision='wrong',
 s=>s.predicate.emissionReceipt.target='wrong',s=>delete s.predicate.mac,s=>s.predicate.prismModel={}]){
 const copy=structuredClone(statement);mutate(copy);
 await assert.rejects(signer.checkPersonalStatement(encode(copy),vars));failures++;
}
for(const change of [p=>p.paeBase64=p.dssePaeBase64,p=>p.dssePaeBase64='AA==',p=>p.admissible=false,
 p=>p.uri='uor://other/prisms/demo',p=>p.commitRevision='a'.repeat(64)]){
 const p=encode(statement);change(p);await assert.rejects(signer.checkPersonalStatement(p,vars));failures++;
}
for(const change of [p=>p.published=false,p=>p.commitRevision='other',p=>p.namespace='wrong',p=>p.rekorLogIndex=-1,p=>delete p.rekorUuid]){
 const p=structuredClone(published);change(p);
 assert.throws(()=>signer.recordPersonalCommit(signer.privateIdentity(),prepared,p));failures++;
}
async function observe(index,alter=()=>{}){
 const f=session(),first=f.open();
 first.recordPersonalCommit(first.privateIdentity(),prepared,published);
 alter(f);
 const page=f.same?first:f.open();
 page.stageAction(f.st,f.prior,f.args,f.dk);
 const row=await page.observePersonal(f.plan[index],target);
 for(const {q,args,opt} of f.reads){
   assert.ok(!q.includes('mutation'));
   if(q.includes('namespacePrisms')){
     assert.equal(args.ns,ns);assert.equal(opt.requireAuth,true);assert.equal(opt.headers['x-uor-draft-key'],dk);
   }
 }
 for(const {method,call,opts}of f.calls){
   assert.equal(method,'tools/call');assert.equal(call.name,'prism_run_app');
   assert.equal(call.arguments.uri,uri);assert.equal(opts.requireAuth,true);assert.equal(opts.headers['x-uor-draft-key'],dk);
 }
 if(row)assert.ok(!JSON.stringify(row).includes(ns));
 return row;
}
for(const index of [0,1]){
 assert.equal((await observe(index)).pass,true);
 for(const alter of [f=>f.same=true,f=>f.state.sessionLocked=true,f=>f.switchAccount=true,f=>f.dk=null,f=>f.store.clear(),
   f=>f.index.namespace='uor://other',f=>f.index.containers[0].sealed=false,f=>f.index.containers[0].version='other',
   f=>f.index.containers[0].revision='other',f=>f.index.containers.push(f.index.containers[0]),f=>f.plan[index].execution.checks.reverse()]){
   assert.notEqual((await observe(index,alter))?.pass,true);failures++;
 }
}
assert.equal((await observe(0,f=>f.system.revision='changed')).pass,false);failures++;
for(const change of [f=>f.frame.sandbox='allow-scripts',f=>f.frame.srcdoc='different',f=>f.prior.wasmSha256='other',
 f=>f.st.checkedMedia=false,f=>f.args.event='other',f=>f.state.installedPrisms[0].pinned=false,f=>f.lock=true,
 f=>f.replay.executionResult.nextState=0,f=>f.replay.guestNetworkGrant='other',f=>f.replay.uri='other',
 f=>f.replay.wasmSha256='f'.repeat(64),f=>f.replay.modelKappa='other']){
 assert.notEqual((await observe(1,change))?.pass,true);failures++;
}
console.log('Personal readback and statement verification rejected '+failures+' faults.');
