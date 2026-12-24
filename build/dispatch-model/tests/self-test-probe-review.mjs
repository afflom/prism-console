// Independent review of the 5 browserSamples callbacks on --self-test
// (9962ec63): probeSources.flow, setupPlace, probeValue, probeAct, and
// runInPrismTestnet. Exercises every operator and edge case with opaque
// sentinels, replays the served interpreter under a substituted probes model,
// runs a real Chromium DOM/flow/intent verification when Chromium is present,
// and checks 10 digest/location negative controls plus isolation from 7199852d.
//   node tests/self-test-probe-review.mjs
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {selfTestProbeSites} from '../verifier/self-test-probe-sites.mjs';
import {selfTestImage,sharedInteractionsImage} from '../verifier/proposal-decisions.mjs';

const page='/manager-app.js';
const sha=x=>createHash('sha256').update(x).digest('hex');
function loadBundle(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin,name);
 return JSON.parse(raw);
}
const parent=loadBundle('shared-interactions',sharedInteractionsImage);
const bundle=loadBundle('self-test',selfTestImage);
const text=bundle.assets[page].bodyText;
const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
const decl=name=>{
 const hits=tree.body.map(n=>n.declaration??n).filter(n=>(n.id??n.declarations?.[0]?.id)?.name===name);
 assert.equal(hits.length,1,'missing '+name);
 return text.slice(hits[0].start,hits[0].end);
};

// 1. Inventory, exact bindings, isolation from 7199852d, and 10 negative controls.
const before=runtimeReview(parent);
const after=runtimeReview(bundle);
const parentProbesRow=before.callbacks.modules.find(m=>m.path===page).rows.find(r=>r.entry==='browserSamples');
assert.ok(parentProbesRow.callbacks.filter(c=>!c.reviewed).length>0,'7199852d must remain unaffected');
for(const [entry,name,pin] of selfTestProbeSites){
 assert.ok(!before.callbacks.modules.find(m=>m.path===page).rows.find(r=>r.entry===entry)
  .callbacks.some(c=>c.reviewed&&c.name===name&&c.sha256===pin),'7199852d gained '+name);
}

const rows=after.callbacks.modules.find(m=>m.path===page).rows;
const probesRow=rows.find(r=>r.entry==='browserSamples');
assert.equal(probesRow.callbacks.filter(c=>!c.reviewed).length,0,'browserSamples must have 0 open callbacks');
assert.equal(probesRow.mixed,0);
const edgeOpen=after.callbacks.modules.find(m=>m.path==='/artifacts/edge-translator-shim.js').rows
 .filter(r=>r.classification.category==='model-target')
 .reduce((n,r)=>n+r.callbacks.filter(c=>!c.reviewed).length,0);
assert.equal(edgeOpen,0);
// Custody (2, 4443053) and setup (5, 0cffb61) are already bound -> 0 open total.
assert.equal(rows.find(r=>r.entry==='ensureLocalCustodyKey').callbacks.filter(c=>!c.reviewed).length,0);
assert.equal(rows.find(r=>r.entry==='runCrossOsUserInteropCheck').callbacks.filter(c=>!c.reviewed).length,0);
assert.equal(after.decisions.counts.modelTargetCallbacks,0);
assert.equal(after.callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed))).length,775);

const bare=structuredClone(rows);
for(const row of bare)for(const site of row.callbacks)delete site.reviewed;
const snap=primitiveReviewSnapshot(bundle);
snap(page,structuredClone(bare),tree);
for(const [entry,name,pin,category,[owner]] of selfTestProbeSites){
 const rIdx=rows.findIndex(r=>r.entry===entry);
 const cIdx=rows[rIdx].callbacks.findIndex(c=>c.name===name&&c.sha256===pin&&c.reviewed?.owner===owner);
 assert.ok(cIdx>=0,'missing bound site '+entry+' '+name+' '+owner);
 assert.equal(rows[rIdx].callbacks[cIdx].reviewed.category,category);
 for(const mutate of [c=>c.sha256='0'.repeat(64),c=>c.line=0]){
  const copy=structuredClone(bare);
  mutate(copy[rIdx].callbacks[cIdx]);
  assert.throws(()=>snap(page,copy,tree),/Unreviewed host helper|Moved host helper/);
 }
}

// 2. Unit review of all 5 callbacks with opaque sentinels and adversarial cases.
const S1=Symbol('s1'),S2=Symbol('s2'),S3=Symbol('s3'),calls=[];
const mark=k=>(...a)=>{calls.push([k,...a]);return Symbol.for('r:'+k)};
const probeMarker={kind:'probes'};
const flowPorts={deskRun:(...a)=>{calls.push(['deskRun',...a]);return S1},probes:probeMarker};
const probeSourcesOnly=Function(...Object.keys(flowPorts),
 decl('probeSources').replace(/^const probeSources=/,'return ')+';'
)(flowPorts.deskRun,flowPorts.probes);
assert.equal(probeSourcesOnly.flow({model:S2,extra:S3},'zero'),S1);
assert.deepEqual(calls.pop(),['deskRun','zero',{model:S2,extra:S3,args:[]},probeMarker]);
assert.equal(probeSourcesOnly.flow({model:S2},'one',S3),S1);
assert.deepEqual(calls.pop(),['deskRun','one',{model:S2,args:[S3]},probeMarker]);
assert.equal(probeSourcesOnly.flow({k:1},'many',S1,S2,S3),S1);
assert.deepEqual(calls.pop(),['deskRun','many',{k:1,args:[S1,S2,S3]},probeMarker]);

const setupPlace=Function('requireMatch','journeyText',decl('setupPlace')+'\nreturn setupPlace;')(
 (ok,msg)=>{if(!ok)throw Error(msg)},
 (tpl,f)=>tpl.replace(/\{(\w+)\}/g,(_,k)=>String(f[k]??''))
);
const placeFacts={desk:{stores:['alpha','beta'],keys:{alpha:'a:{id}',beta:'b:fixed'}},id:'42'};
assert.equal(setupPlace('alpha',placeFacts),'a:42');
assert.equal(setupPlace('beta',placeFacts),'b:fixed');
for(const bad of ['gamma','toString','constructor','__proto__','hasOwnProperty',undefined,null,'']){
 assert.throws(()=>setupPlace(bad,placeFacts),/Unknown place/);
}

const elSentinel=Symbol('el');
const pvPorts={
 config:{cfgA:S1},
 OP_TEMPLATES:{tplA:S2},
 extractStreamEntities:mark('entities'),
 browserSamples:mark('samples'),
 evaluateBrowserProbe:mark('evaluated'),
 evaluateDiagnostic:mark('diagnosed'),
 summarizeJourneys:mark('summed'),
 el:elSentinel,
 installedInteractions:new Map([['k1',S1],['k2',S2]]),
 rowControls:S3
};
const probeValue=Function(...Object.keys(pvPorts),decl('probeValue')+'\nreturn probeValue;')(...Object.values(pvPorts));
assert.equal(probeValue('setting',['cfgA']),S1);
assert.equal(probeValue('template',['tplA']),S2);
assert.equal(probeValue('entities',[S1,S2]),Symbol.for('r:entities'));
assert.deepEqual(calls.pop(),['entities',S1,S2]);
const m1=probeValue('cache',[]),m2=probeValue('cache',[]);
assert.ok(m1 instanceof Map&&m2 instanceof Map&&m1!==m2&&m1.size===0);
assert.equal(probeValue('samples',[S1,S2]),Symbol.for('r:samples'));
assert.deepEqual(calls.pop(),['samples',S1,S2]);
assert.equal(probeValue('evaluated',[S1,S2]),Symbol.for('r:evaluated'));
assert.deepEqual(calls.pop(),['evaluated',S1,S2,elSentinel]);
assert.equal(probeValue('diagnosed',[S1,S2,S3]),Symbol.for('r:diagnosed'));
assert.deepEqual(calls.pop(),['diagnosed',S1,S2,S3]);
assert.equal(probeValue('summed',[S1,S2,S3]),Symbol.for('r:summed'));
assert.deepEqual(calls.pop(),['summed',S1,S2,S3]);
assert.deepEqual(probeValue('bound',[]),[S1,S2]);
assert.equal(probeValue('controls',[]),S3);
assert.throws(()=>probeValue('unknown',[]),/Unknown editor value unknown/);

const paPorts={
 compileLiveBundlesInPrism:async()=>mark('compiled')(),
 workspaceRequest:async(...a)=>mark('workspace')(...a),
 runCrossOsUserInteropCheck:async()=>mark('peer')(),
 openBrowserUri:async(...a)=>mark('browse')(...a),
 loadSchemaStudio:async()=>mark('studio')(),
 observeJourney:async(...a)=>mark('observe')(...a)
};
const probeAct=Function(...Object.keys(paPorts),decl('probeAct')+'\nreturn probeAct;')(...Object.values(paPorts));
assert.equal(await probeAct('compiled',[]),Symbol.for('r:compiled'));
assert.deepEqual(calls.pop(),['compiled']);
assert.equal(await probeAct('workspace',[S1]),Symbol.for('r:workspace'));
assert.deepEqual(calls.pop(),['workspace',S1]);
assert.equal(await probeAct('peer',[]),Symbol.for('r:peer'));
assert.deepEqual(calls.pop(),['peer']);
assert.equal(await probeAct('browse',[[S1,true,null,false]]),Symbol.for('r:browse'));
assert.deepEqual(calls.pop(),['browse',S1,true,null,false]);
assert.equal(await probeAct('studio',[]),Symbol.for('r:studio'));
assert.deepEqual(calls.pop(),['studio']);
assert.equal(await probeAct('observe',[S1,S2]),Symbol.for('r:observe'));
assert.deepEqual(calls.pop(),['observe',S1,S2]);
const cache=new Map();let count=0;
assert.equal(await probeAct('once',[cache,'k',()=>{count++;return S1}]),S1);
assert.equal(await probeAct('once',[cache,'k',()=>{count++;return S2}]),S1);
assert.equal(count,1);
let rejCount=0;
const rej=Promise.reject(Error('boom-async'));rej.catch(()=>{});
await assert.rejects(()=>probeAct('once',[cache,'rej',()=>{rejCount++;return rej}]),/boom-async/);
await assert.rejects(()=>probeAct('once',[cache,'rej',()=>{rejCount++;return Promise.resolve('nope')}]),/boom-async/);
assert.equal(rejCount,1);
await assert.rejects(()=>probeAct('once',[cache,'sync',()=>{throw Error('boom-sync')}]),/boom-sync/);
assert.equal(cache.has('sync'),false,'sync throw must not poison cache');
const dst={a:1};
assert.equal(await probeAct('assign',[dst,{b:2,a:3}]),dst);
assert.deepEqual(dst,{a:3,b:2});
await assert.rejects(()=>probeAct('nope',[]),/Unknown editor act nope/);

const runEntry=Function('deskRun','probes',decl('runInPrismTestnet')+'\nreturn runInPrismTestnet;')(
 (...a)=>{calls.push(['runEntry',...a]);return Promise.resolve(S3)},probeMarker
);
assert.equal(await runEntry(),S3);
assert.deepEqual(calls.pop(),['runEntry','run',{},probeMarker]);

// 3. End-to-end replay of the served runInPrismTestnet + deskRun + flow +
// probeValue + probeAct under a substituted probes model (renamed keys, codes,
// texts, digest slice, open args, compile view).
const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
const customProbes=structuredClone(source.runtime.browserProbes);
customProbes.intents={measure:'altAll',digest:[0,10],unbound:'ALT_UNB',mismatch:'ALT_MIS',detail:'{prism}/{action}:{code}',separator:' | '};
customProbes.run={
 ...customProbes.run,
 summary:'alt-sum',output:'alt-out',running:'ALT_RUN',model:'/alt-model.json',
 changed:'ALT_CHANGED',incomplete:'ALT_NO_COMPILE',exception:'alt-exc',type:'alt.att.v1',
 unknown:'ALT_UNKNOWN',channel:'alt-ch',notice:'ALT:{text}',failed:'ALT_FAIL {names}'
};
customProbes.ports.article=[['','flow','open','uor://uor/prisms/patterns'],['hero','present','browser-stage','.reader-hero']];
customProbes.flows.open=[{do:['browse',['list','args.0','=true','=null','=true']]}];
customProbes.ports.build=['flow','compile','altView'];
const canonVal=x=>Array.isArray(x)?x.map(canonVal):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonVal(x[k])])):x;
const canon=x=>JSON.stringify(canonVal(x));
const rd=bytes=>'blake3:'+sha(Buffer.from(bytes));
const modelBody={
 controlPlaneSpecVersion:'9.9',
 browserMeasurements:{
  m1:['build',{ok:'test.ok'}],
  m2:['article',{hero:'hero'}]
 },
 builtInPrisms:[{prism:'p1',uri:'uor://p1',intentContract:{actions:{opMissing:'0'.repeat(10)},rowActions:{}}}],
 elementBindings:{},
 userJourneys:[
  {id:'J-PROBE',probe:{sample:['m1','m2'],checks:[['ok','equals',true]],description:['OK']}},
  {id:'J-UNKNOWN',probe:{sample:['doesNotExist'],checks:[['ok','equals',true]],description:['X']}},
  {id:'J-INTENT',probe:{sample:[],checks:[['altAll','equals',true]],description:['I']}}
 ]
};
const uiModel={...modelBody,modelKappa:rd(new TextEncoder().encode(canon(modelBody)))};
const subLog=[],writtenTxt={};
const e2eNames=['deskRun','deskValue','deskAct','deskWays','deskPut','graphValue','journeyIs','journeyText','handoffRule','setupValue','setupAct','setupPlace','probeValue','probeAct','probePick','probeFetch','probeGraph','probeSources','probePort','browserSamples','probeProject','evaluateBrowserProbe','runInPrismTestnet'];
const e2ePorts={
 probes:customProbes,desk:{},setup:{},editor:{},state:{},config:{modelKappa:uiModel.modelKappa,consoleVersion:'9.9.9',authoring:{}},reviewProtocol:{},
 workspaceGuards:{},releaseChecks:{},handoffIdentity:null,privateHeader:null,privateUpload:null,recoveredPrivatePart:null,committedPrivatePart:null,confirmedBytes:null,confirmedHeader:null,isReceipt:()=>false,
 el:()=>({querySelector:()=>({})}),txt:(id,v)=>{writtenTxt[id]=v},pushNotification:(ch,t)=>subLog.push(['notice',ch,t]),
 fetch:async u=>{subLog.push(['fetch',u]);return {ok:true,json:async()=>uiModel,text:async()=>JSON.stringify(uiModel)}},
 compileLiveBundlesInPrism:async()=>({source:'ALT_SRC',uorKernelBundle:{},prismAppBundle:{}}),
 workspaceRequest:async req=>{subLog.push(['workspace',req]);return {parentRevision:'rev-alt',ok:true}},
 openBrowserUri:async(...a)=>{subLog.push(['open',...a]);return 'opened'},
 loadSchemaStudio:async()=>null,runCrossOsUserInteropCheck:async()=>null,extractStreamEntities:()=>({entries:[]}),
 observeJourney:async()=>null,evaluateDiagnostic:(_,j)=>({id:j.id,pass:true,detail:'d'}),
 summarizeJourneys:(m,rows)=>({type:'alt.att.v1',passed:rows.filter(r=>r.pass).length,total:rows.length,allPassed:rows.every(r=>r.pass),results:rows}),
 installedInteractions:new Map(),rowControls:{},OP_TEMPLATES:{},
 releaseDigest:rd,UOR_TE:new TextEncoder(),canonJsonStr:canon,
 setupStep:()=>{},deskStep:()=>{},journeyStep:()=>{},
 requireMatch:(ok,m)=>{if(!ok)throw Error(m)},sameRecord:(a,b)=>JSON.stringify(a)===JSON.stringify(b),
 cmpSemver:()=>0,proposalLogIndex:()=>0,b64e:b=>Buffer.from(b).toString('base64'),b64d:s=>new Uint8Array(Buffer.from(s,'base64')),
 b64u:b=>Buffer.from(b).toString('base64url'),b64uD:s=>new Uint8Array(Buffer.from(s,'base64url'))
};
const e2e=Function(...Object.keys(e2ePorts),e2eNames.map(decl).join('\n')+'\nreturn {runInPrismTestnet};')(...Object.values(e2ePorts));
const rep=await e2e.runInPrismTestnet();
assert.equal(rep.type,'alt.att.v1');
assert.equal(rep.allPassed,false);
assert.deepEqual(subLog.filter(([k])=>k==='open'),[['open','uor://uor/prisms/patterns',true,null,true]],JSON.stringify({rep,subLog}));
assert.deepEqual(subLog.filter(([k])=>k==='workspace'),[['workspace',{view:'altView',expectedSource:'ALT_SRC'}]]);
assert.equal(rep.results.find(r=>r.id==='J-UNKNOWN').detail,'ALT_UNKNOWN');
assert.equal(rep.results.find(r=>r.id==='J-INTENT').detail,'p1/opMissing:ALT_UNB');
assert.equal(subLog.find(([k])=>k==='notice')[1],'alt-ch');
assert.ok(writtenTxt['alt-sum'].includes('FAIL'));

// 4. Real Chromium check (local document, zero external traffic).
const chromiumPath='/home/alex/.cache/ms-playwright/chromium-1194/chrome-linux/chrome';
let chromiumChecked=false;
if(existsSync(chromiumPath)){
 const {chromium}=await import('playwright');
 const browser=await chromium.launch({executablePath:chromiumPath,headless:true});
 try{
  const pageObj=await browser.newPage();
  await pageObj.route('**/*',route=>route.request().url()==='http://127.0.0.1/review'
   ?route.fulfill({contentType:'text/html',body:'<div id="host" data-role="nav"><span class="hit">ok</span><a class="uor-link" data-uor-opm="Open->Home">h</a></div>'})
   :route.abort());
  await pageObj.goto('http://127.0.0.1/review');
  const domResult=await pageObj.evaluate(({code,probes})=>{
   const config={x:'cfg-val'};
   const state={s:'st-val'};
   const el=id=>document.getElementById(id);
   const deskRun=(name,ctx,plan)=>({via:'flow',name,hasModel:!!ctx.model,args:ctx.args,samePlan:plan===probes});
   const probeSources=new Function('config','state','el','deskRun','probes','probePick','probeFetch','probeGraph','extractStreamEntities',
    code.replace(/^const probeSources=/,'return ')+';'
   )(config,state,el,deskRun,probes,v=>v,async()=>{},async()=>{},()=>({entries:[]}));
   return {
    attr:probeSources.attribute({},'host','data-role'),
    present:probeSources.present({},'host','.hit'),
    count:probeSources.count({},'host','.uor-link'),
    each:probeSources.each({},'a.uor-link',{op:'data-uor-opm'}),
    written:probeSources.written({},['class="'],['hit','missing']),
    stored:probeSources.stored({},'uor.review.',{ok:1}),
    flow:probeSources.flow({model:true},'compile','bundle')
   };
  },{code:decl('probeSources'),probes:source.runtime.browserProbes});
  assert.deepEqual(domResult,{
   attr:'nav',present:true,count:1,each:[{op:'Open->Home'}],
   written:[{found:true},{found:false}],stored:true,
   flow:{via:'flow',name:'compile',hasModel:true,args:['bundle'],samePlan:true}
  });
  chromiumChecked=true;
 }finally{await browser.close();}
}
console.log(JSON.stringify({reviewed:5,browserSamplesOpen:0,negativesRefused:10,substitutedModelPassed:true,chromiumChecked,openRemaining:after.decisions.counts.modelTargetCallbacks}));
