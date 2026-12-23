// Compare the seven-model assembly against the enrollment image, independently
// of the generator. No earlier approval follows a moved function.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {isDeepStrictEqual} from 'node:util';
import {sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {workerPolicySites,combinedInteractionSites,combinedDrawerSites,primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {enrollmentImage,combinedEnrollmentImage} from '../verifier/signing-journey.mjs';
import {workerReview,dispatchPart,matchDispatchHelpers,priorCheck} from '../verifier/edge-dispatch.mjs';
import {stageTransition,drawerPolicy} from '../verifier/browsing.mjs';
import {compiled,dispatched} from '../verifier/interaction-rules.mjs';
import {dispatchedRules} from '../bootstrap/interaction-dispatch.mjs';

const edge='/artifacts/edge-translator-shim.js',page='/manager-app.js',sha=x=>createHash('sha256').update(x).digest('hex');
const read=(name,pin)=>{
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin);
 return JSON.parse(raw);
};
const parent=read('enrollment',enrollmentImage),child=read('combined-enrollment',combinedEnrollmentImage);
const model=name=>JSON.parse(readFileSync('models/'+name+'.json'));
const src=b=>JSON.parse(b.assets[sourcePath].bodyText);
const expected=src(parent),got=src(child),r=expected.runtime,runtime=got.runtime;
const edgeGuard=rt=>rt.services['compiler.edgeHost'].output.checks.at(-1);
assert.deepEqual(priorCheck(r,edgeGuard(r)),priorCheck(runtime,edgeGuard(runtime)));
assert.throws(()=>priorCheck(runtime,edgeGuard(r)),/compiler does not check/);
edgeGuard(r).unless=edgeGuard(runtime).unless;
r.edgeDispatch.review=model('worker-review');
r.interactionRules=dispatchedRules(r.interactionRules);
r.browsing.collection.policy=model('drawer-policy');
const guards=r.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
for(const [old,next] of [[compiled,dispatched.compiled],[stageTransition.compiled,drawerPolicy.compiled]]){
 const matches=guards.filter(c=>c.$equal?.[1]===old);
 assert.equal(matches.length,1,old);
 matches[0].$equal[1]=next;
}
assert.notEqual(expected.library,got.library);
expected.library=got.library;
assert.ok(isDeepStrictEqual(expected,got),'Unrelated source change');
const drivers=b=>JSON.parse(b.assets['/artifacts/prism-runtime-library.json'].bodyText).drivers;
const a=drivers(parent),b=drivers(child);
assert.deepEqual(Object.keys(a),Object.keys(b));
assert.deepEqual(Object.keys(a).filter(k=>!isDeepStrictEqual(a[k],b[k])).sort(),['controller','edgeHost']);
const text=child.assets[edge].bodyText;
const tree=t=>parse(t,{ecmaVersion:'latest',sourceType:'module'});
dispatchPart(runtime);
const untouched=t=>tree(t).body.filter(n=>!Object.hasOwn(workerReview.helpers,n.id?.name)&&n.declarations?.[0]?.id.name!=='edgeDispatch').map(n=>sha(t.slice(n.start,n.end)));
assert.deepEqual(untouched(text),untouched(parent.assets[edge].bodyText));
matchDispatchHelpers(runtime,tree(text),text);
for(const name of Object.keys(workerReview.helpers)){
 const n=tree(text).body.find(node=>node.id?.name===name);
 const changed=text.slice(0,n.end-1)+' '+text.slice(n.end-1);
 assert.throws(()=>matchDispatchHelpers(runtime,tree(changed),changed),/Changed dispatch helper/);
}

function inventory(bundle){
 const {callbacks,decisions}=runtimeReview(bundle);
 const sites=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed)
  .map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed.category,c.reviewed.owner])));
 const rows=callbacks.modules.find(m=>m.path===page).rows;
 return {rows,sites,open:decisions.counts.modelTargetCallbacks};
}
const prior=inventory(parent),next=inventory(child);
const moved=combinedInteractionSites.filter(s=>s[4][0]==='selectOperationTemplate').map(s=>s[2]);
assert.equal(moved.length,2);
const retained=prior.sites.filter(s=>!moved.includes(s[3]));
assert.deepEqual(prior.sites.filter(s=>moved.includes(s[3])).map(s=>s[5]),['installInteractions','installInteractions']);
const added=combinedInteractionSites.map(([entry,name,h,category,[owner]])=>[page,entry,name,h,category,owner]);
assert.equal(added.length,7);
const sorted=sites=>sites.map(s=>JSON.stringify(s)).sort();
const drawer=combinedDrawerSites.map(([entry,name,h,category,[owner]])=>[page,entry,name,h,category,owner]);
assert.equal(drawer.length,14);
const worker=workerPolicySites.map(([entry,name,h,category,[owner]])=>[edge,entry,name,h,category,owner]);
assert.deepEqual(sorted(next.sites),sorted([...retained,...added,...drawer,...worker]));
const role=rows=>rows.find(r=>r.entry==='roleLabel');
assert.deepEqual([role(prior.rows).library,role(prior.rows).mixed],[52,2]);
assert.deepEqual([role(next.rows).library,role(next.rows).mixed],[59,1]);
assert.deepEqual(role(next.rows).callbacks.filter(c=>c.kind==='mixed').map(c=>c.name),['interactionSources']);
assert.equal(next.open,prior.open+1-drawer.length-worker.length);

// Bind the test doubles to functions from the emitted page, and refuse
// a mutation of the digest or owner location of each approved function.
const code=child.assets[page].bodyText,ast=parse(code,{ecmaVersion:'latest',sourceType:'module',locations:true});
const check=primitiveReviewSnapshot(child),bare=structuredClone(next.rows);
for(const r of bare)for(const c of r.callbacks)delete c.reviewed;
const pristine=structuredClone(bare);
check(page,pristine,ast);
assert.deepEqual(pristine,next.rows);
const bodies=new Map();
function visit(x){
 if(Array.isArray(x))return x.forEach(visit);
 if(!x||typeof x.type!=='string')return;
 if(/Function/.test(x.type)){
  const part=code.slice(x.start,x.end);
  bodies.set(sha(part),part);
 }
 for(const v of Object.values(x))visit(v);
}
visit(ast);
const fn={};
for(const [,entry,name,h,category,owner] of added){
 const row=next.rows.find(r=>r.entry===entry);
 const hits=row.callbacks.flatMap((c,i)=>c.name===name&&c.sha256===h&&c.reviewed?.owner===owner?[i]:[]);
 assert.equal(hits.length,1);
 assert.equal(row.callbacks[hits[0]].reviewed.category,category);
 assert.ok(bodies.has(h),name);
 fn[name]=env=>new Function(...Object.keys(env),'const value=('+bodies.get(h)+');return value;')(...Object.values(env));
 for(const change of [{line:0},{sha256:'0'.repeat(64)}]){
  const altered=structuredClone(bare);
  Object.assign(role(altered).callbacks[hits[0]],change);
  assert.throws(()=>check(page,altered,ast),change.sha256?/Unreviewed host helper/:/Moved host helper/);
 }
}
const desc={op:'custom'},state={lastSchema:{operationVocabulary:[{op:'other'},desc]}};
assert.equal(fn.described({state})('custom'),desc);
assert.equal(fn.described({state})('missing'),undefined);
assert.equal(fn.described({state:{}})('custom'),undefined);
const receipt=fn.readInteractionReceipt({});
assert.equal(receipt({receipt:'selected'},{unused:true,selected:false}),false);
assert.throws(()=>receipt({receipt:'inherited'},Object.create({inherited:true})),/Unknown/);
const publicKeyRaw=Symbol('public');
assert.deepEqual(await fn['custody.open']({ensureLocalCustodyKey:async()=>({publicKeyRaw,extra:true})})(),{publicKeyRaw});
const ops=[{op:'custom'}];
const evaluate=fn['graph.evaluate']({flowRules:{queries:{evaluate:'ask',evaluateResult:'answer'}},
 gql:async(q,vars)=>{assert.equal(q,'ask');assert.equal(vars.ops,ops);return {answer:desc}}});
assert.equal(await evaluate(ops),desc);
const trace=[],step={service:'demo'},promise=Promise.resolve('done');
const dispatch=fn.runInteractionService({flowRules:{servicePolicies:{demo:{direct:true,checksQueue:true}}},
 reviewedProposal:()=>desc,flowStep:(name,context)=>{trace.push(name);if(name==='queue')assert.equal(context.current,desc)}});
const call=services=>dispatch(services,step,k=>{assert.equal(k,'args');return [ops]},()=>({}),desc,'first',()=>publicKeyRaw);
assert.equal(call({demo:x=>{assert.equal(x,ops);trace.push('call');return promise}}).promise,promise);
assert.deepEqual(trace,['direct','queue','call']);
assert.throws(()=>call(Object.create({demo:()=>promise})),/Unknown/);
const env={flowRules:{limits:{expression:3}},own:(x,k)=>Object.hasOwn(x,k),parameters:{x:'a'},
 lookup:(o,k)=>o[k],sources:{flag:()=>false},selectOperationTemplate:x=>[x]};
const value=fn.value(env);
assert.deepEqual(value({choose:{read:'flag'},yes:{parse:'bad'},no:{template:{parameter:'x'}}}),['a']);
assert.throws(()=>value([[[[1]]]]),/depth/);
console.log('Three model and guard changes verified, 14 site mutations rejected.',next.sites.length,'reviewed,',next.open,'open.');
