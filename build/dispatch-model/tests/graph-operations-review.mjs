// Independent review of the reviewed-release attachment in the served console:
// checkedGraphOperations, attachSuccessor, admittedReceipt and stageParts.
// Runs the served functions on random damage and compares each answer with the
// conditions written out again below. The graph is evaluated by the kernel; the
// revision binding and the successor reply are fixtures. No release writes.
//   node tests/graph-operations-review.mjs [sessions] [part/of]
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {operations} from './testnet-input.mjs';
import {canonical} from '../verifier/canonical.mjs';

const file='build/handoff-transaction.json',pin='1b67562fdfb03ce257154b2e1ae71c517302b4833ea36176a16c2531d5a600b1';
const args=process.argv.slice(2),N=Number(args.find(a=>/^\d+$/.test(a))??4000);
const sha=x=>createHash('sha256').update(x).digest('hex'),digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex'),hash=x=>digest(canonical(x));
const raw=readFileSync(file);assert.equal(sha(raw),pin);
const image=JSON.parse(raw),script=image.assets['/manager-app.js'].bodyText,clone=structuredClone;
const model=JSON.parse(image.assets[sourcePath].bodyText).runtime.handoffReview;
const config=JSON.parse(image.assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]);

// ---- the served functions, in one context for each version of the model
const names=['UOR_TE','UOR_B3_IV','UOR_B3_PERM','uorBlake3Hex','canonJsonStr','uorSha256Hex','releaseDigest','sameRecord','requireMatch','attachSuccessor',
 'admittedReceipt','admittedSuccessors','handoffModel','graphValue','handoffRule','reviewStep','testnetReview','coversStandards','checkedGraphOperations','partitionPlan','stageParts'];
const nodes=parse(script,{sourceType:'module',ecmaVersion:'latest'}).body.filter(n=>names.includes(n.id?.name??n.declarations?.[0]?.id?.name));
assert.equal(nodes.length,names.length);
const isModel=n=>n.declarations?.[0]?.id?.name==='handoffModel';
function serve(changed=model){
 const text=nodes.map(n=>isModel(n)?'const handoffModel='+JSON.stringify(changed)+';':script.slice(n.start,n.end)).join('\n');
 const world={testnet:config.testnet,version:config.releaseMeta.specVersion},ctx=createContext({config:{get testnet(){return world.testnet},releaseMeta:{get specVersion(){return world.version}}},structuredClone,crypto:webcrypto,TextEncoder,Uint8Array,buildBearer:async()=>'fixture',
  fetch:(...a)=>world.fetch(...a),mcpCall:(...a)=>world.call(...a)});
 return Object.assign(world,runInContext(text+'\n;({checkedGraphOperations,admittedReceipt,replayLedgers,testnetReview,stageParts,partitionPlan})',ctx));
}
{const n=nodes.find(isModel);assert.deepEqual(JSON.parse(script.slice(n.start,n.end).replace(/^const handoffModel=/,'').replace(/;$/,'')),model)}

// ---- a valid session
const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const {structuredContent:graph}=await (await boot(host,wasmBytes,assets,false))({operations},'prism_verify_testnet');
const witness='/artifacts/standards-conformance-witness.json',transcript='/artifacts/capability-conformance-transcript.json',catalogPath='/artifacts/standards-catalog.json';
const kernelSha256=sha('kernel'),parentRevision=digest('parent'),ledger='ab'.repeat(32);
const profiles=['a','b'].map(id=>({id,authority:'authority '+id,validatorIntegrity:digest(id)}));
const standards={allPassed:true,verifiedCount:2,failedChecks:0,contradictions:[],verifications:profiles.map(p=>({standardId:p.id,authority:p.authority,validatorIntegrity:p.validatorIntegrity,
 passedChecks:3,negativeChecks:2,failedChecks:0,conformance:'full'}))};
const documents=[JSON.stringify({type:'uor.standards-conformance-witness.v1',kernelSha256,...standards}),JSON.stringify({type:'uor.capability-conformance-transcript.v1',kernelSha256,allChecksPassed:true,negativeTestsFailed:0})];
const {testnetReview:T}=serve(),{contract:C,policy:P,expected:X,graphFields}=clone(T);
const pickAll=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o?.[k]]));
function release(docs){
 const all={[witness]:{bodyText:docs[0]},[transcript]:{bodyText:docs[1]},[catalogPath]:{bodyText:JSON.stringify({standards:profiles})}};
 const outputs=Object.fromEntries(Object.entries(all).map(([k,v])=>[k,digest(v.bodyText)])),bundle={assets:all},text=JSON.stringify(bundle);
 const reviewSubject={bundleBlake3:digest(text),sourceBlake3:digest('source'),kernelSha256,parentRevision,evidence:[witness,transcript],outputsBlake3:hash(outputs)};
 const checkpoint={operations:[]};
 return {bundle,checkpoint,plan:{binding:{ruleTableKappa:graph.ruleTableKappa,targetVersion:graph.specVersion}},
  receipt:{bundleBlake3:reviewSubject.bundleBlake3,sourceBlake3:reviewSubject.sourceBlake3,baseSource:digest('base'),kernel:{sha256:kernelSha256},parentRevision,reviewSubject,
   app:{modelKappa:digest('app')},checkpointBlake3:hash(checkpoint),releaseReady:false,reviewSubjectBlake3:hash(reviewSubject),outputs,bundleBytes:Buffer.byteLength(text)}};
}
const pending=['s','c'].map(note=>JSON.stringify({type:'uor.verification-pending.v1',note}));
// What an honest server answers for a release and the documents it holds.
function finished(rel,docs){
 const next=clone(rel.bundle),outputs={...rel.receipt.outputs};
 for(const [i,path] of [witness,transcript].entries()){if(next.assets[path])next.assets[path].bodyText=docs[i];outputs[path]=digest(String(docs[i]))}
 const text=JSON.stringify(next);
 return {finalBundleSha256:sha(text),finalReviewSubjectBlake3:hash({...rel.receipt.reviewSubject,bundleBlake3:digest(text),outputsBlake3:hash(outputs)})};
}
function lookupOf(rel){return {parentRevision:rel.receipt.parentRevision,reviewSubjectBlake3:rel.receipt.reviewSubjectBlake3,bundleSha256:sha(JSON.stringify(rel.bundle))}}
function valid(){
 const input=release(pending),r=input.receipt;
 const reply={...clone(graph),bundleBlake3:r.bundleBlake3,sourceBlake3:r.sourceBlake3,reviewSubjectBlake3:r.reviewSubjectBlake3,kernelSha256,checkpointBlake3:r.checkpointBlake3,
  parentRevision,modelKappa:r.app.modelKappa,standards:clone(standards)};
 reply.replay={matched:true,evaluators:['installed','candidate'],graphBlake3:hash(pickAll(reply,graphFields)),standardsBlake3:hash(reply.standards)};
 return {input,batch:clone(operations),answer:{structuredContent:reply},ledger,ok:true,received:ledger,type:'application/json',
  testnet:clone(config.testnet),version:config.releaseMeta.specVersion,body:{...lookupOf(input),documents:[...documents],standards:{...clone(standards),independent:true},...finished(input,documents)},evaluating:[],reviewing:[]};
}

// ---- the conditions again, in my own words
const has=(o,k)=>o!==null&&typeof o==='object'&&Object.hasOwn(o,k);
const eq=(a,b)=>a!==undefined&&a!==null&&b!==undefined&&canonical(a)===canonical(b);
const parsed=t=>{try{return JSON.parse(t)}catch{return undefined}};
const covers=(o,want)=>o!=null&&Object.entries(want).every(([k,v])=>has(o,k)&&v!==undefined&&canonical(o[k])===canonical(v));
const HEX=/^[0-9a-f]{64}$/;
// A value it cannot even read is a reason to refuse.
function allowed(w){try{return judge(w)}catch(e){if(e instanceof TypeError)return 'shape';throw e}}
function judge(w){
 // The batch and the release as the user clicked, and as they stand after each reply.
 const start=w.input,ops=w.batch,why=[];
 const no=(name,bad)=>{if(bad)why.push(name)};
 const marks=o=>o?.op==='record_otel_signal'&&(o.prism==='testnet'||o.payload?.prism==='testnet');
 if(!Array.isArray(ops)||!ops.length||ops.some(marks))return 'operations';
 const mid=after(w,'evaluating'),end=after(w,'evaluating','reviewing'),v=w.answer?.structuredContent;
 const inv=Array.isArray(v?.plantedDefectInventory)?v.plantedDefectInventory:[];
 no('testnet',w.answer?.isError||!eq(w.testnet,P)||!eq(w.version,X.specVersion)||!eq(mid.batch,ops)||!covers(v,X)||!eq(v?.operationsKappa,hash(ops))||inv.length!==53||hash(inv)!==X.batteryRevision||
  hash(inv.slice(0,52).map(x=>x?.caseKappa??null))!==P.definitions);
 if(why.length)return why[0];
 const r=start.receipt,s=r.reviewSubject,facts=i=>({receipt:i.receipt,checkpoint:i.checkpoint,rule:i.plan?.binding?.ruleTableKappa,version:i.plan?.binding?.targetVersion});
 const steady=i=>canonical(facts(i))===canonical(facts(start));
 const bound={bundleBlake3:r.bundleBlake3,sourceBlake3:r.sourceBlake3,kernelSha256:r.kernel?.sha256,reviewSubjectBlake3:r.reviewSubjectBlake3,checkpointBlake3:r.checkpointBlake3,parentRevision:r.parentRevision,
  modelKappa:r.app?.modelKappa,ruleTableKappa:start.plan?.binding?.ruleTableKappa,specVersion:start.plan?.binding?.targetVersion};
 no('bundle',!steady(mid.input)||!covers(v,bound)||!covers(v.replay,{matched:true,evaluators:['installed','candidate']})||v.replay.graphBlake3!==hash(pickAll(v,graphFields))||
  !v.standards||v.replay.standardsBlake3!==hash(v.standards));
 if(why.length)return why[0];
 // The release that is sent for its successor: receipt as clicked, bundle as it stands now.
 const text=JSON.stringify(mid.input.bundle),look=lookupOf(mid.input);
 no('before',r.releaseReady!==false||!s||!eq(s.parentRevision,r.parentRevision)||!eq(s.kernelSha256,r.kernel?.sha256)||!eq(s.bundleBlake3,r.bundleBlake3)||s.bundleBlake3!==digest(text)||
  !eq(r.outputs,r.outputs)||s.outputsBlake3!==hash(r.outputs)||r.reviewSubjectBlake3!==hash(s));
 no('reply',w.ok!==true||typeof w.ledger!=='string'||!HEX.test(w.ledger)||w.received!==w.ledger||w.type!=='application/json');
 const b=w.body;
 no('lookup',!b||!eq(b.parentRevision,look.parentRevision)||!eq(b.reviewSubjectBlake3,look.reviewSubjectBlake3)||!eq(b.bundleSha256,look.bundleSha256)||!Array.isArray(b.documents)||b.documents.length!==2||
  !eq(s?.evidence,[witness,transcript]));
 if(why.length)return why[0];
 const kinds=['uor.standards-conformance-witness.v1','uor.capability-conformance-transcript.v1'];
 const [d,e]=b.documents.map((t,i)=>{
  const doc=typeof t==='string'?parsed(t):undefined,old=mid.input.bundle.assets[[witness,transcript][i]],was=typeof old?.bodyText==='string'?parsed(old.bodyText):undefined;
  no('document',!doc||typeof doc!=='object'||JSON.stringify(doc)!==t||was?.type!=='uor.verification-pending.v1'||doc.kernelSha256!==kernelNow(s)||doc.type!==kinds[i]||(doc.contradictions??[]).length!==0);
  return doc;
 });
 const o=b.standards;
 no('standards',o?.independent!==true||d?.allPassed!==true||['verifications','allPassed','verifiedCount','failedChecks'].some(k=>!has(o,k)||!has(d,k)||canonical(o[k])!==canonical(d[k]))||
  !has(o,'contradictions')||canonical(o.contradictions)!==canonical(d?.contradictions??[]));
 no('capabilities',e?.allChecksPassed!==true||e?.negativeTestsFailed!==0);
 if(why.length)return why[0];
 const done=finished({receipt:r,bundle:mid.input.bundle},b.documents);
 no('large',Buffer.byteLength(text)>8388607);
 no('final',b.finalBundleSha256!==done.finalBundleSha256||b.finalReviewSubjectBlake3!==done.finalReviewSubjectBlake3);
 no('change',!steady(end.input)||JSON.stringify(end.input.bundle)!==text||!eq(end.batch,ops));
 const list=parsed(mid.input.bundle.assets[catalogPath]?.bodyText??'')?.standards;
 no('covered',o?.allPassed!==true||o.failedChecks!==0||!eq(o.contradictions,[])||!Array.isArray(list)||!list.length||o.verifiedCount!==list.length||!Array.isArray(o.verifications)||o.verifications.length!==list.length||
  new Set(list.map(p=>p?.id)).size!==list.length||!list.every(p=>['id','authority','validatorIntegrity'].every(k=>typeof p?.[k]==='string'&&p[k])&&o.verifications.filter(x=>x&&x.standardId===p.id&&x.authority===p.authority&&
   x.validatorIntegrity===p.validatorIntegrity&&x.conformance==='full'&&x.failedChecks===0&&['passedChecks','negativeChecks'].every(k=>Number.isSafeInteger(x[k])&&x[k]>=1&&x[k]<=4095)).length===1));
 return why[0]??'';
}
const kernelNow=s=>s?.kernelSha256;
function after(w,...phases){const v={input:clone(w.input),batch:clone(w.batch)};for(const p of phases)for(const f of w[p])f(v);return v}

// ---- damage
let seed=1;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n)},one=a=>a[rnd(a.length)];
const values=[null,false,true,0,1,2,'','changed',[],{},'0'.repeat(64),[null]];
const remove=Symbol();
function leaves(o,at=[],out=[]){if(o&&typeof o==='object')for(const k of Object.keys(o)){out.push([...at,k]);leaves(o[k],[...at,k],out)}return out}
function put(o,path,value){const last=path.at(-1),into=path.slice(0,-1).reduce((x,k)=>x?.[k],o);if(!into||typeof into!=='object')return;if(value===remove){if(Array.isArray(into))into.splice(Number(last),1);else delete into[last]}else into[last]=clone(value)}
const spot=o=>{const all=leaves(o),short=all.filter(p=>!p.includes('plantedDefectInventory'));return one(rnd(8)?short:all)};
const other=()=>rnd(4)?one(values):remove;
const seal=v=>{if(v?.replay&&typeof v.replay==='object')Object.assign(v.replay,{graphBlake3:hash(pickAll(v,graphFields)),standardsBlake3:hash(v.standards)})};
const damage={
 input:w=>put(w.input,spot(w.input),other()),
 batch:w=>{const k=rnd(4);if(!k)w.batch=one([[],{},null]);else if(k===1)w.batch.push(clone(one([C.signal,{op:C.signal.op,payload:{prism:'testnet'}},{op:C.signal.op,prism:'testnet'},{op:C.signal.op,prism:'otel',payload:{}}])));else put(w.batch,spot(w.batch),other());
  if(rnd(4)){const v=w.answer.structuredContent;v.operationsKappa=hash(w.batch);seal(v)}},
 installed:w=>{if(rnd(2))put(w.testnet,spot(w.testnet),other());else w.version=one(['1.51.0',null,''])},
 failed:w=>{w.answer.isError=true},
 answer:w=>put(w.answer,rnd(12)?['structuredContent',...spot(w.answer.structuredContent)]:one([['structuredContent'],['isError']]),other()),
 replay:w=>{const v=w.answer.structuredContent;put(v,spot(v),other());seal(v)},
 transport:w=>{const k=one(['ok','ledger','received','type']);w[k]=k==='ok'?false:one([null,'','a'.repeat(63),'A'.repeat(64),'cd'.repeat(32),'text/html'])},
 both:w=>{w.ledger=w.received=one([null,'','a'.repeat(63),'A'.repeat(64),'cd'.repeat(32)])},
 body:w=>put(w.body,spot(w.body),other()),
 // A server that lies consistently: new documents, new verdict, right hashes.
 documents:w=>{const i=rnd(2),d=JSON.parse(w.body.documents[i]);put(d,rnd(4)?spot(d):['contradictions'],other());if(!i&&rnd(3))for(const k of ['verifications','allPassed','verifiedCount','failedChecks','contradictions'])if(has(d,k))w.body.standards[k]=clone(d[k]);w.body.documents[i]=JSON.stringify(d,null,rnd(6)?0:1);Object.assign(w.body,finished(w.input,w.body.documents))},
 // A release that was rebuilt after the change, with right hashes and a right reply.
 rebuilt:w=>{const k=rnd(6),{input:i}=w,r=i.receipt,s=r.reviewSubject;
  if(k===0)i.bundle.assets[one([witness,transcript])].bodyText=one(['{}','null','x','{"type":"uor.verification-pending.v2"}']);
  if(k===1)i.bundle.assets[catalogPath].bodyText=JSON.stringify({standards:one([[],[profiles[0]],[profiles[0],profiles[0]],[profiles[0],{...profiles[1],authority:'other'}],[...profiles,{id:'c'}],{}])});
  if(k===2)s.evidence=one([[transcript,witness],[witness],[witness,transcript,catalogPath]]);
  if(k===3)s.kernelSha256=sha('other');
  if(k===4)r.releaseReady=one([true,null,0]);
  if(k===5)s.parentRevision=digest('other');
  const text=JSON.stringify(i.bundle);for(const p of Object.keys(i.bundle.assets))r.outputs[p]=digest(i.bundle.assets[p].bodyText);
  if(rnd(8))s.outputsBlake3=hash(r.outputs);if(rnd(8))s.bundleBlake3=digest(text);if(rnd(8))r.bundleBlake3=digest(text);if(rnd(8))r.reviewSubjectBlake3=hash(s);
  const v=w.answer.structuredContent;Object.assign(v,{bundleBlake3:r.bundleBlake3,reviewSubjectBlake3:r.reviewSubjectBlake3});
  Object.assign(w.body,lookupOf(i),finished(i,w.body.documents))},
 row:w=>{const d=JSON.parse(w.body.documents[0]),x=one(d.verifications);x[one(Object.keys(x))]=one([0,-1,4095,4096,1.5,'full','partial',true,null]);w.body.standards.verifications=clone(d.verifications);w.body.documents[0]=JSON.stringify(d);Object.assign(w.body,finished(w.input,w.body.documents))},
 late:w=>{const phase=one(['evaluating','reviewing']),probe=clone({input:w.input,batch:w.batch}),at=spot(probe),path=at.length>1?at:['input','receipt','releaseReady'],value=other();w[phase].push(v=>put(v,path,value))},
 // Changed while the graph ran and changed back before the answer.
 returned:w=>{const path=['input','receipt','releaseReady'];w.evaluating.push(v=>{put(v,path,true);put(v,path,false)})}
};
const kinds=Object.keys(damage);
// One condition broken, and everything around it made to agree.
const echo=w=>{const {receipt:r}=w.input,v=w.answer.structuredContent;Object.assign(v,{bundleBlake3:r.bundleBlake3,kernelSha256:r.kernel.sha256,reviewSubjectBlake3:r.reviewSubjectBlake3});
 Object.assign(w.body,lookupOf(w.input),finished(w.input,w.body.documents))};
const docs=(w,i,change)=>{const d=JSON.parse(w.body.documents[i]);change(d);w.body.documents[i]=JSON.stringify(d);echo(w)};
const single=[
 w=>{w.input.bundle.assets['/extra.js']={bodyText:'changed'};echo(w)},
 w=>{w.input.receipt.bundleBlake3=digest('other');echo(w)},
 w=>{w.input.receipt.kernel.sha256=sha('other');echo(w)},
 w=>{w.input.receipt.reviewSubjectBlake3=digest('other');echo(w)},
 w=>{w.input.receipt.outputs['/extra.js']=digest('x');echo(w);},
 w=>{w.body.documents.push('{}')},
 w=>{const r=w.input.receipt;r.reviewSubject.evidence=[witness];r.reviewSubjectBlake3=hash(r.reviewSubject);echo(w);
  const next=clone(w.input.bundle);next.assets[witness].bodyText=documents[0];const text=JSON.stringify(next),outputs={...r.outputs,[witness]:digest(documents[0])};
  Object.assign(w.body,{finalBundleSha256:sha(text),finalReviewSubjectBlake3:hash({...r.reviewSubject,bundleBlake3:digest(text),outputsBlake3:hash(outputs)})})},
 w=>docs(w,0,d=>{d.failedChecks=1}),
 w=>docs(w,0,d=>{d.verifiedCount=3}),
 w=>{docs(w,0,d=>{d.allPassed=false})},
 w=>{w.body.standards.independent=false},
 w=>{const {input:i}=w,r=i.receipt,s=r.reviewSubject;i.bundle.assets['/large.txt']={bodyText:'x'.repeat(8388607)};r.outputs['/large.txt']=digest(i.bundle.assets['/large.txt'].bodyText);
  s.bundleBlake3=r.bundleBlake3=digest(JSON.stringify(i.bundle));s.outputsBlake3=hash(r.outputs);r.reviewSubjectBlake3=hash(s);echo(w)}
];
function session(n){if(n<0){const w=valid();single[-n-1](w);return {w,used:['single']}}seed=n*7919+17;const w=valid(),used=[];if(n%16)for(let k=1+rnd(2);k--;){const name=one(kinds);used.push(name);try{damage[name](w)}catch(e){if(!(e instanceof TypeError))throw e}}return {w,used}}

async function play(served,w){
 const live=clone({input:w.input,batch:w.batch}),before=live.input.receipt,seen=[];
 served.testnet=w.testnet;served.version=w.version;
 served.call=async(method,params,options)=>{
  seen.push(clone([method,params,options]));
  const answer=clone(w.answer);if(answer&&typeof answer==='object')served.replayLedgers.set(answer,w.ledger);
  for(const f of w.evaluating)f(live);
  return answer;
 };
 served.fetch=async(path,init)=>{
  const {headers,body,...rest}=init;seen.push(clone([path,rest,headers,JSON.parse(body)]));
  for(const f of w.reviewing)f(live);
  return {ok:w.ok,headers:{get:k=>({'x-prism-ledger':w.received,'content-type':w.type})[k]??null},json:async()=>clone(w.body)};
 };
 let result,error;
 try{result=clone(await served.checkedGraphOperations(live.batch,live.input))}catch(e){error=e}
 const now=live.input?.receipt,admitted=served.admittedReceipt(now);
 return {ok:!error,error:error?.message,type:error?.name,result,seen,admitted,before:served.admittedReceipt(before),live,copy:admitted&&served.admittedReceipt(clone(now)),
  edited:admitted&&(()=>{const was=now.releaseReady;now.releaseReady=true;const a=served.admittedReceipt(now);now.releaseReady=was;return a})()};
}

const served=serve(),tally={sessions:0,accepted:0,refused:0},reasons={},cases=[],[part,of]=(args.find(a=>/^\d+\/\d+$/.test(a))??'0/1').split('/').map(Number);
for(let n=-single.length;n<N;n++){
 cases.push(n);if(((n%of)+of)%of!==part)continue;
 tally.sessions++;const {w,used}=session(n),want=allowed(w),got=await play(served,w),tag=n+' '+used+' '+want+' '+got.error;
 assert.equal(got.ok,want==='',tag);
 if(got.ok){
  tally.accepted++;
  const end=got.live.input,done=clone(w.body);
  assert.equal(got.admitted&&!got.copy&&!got.edited,true,tag);
  assert.equal(end.receipt.reviewSubjectBlake3,done.finalReviewSubjectBlake3);assert.equal(sha(JSON.stringify(end.bundle)),done.finalBundleSha256);
  assert.equal(end.receipt.bundleBlake3,digest(JSON.stringify(end.bundle)));assert.equal(end.receipt.releaseReady,false);
  const {payload,...signal}=got.result.at(-1);
  assert.deepEqual(got.result.slice(0,-1),w.batch);assert.deepEqual({...signal,payload:{}},{...C.signal,payload:{}});
  assert.deepEqual(payload,{...C.signal.payload,...pickAll(w.answer.structuredContent,C.telemetry),standardsVerified:true,standardsVerifiedCount:done.standards.verifiedCount,standardsFailed:0,kernelSha256,kernelBundleBlake3:end.receipt.bundleBlake3},tag);
 }else{
  tally.refused++;reasons[want]=(reasons[want]??0)+1;
  // Nothing was admitted or replaced by a refused review.
  assert.equal(got.admitted||got.before,false,tag);
  assert.equal(canonical(got.live),canonical(after(w,...got.seen.length?['evaluating']:[],...got.seen.length>1?['reviewing']:[])),tag);
 }
 // One evaluation, and at most one lookup, with exactly the reviewed values.
 assert.ok(got.seen.length<=2);
 if(got.seen[0]){const [method,params,options]=got.seen[0];assert.equal(method,'tools/call');assert.equal(params.name,'prism_verify_testnet');assert.equal(canonical(params.arguments.operations),canonical(w.batch));assert.deepEqual(options,{requireAuth:true})}
 if(got.seen[1])assert.deepEqual(got.seen[1],['/reviewed-successor',{method:'POST',mode:'same-origin',credentials:'omit',cache:'no-store',redirect:'error'},{authorization:'fixture','content-type':'application/json'},lookupOf(after(w,'evaluating').input)],tag);
}
console.log(tally,reasons);

// ---- does every rule of these steps decide something?
const drop=[];
for(const name of ['operations','testnet','bundle','attachment','commit','standards']){const [error,...rules]=model.steps[name].split('|');rules.forEach((rule,i)=>drop.push([name+': '+rule,m=>{const left=rules.filter((_,j)=>j!==i);m.steps[name]=[error,...left.length?left:['is limits.fileParts 8192']].join('|')},left=>left]))}
for(const name of ['before','reply','lookup','document','standards','capabilities','final'])model.successor[name].forEach((rule,i)=>drop.push(['successor '+name+': '+rule,m=>m.successor[name].splice(i,1)]));
model.successor.standardsFields.forEach((f,i)=>drop.push(['successor standardsFields: '+f,m=>m.successor.standardsFields.splice(i,1)]));
const silent=[];
for(const [k,[label,edit]] of drop.entries()){
 if(k%of!==part)continue;
 const m=clone(model);edit(m);const weak=serve(m);let found=null;
 for(const n of cases.slice(0,1500)){const {w}=session(n),want=allowed(w);if(!want)continue;if((await play(weak,w)).ok){found=n;break}}
 if(found===null)silent.push(label);
}
console.log(drop.length,'rules,',silent.length,'never decide alone:',silent);

// ---- parts of a console file
const {stageParts,partitionPlan:plan}=served,utf=new TextDecoder('utf-8',{fatal:true}),pieces=['uor://','UOR://','uor:/','uor','://','a','Z9._-','é','😀','\n',' ','"','uor://uor/prisms/','uor://a.b-c_d','https://x'];
let cuts=0,over=0,overlaps=0;
// "uor://a" directly followed by another "uor://": the name of the first one swallows the second.
const joined=text=>/uor:\/\/[a-z0-9._-]*uor:\/\//i.test(text);
for(let n=0;n<20000;n++){
 if(n%of!==part)continue;
 seed=n*104729+3;let text='';for(let k=1+rnd(40);k--;)text+=one(pieces);
 const bytes=new TextEncoder().encode(text),limit=1+rnd(60),tokens=[...text.matchAll(/uor:\/\/[a-z0-9._-]*/gi)].map(m=>[Buffer.byteLength(text.slice(0,m.index)),Buffer.byteLength(text.slice(0,m.index+m[0].length))]);
 let parts;try{parts=stageParts('/manager-app.js',bytes,limit)}catch(e){assert.match(e.message,/Oversized indivisible item/);assert.ok(tokens.some(([a,b])=>b-a>limit)||limit<4||joined(text),text);over++;continue}
 assert.deepEqual(Buffer.concat(parts),Buffer.from(bytes));let at=0;
 for(const p of parts){assert.ok(p.length&&p.length<=limit);utf.decode(p);at+=p.length;if(at<bytes.length){cuts++;if(tokens.some(([a,b])=>a<at&&at<b)){assert.ok(joined(text),text+' at '+at);overlaps++}}}
}
console.log(cuts,'cuts,',over,'refused as indivisible,',overlaps,'inside a name that runs into the next one');
assert.ok(!joined(script));
const report={image:pin,...tally,reasons,rules:drop.length,neverDecideAlone:silent,partCuts:cuts,partRefusals:over,overlappingNames:overlaps};
assert.equal(capturedPosts.length,0);
console.log('report',JSON.stringify(report));
