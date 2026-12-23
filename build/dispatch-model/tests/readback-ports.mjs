import {grantVersionImage} from '../verifier/graph-version.mjs';
import {grantPolicyImage,issuerUiImage} from '../verifier/signing-journey.mjs';
import {operationImage,grantUiImage} from '../verifier/operation-review.mjs';
// Independent replay of the pinned dispatch ports and identity source.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {sharedEnrollmentImage} from '../verifier/signing-journey.mjs';
import {decisionImage,sharedEditorImage} from '../verifier/proposal-decisions.mjs';
import {defaultRules,defaultHelpers,contextHelpers,readbackContext,readbackContextImage} from '../verifier/journey-readback.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const page='/manager-app.js',readers=['Delegation','Handoff','Personal','Account','Review','Continuity'];
const shared=process.argv[2]==='--shared-editor';
const context=shared||process.argv[2]==='--context';
const pairs=[['shared-enrollment',sharedEnrollmentImage],['proposal-decisions',decisionImage]];
const family=[['grant-policy',grantPolicyImage],['grant-version',grantVersionImage],['operation-review',operationImage],['grant-ui',grantUiImage]];
const ui=[['issuer-ui',issuerUiImage]];
for(const [name,pin] of shared?[['shared-editor',sharedEditorImage]]:context?[['readback-context',readbackContextImage]]:process.argv[2]==='--ui'?ui:process.argv[2]==='--family'?family:pairs){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(sha(bytes),pin);
 const bundle=JSON.parse(bytes),text=bundle.assets[page].bodyText;
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
 function functionText(id){
  const matches=tree.body.filter(n=>n.id?.name===id);
  assert.equal(matches.length,1);
  const [node]=matches,code=text.slice(node.start,node.end);
  assert.equal(sha(code),new Map(context?contextHelpers:defaultHelpers).get(id));
  return code;
 }
 const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const model=source.runtime.journeyReadback;
 assert.equal(sha(canonical(model)),context?readbackContext.rules:defaultRules);
 const calls=[],record=port=>(...args)=>{calls.push([port,...args]);return port};
 const encoder=new TextEncoder(),storage={setItem:record('set'),removeItem:record('remove')};
 const handoffs=new Map();
 const ports={readback:model,sessionStorage:storage,handoffActions:handoffs,UOR_TE:encoder,
  setTimeout:(done,delay)=>{record('timer')(delay);done()},
  ...Object.fromEntries(['readbackRun','readbackAsk','readbackSend','fetch','mcpCall','deriveDraftKey','uorSha256Hex',
   ...readers.map(n=>'observe'+n)].map(k=>[k,record(k)]))};
 const [act,stage]=Function(...Object.keys(ports),'let stageObservation;'+functionText('readbackAct')+';return [readbackAct,()=>stageObservation]')(...Object.values(ports));
 const a={},b={key:1},c={},d={};
 function expect(action,args,port,expected){
  assert.equal(act(action,args),port);
  assert.deepEqual(calls.splice(0),[[port,...expected]]);
 }
 expect('flow',['test',b],'readbackRun',['test',b]);
 expect('ask',[a,b,c],'readbackAsk',[a,b,c]);
 expect('send',[a,b],'readbackSend',[a,b]);
 expect('fetchOpen',[a,b],'fetch',[a,b]);
 expect('replyJson',[{json:record('json')}],'json',[]);
 expect('mcp',[a,b,c],'mcpCall',[a,b,c]);
 expect('sha256',['π'],'uorSha256Hex',[encoder.encode('π')]);
 expect('draftKey',[],'deriveDraftKey',[]);
 await act('sleep',[91]);
 act('sessionSet',[a,b]);act('sessionRemove',[a]);
 assert.deepEqual(calls.splice(0),[['timer',91],['set',a,b],['remove',a]]);
 act('setStage',[a]);assert.equal(stage(),a);
 act('setHandoff',[a,b]);assert.equal(handoffs.get(a),b);
 const row={},list=[];
 act('setKey',[row,'item',c]);act('push',[list,d]);
 assert.equal(row.item,c);assert.equal(list[0],d);
 assert.throws(()=>act('missing',[]),/Unknown readback action/);
 const kinds={'delegation.readback.v1':'Delegation','scm.readback.v1':'Handoff','personal.readback.v1':'Personal','account.readback.v1':'Account','release.preview.v1':'Review'};
 assert.equal(model.defaultKind,'continuity');
 model.kinds=Object.assign(Object.create({inherited:'review'}),model.kinds,{unknown:'toString'});
 for(const fallback of readers){
  model.defaultKind=fallback.toLowerCase();
  for(const id of [...Object.keys(kinds),'inherited','constructor','__proto__','unknown','other']){
   const wanted=Object.hasOwn(kinds,id)?kinds[id]:fallback;
   expect('callJourney',[id,b,c,d],'observe'+wanted,[b,c,d]);
  }
 }
 model.defaultKind='constructor';
 assert.throws(()=>act('callJourney',['unknown']),/Unknown readback journey/);
 // The evaluator sees the active identity from custody, even with a
 // conflicting caller field, and reevaluates it for every new request.
 let identity='first',hits=0,stop;
 const config={},visited=[];
 const is=Function('config','readback','privateIdentity','readbackRule','return '+functionText('readbackIs'))(
  config,model,()=>{hits++;return identity},(facts,expr)=>{
   assert.equal(facts.active,identity);assert.equal(facts.config,config);assert.equal(facts.terms,model.terms);
   visited.push(expr);return expr!==stop;
  });
 model.rules.fixture=['ok','!blocked','last'];
 stop='blocked';
 assert.equal(is('fixture',{active:'forged'}),true);
 assert.deepEqual(visited.splice(0),['ok','blocked','last']);
 identity='second';stop='ok';
 assert.equal(is('fixture',{active:'first'}),false);
 assert.deepEqual(visited,['ok']);assert.equal(hits,2);
 const {callbacks,decisions}=runtimeReview(bundle);
 const rows=callbacks.modules.find(m=>m.path===page).rows;
 const group=rows.find(r=>r.entry==='recordAccountAction');
 const predicate=group.callbacks.find(c=>c.name==='readbackIs');
 assert.deepEqual(predicate.reviewed,context?{owner:'readbackIs',category:'generic-interpreter'}:undefined);
 if(context)assert.equal(predicate.sha256,readbackContext.consumer);
 const check=primitiveReviewSnapshot(bundle);
 for(const r of rows)for(const c of r.callbacks)delete c.reviewed;
 check(page,structuredClone(rows),tree);
 const sites=context?['readbackAct','readbackIs']:['readbackAct'];
 for(const site of sites)for(const change of [c=>c.sha256='0'.repeat(64),c=>c.line=0]){
  const copy=structuredClone(rows);
  change(copy.find(r=>r.entry==='recordAccountAction').callbacks.find(c=>c.name===site));
  assert.throws(()=>check(page,copy,tree),/Unreviewed host helper|Moved host helper/);
 }
 console.log(name,'16 ports, 60 dispatches, identity and',sites.length*2,'substitutions checked, open',decisions.counts.modelTargetCallbacks);
}
