// Independent review of roleLabel (54 open callbacks: 52 library + 2 mixed) on
// e78f20a3. Clears 34 strictly pure library shared adapters (386 -> 352 open on
// e78f20a3) and keeps 20 policy/workflow/dispatch callbacks (18 library + 2 mixed) open.
// Does not touch or review --interaction-dispatch bc231cc7.
//   node tests/interaction-helpers-review.mjs
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {classifyCallbacks,runtimeReview} from '../verifier/runtime-interface.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {openInteractionHelpers,reviewedInteractionHelpers} from '../verifier/interaction-helpers-review.mjs';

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
const row=appMod.rows.find(r=>r.entry==='roleLabel');
assert.equal(reviewedInteractionHelpers.length,34);
assert.equal(openInteractionHelpers.length,20);
assert.equal(review.decisions.counts.modelTargetCallbacks,352);
assert.equal(review.decisions.counts.genericCallbacks,626);

const openActual=row.callbacks.filter(c=>!c.category&&!c.reviewed)
 .map(c=>['roleLabel',c.name,c.sha256]);
assert.deepEqual(openActual,openInteractionHelpers,'roleLabel open callbacks mismatch');

for(const [,name,digest,category,[holder]] of reviewedInteractionHelpers){
 const node=tree.body.find(s=>(s.declaration??s).id?.name===holder);
 assert.ok(node,'Missing owner '+holder);
 const hits=row.callbacks.filter(c=>c.name===name&&c.sha256===digest&&
  offsetOf(c)>=node.start&&offsetOf(c)<node.end);
 assert.equal(hits.length,1,name+' '+digest);
 assert.equal(hits[0].kind,'library',name+' must be library');
 assert.equal(hits[0].reviewed?.category,category,name);
 assert.equal(hits[0].reviewed?.owner,holder,name);
}
const openGroup=review.decisions.modelTargets.find(g=>g.path===appPath&&g.entry==='roleLabel');
assert.deepEqual([openGroup.library,openGroup.mixed],[18,2]);

// 2. Pre-issuer isolation: none of the 34 sites are cleared on 352aa7f3.
const preBytes=readFileSync('build/combined-paths.json');
assert.equal(sha(preBytes),'352aa7f31b7ddfb61dbd8fbfa22680b70b646aa9e228a2c2a1080f0e8bf225c8');
const preRow=classifyCallbacks(JSON.parse(preBytes)).modules.find(m=>m.path===appPath)
 .rows.find(r=>r.entry==='roleLabel');
for(const [,name,digest] of reviewedInteractionHelpers){
 const hit=preRow.callbacks.find(c=>c.name===name&&c.sha256===digest);
 if(hit)assert.equal(hit.reviewed,undefined,'Unexpected pre-issuer clearance: '+name);
}

// Extract emitted source slices and JSON constants directly from e78f20a3.
const parseConst=name=>{
 const decl=tree.body.map(s=>s.declaration??s)
  .find(s=>s.type==='VariableDeclaration'&&s.declarations.length===1&&s.declarations[0].id.name===name);
 assert.ok(decl,'Missing const '+name);
 return JSON.parse(appText.slice(decl.declarations[0].init.start,decl.declarations[0].init.end));
};
const flowRulesModel=parseConst('flowRules');
const rowControlsModel=parseConst('rowControls');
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

// 3. Emitted-code behavioral + model-substitution tests for all 34 cleared sites.
// 3a. flowStep and flowText.
{
 const flowRules=structuredClone(flowRulesModel);
 const calls=[];
 let verdict=true;
 const api=new Function('env',`
  const {flowRules,journeyIs,journeyText,requireMatch}=env;
  ${fnSrc('flowStep')}\n${fnSrc('flowText')}
  return {flowStep,flowText};
 `)({
  flowRules,
  journeyIs:(r,f)=>{calls.push(['is',r,f]);return verdict;},
  journeyText:(t,f)=>{calls.push(['text',t,f]);return 'T:'+JSON.stringify(t);},
  requireMatch:(ok,msg)=>{if(!ok)throw new Error(msg);},
 });

 const facts={k:1};
 for(const [name,[why,...rules]] of Object.entries(flowRules.steps)){
  verdict=true;
  api.flowStep(name,facts);
  assert.deepEqual(calls.splice(0),[['is',rules,facts]]);
  verdict=false;
  assert.throws(()=>api.flowStep(name,facts),e=>e.message===why);
  assert.deepEqual(calls.splice(0),[['is',rules,facts]]);
 }
 flowRules.steps.empty=['empty-why'];
 verdict=true;
 assert.throws(()=>api.flowStep('empty',facts),e=>e.message==='empty-why');
 calls.splice(0);
 flowRules.steps.trial=['trial-why','is ok true'];
 api.flowStep('trial',facts);
 assert.deepEqual(calls.splice(0),[['is',['is ok true'],facts]]);

 for(const [name,tmpl] of Object.entries(flowRules.texts)){
  assert.equal(api.flowText(name,facts),'T:'+JSON.stringify(tmpl));
  assert.deepEqual(calls.splice(0),[['text',tmpl,facts]]);
 }
 flowRules.texts.trial='custom-{k}';
 assert.equal(api.flowText('trial',facts),'T:"custom-{k}"');
 assert.deepEqual(calls.splice(0),[['text','custom-{k}',facts]]);
}

// 3b. bindRow (+ inner async listener) with consent, exclusive lock, and failure routing.
{
 const flowRules=structuredClone(flowRulesModel);
 const rowControls=structuredClone(rowControlsModel);
 flowRules.failures={
  ...flowRules.failures,
  toStatus:{status:true,text:'S:{error}'},
  toTarget:{target:'err-box',text:'E:{error}'},
  notify:{topic:'t',text:'N:{error}'},
 };
 rowControls.custom={event:'click',consent:true,exclusive:true,steps:['s1','s2'],failure:'toStatus'};
 rowControls.targeted={event:'click',consent:false,exclusive:false,steps:['boom'],failure:'toTarget'};
 rowControls.notified={event:'click',consent:false,exclusive:false,steps:['boom'],failure:'missing'};

 const events=[],texts=[],notes=[];
 let resolveStep;
 const bindRow=new Function('env',`
  const {flowRules,rowControls,rowEffect,journeyText,txt,pushNotification}=env;
  ${fnSrc('bindRow')}
  return bindRow;
 `)({
  flowRules,rowControls,
  rowEffect:(step,ctx)=>{
   events.push(['step',step,ctx.id]);
   if(step==='s1')return new Promise(r=>{resolveStep=r;});
   if(step==='boom')throw new Error('kaboom');
  },
  journeyText:(t,d)=>t.replace('{error}',d.error),
  txt:(id,v)=>texts.push([id,v]),
  pushNotification:(topic,msg)=>notes.push([topic,msg]),
 });

 const mkBtn=()=>{
  const handlers={};
  return {disabled:false,isConnected:true,handlers,addEventListener(ev,fn){handlers[ev]=fn;}};
 };

 // Prototype / unknown control refused.
 assert.throws(()=>bindRow(mkBtn(),'toString',{}),/Unknown dynamic control/);

 // Consent guard skips untrusted, disabled, or disconnected events.
 const b1=mkBtn(),ctx1={id:1,status:{textContent:''}};
 bindRow(b1,'custom',ctx1);
 await b1.handlers.click({isTrusted:false});
 assert.equal(events.length,0);
 b1.disabled=true;
 await b1.handlers.click({isTrusted:true});
 assert.equal(events.length,0);
 b1.disabled=false;b1.isConnected=false;
 await b1.handlers.click({isTrusted:true});
 assert.equal(events.length,0);

 // Exclusive lock prevents re-entrancy and releases in finally.
 b1.isConnected=true;
 const p=b1.handlers.click({isTrusted:true});
 assert.equal(b1.disabled,true);
 await b1.handlers.click({isTrusted:true}); // ignored while running
 assert.equal(events.length,1);
 resolveStep();
 await p;
 assert.equal(b1.disabled,false);
 assert.deepEqual(events.splice(0),[['step','s1',1],['step','s2',1]]);

 // Failure routing to ctx.status, txt target, and notification fallback.
 rowControls.customFail={event:'click',consent:false,exclusive:false,steps:['boom'],failure:'toStatus'};
 const bStat=mkBtn(),cStat={id:2,status:{textContent:''}};
 bindRow(bStat,'customFail',cStat);
 await bStat.handlers.click({isTrusted:true});
 assert.equal(cStat.status.textContent,'S:kaboom');

 const bTgt=mkBtn();
 bindRow(bTgt,'targeted',{id:3});
 await bTgt.handlers.click({isTrusted:true});
 assert.deepEqual(texts,['err-box','E:kaboom'].length?[texts[0]]:[]);
 assert.deepEqual(texts,[['err-box','E:kaboom']]);

 const bNot=mkBtn();
 bindRow(bNot,'notified',{id:4});
 await bNot.handlers.click({isTrusted:true});
 assert.deepEqual(notes,[['t','N:kaboom']]);
}

// 3c. updateStudioValue (+ all 4 nested callbacks) with substituted blockedNames & error checks.
{
 const config={studio:{fields:{blockedNames:['__proto__','constructor','secret']}}};
 const sameRecord=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const texts={refresh:'REFRESH',changed:'CHANGED',large:'LARGE',rounded:'ROUNDED',keeps:' (keeps {value})',field:'FIELD:'};
 const flowText=(k,d={})=>texts[k].replace('{value}',d.value??'');
 const outBox={textContent:'FIELD:old'};
 const el=id=>id==='studio-output'?outBox:null;
 const txt=(id,v)=>{if(id==='studio-output')outBox.textContent=v;};
 const updateStudioValue=new Function('env',`
  const {config,sameRecord,flowText,el,txt}=env;
  ${fnSrc('updateStudioValue')}
  return updateStudioValue;
 `)({config,sameRecord,flowText,el,txt});

 // Valid nested update creates missing payload object and clears studio-output prefix.
 const doc={value:JSON.stringify([{op:'edit',uri:'u'}])};
 const op={op:'edit',uri:'u'};
 updateStudioValue({document:doc,index:0,field:'title',payload:true,original:'',operation:op,parse:v=>v},'Hello');
 assert.equal(JSON.parse(doc.value)[0].payload.title,'Hello');
 assert.equal(op.payload.title,'Hello');
 assert.equal(outBox.textContent,'');

 // Blocked name refused (including substituted 'secret').
 assert.throws(()=>updateStudioValue({document:doc,index:0,path:['secret'],operation:JSON.parse(doc.value)[0],parse:v=>v},1),/REFRESH/);
 // Stale operation refused.
 assert.throws(()=>updateStudioValue({document:doc,index:0,field:'uri',operation:{op:'other'},parse:v=>v},'x'),/CHANGED/);
 // Unsafe integer in parsed value refused with keeps message.
 const cur=JSON.parse(doc.value)[0];
 assert.throws(()=>updateStudioValue({document:doc,index:0,field:'uri',operation:cur,parse:()=>Number.MAX_SAFE_INTEGER+1},'x'),/ROUNDED \(keeps "u"\)/);
 // Unsafe integer already in document refused.
 const badDoc={value:'[{"n":9007199254740993}]'};
 assert.throws(()=>updateStudioValue({document:badDoc,index:0,field:'n',operation:JSON.parse(badDoc.value)[0],parse:v=>v},1),/LARGE/);
 // Missing nested parent throws CHANGED.
 assert.throws(()=>updateStudioValue({document:doc,index:0,path:['missing','k'],operation:cur,parse:v=>v},1),/CHANGED/);
}

// 3d. renderSettingsFavorites (+ 2 nested callbacks) with substituted model values.
{
 const flowRules=structuredClone(flowRulesModel);
 flowRules.favorites={hidden:['skip-me'],control:['a','b','c'],pinned:['cls-pin','PIN:{name}'],open:['cls-open','OPEN:{name}']};
 const bound=[],rows=[];
 let children=[];
 const state={installedPrisms:[
  {id:'skip-me',uri:'u0',name:'Skip',pinned:true},
  {id:'p1',uri:'u1',name:'One',pinned:true},
  {id:'p2',uri:'u2',name:'Two',pinned:false},
 ]};
 const renderSettingsFavorites=new Function('env',`
  const {flowRules,state,el,mkEl,journeyText,bindButtonData,bindRow}=env;
  ${fnSrc('renderSettingsFavorites')}
  return renderSettingsFavorites;
 `)({
  flowRules,state,
  el:id=>id==='set-favorites-list'?{replaceChildren:(...xs)=>{children=xs;}}:null,
  mkEl:(tag,cls,text)=>({tag,cls,text,type:''}),
  journeyText:(t,p)=>t.replace('{name}',p.name),
  bindButtonData:(...args)=>bound.push(args),
  bindRow:(b,kind,ctx)=>rows.push([kind,ctx.app.id]),
 });
 renderSettingsFavorites();
 assert.equal(children.length,2);
 assert.deepEqual([children[0].cls,children[0].text,children[0].type],['cls-pin','PIN:One','button']);
 assert.deepEqual([children[1].cls,children[1].text,children[1].type],['cls-open','OPEN:Two','button']);
 assert.deepEqual(bound.map(x=>x.slice(1)),[['a','b','u1','c'],['a','b','u2','c']]);
 assert.deepEqual(rows,[['favoritePin','p1'],['favoritePin','p2']]);
}

// 3e. All 22 pure library helpers inside installInteractions extracted by digest.
{
 const own=new Function('return '+cbSrc('1bb60de372cf8a62b2f6e0e3da07c8abf3a7a6704e6bc5e1c898cad98ac19f7a'))();
 assert.equal(own({a:1},'a'),true);
 assert.equal(own({a:1},'toString'),false);
 assert.equal(own(null,'a'),false);

 const lookup=new Function('own','return '+cbSrc('ee7dbf778d6e1bd00693f57923ba3306c2f7f7b295160f0a1cc275da6d04031a'))(own);
 assert.equal(lookup({a:42},'a'),42);
 assert.throws(()=>lookup({a:42},'toString'),/Unknown interaction symbol toString/);

 const state={issuance:{certificate:{subject:'uor://alice'}},custody:{publicKeyRaw:'pk',keyPair:{privateKey:{}}},sessionLocked:false,custodyUnissued:false,selectedDrawerId:'d2',lastSchema:{operationVocabulary:[{op:'edit',x:1}]}};
 const subject=new Function('state','return '+cbSrc('27d52063c63bca52ff8d87a9fa8ea809333a90970e4371ba1cb3ca040cb6e33a'))(state);
 const publicKey=new Function('state','return '+cbSrc('4d15bb24d53022b3c8f73b223121414c2b02dc70964924ce13b015a189bacb2e'))(state);
 const signedIn=new Function('state','subject','return '+cbSrc('b7c11ca344ef14872d887162b3e4bb95ec041f5c0607414514338e651130cc86'))(state,subject);
 assert.equal(subject(),'uor://alice');
 assert.equal(publicKey(),'pk');
 assert.equal(signedIn(),true);
 state.sessionLocked=true;
 assert.equal(signedIn(),false);
 state.sessionLocked=false;state.custodyUnissued=true;
 assert.equal(signedIn(),false);

 const sub=new Function('value','depth','return '+cbSrc('15ab32c9e03a24626e1b6457c905da389b4711a1253319c3abb537405439e1ab'))((x,d)=>[x,d],3);
 assert.deepEqual(sub('v'),['v',4]);
 const lkWrap=new Function('lookup','return '+cbSrc('700d5cedafbd94c799211eda5004a2a3043bab0e5c89c8ffb3f4cc56043ec72a'))(lookup);
 assert.equal(lkWrap({k:9},'k'),9);
 const described=new Function('state','return '+cbSrc('6705aacb87cc1853d80e4724d747357f652e5d4f72f98fcafef166392366a894'))(state);
 assert.deepEqual(described('edit'),{op:'edit',x:1});
 const opMatch=new Function('name','return '+cbSrc('3125fea41c4cc4ca74cdee35972b3ef7c281d92414b8abef3c521809f484d890'))('edit');
 assert.equal(opMatch({op:'edit'}),true);
 assert.equal(opMatch({op:'other'}),false);
 const pairSub=new Function('sub','return '+cbSrc('65042afa590dfa95830a21b293f4f0d38d1e79c45a49461730ac83bea2b594c8'))(x=>x*2);
 assert.deepEqual(pairSub(['k',5]),['k',10]);
 const press=new Function('input','state','signedIn','return '+cbSrc('edc7583aace000a308f137623c67fdfa444048687835cb5a6f44435cf5d7dd36'))({isTrusted:true},state,()=>true);
 assert.deepEqual(press(),{trusted:true,locked:false,signedIn:true});
 const get=new Function('value','step','return '+cbSrc('e3451ba285251c6ca4472f8334d57e57ac47f9d92cc4ea2b3c899eb52b94e575'))(x=>'V:'+x,{a:1});
 assert.equal(get('a'),'V:1');

 const vis=new Function('return '+cbSrc('d006d7322ef2238e21b906cade57d85ecfd08820af51b9e8ad2091086f95323d'))();
 assert.equal(vis({hidden:false}),true);
 assert.equal(vis({hidden:true}),false);
 const active={id:'x'};
 const contains=new Function('active','return '+cbSrc('8de3b04f47a7c3b97d98af9a3957c5f11749722ab8d0292cd1ddcfed0469055f'))(active);
 assert.equal(contains({contains:n=>n===active}),true);
 const focusable=new Function('return '+cbSrc('c131f7e0a359211eea5dabd2e2917c8d9b53ac30679e4ef4c8299383304ddd96'))();
 assert.equal(focusable({tabIndex:0,matches:()=>false,checkVisibility:()=>true}),true);
 assert.equal(focusable({tabIndex:-1,matches:()=>false,checkVisibility:()=>true}),false);

 const drawerMatch=new Function('state','return '+cbSrc('511c7f63a1357d5d0b3f152f9d78357d1a9edb432b1556b2a3a50113bd3d98a0'))(state);
 assert.equal(drawerMatch({id:'d2'}),true);
 assert.equal(drawerMatch({id:'d1'}),false);
 const uriMatch=new Function('uri','return '+cbSrc('dfbb4c3b5fd565c76adbdabfbb708e134f960a83b1d8541bafee93d79f39d05f'))('uor://a');
 assert.equal(uriMatch({uri:'uor://a'}),true);
 const prefMatch=new Function('step','return '+cbSrc('574a03626f1da2c80e1f68fbbe6c7f0fe12c094c7b97f15c6cf65daa454107a2'))({prefix:'p-'});
 assert.equal(prefMatch('p-1'),true);
 assert.equal(prefMatch('x-1'),false);
 const delCalls=[];
 const delCache=new Function('caches','return '+cbSrc('2f3ea996c207a5b313d8d2ea7985b4f6578f30b5cbbd23a3ed9541a764a4962f'))({delete:n=>delCalls.push(n)});
 delCache('c1');
 assert.deepEqual(delCalls,['c1']);
 const fieldPick=new Function('lookup','fields','return '+cbSrc('5a4f708c32e3e75b82451ba04e6ee5856ed1ff675e4ed8cac5be6f8ea14d0594'))(lookup,{f:'val'});
 assert.deepEqual(fieldPick('f'),['f','val']);
 const revoked=[];
 const revoke=new Function('URL','a','return '+cbSrc('0ddd6f834a41747208d97c16d43331ee219bff0caa182ef9d3cac60c604b0fe5'))({revokeObjectURL:h=>revoked.push(h)},{href:'blob:1'});
 revoke();
 assert.deepEqual(revoked,['blob:1']);
 const errMsg=new Function('err','return '+cbSrc('9c408858446c54974ddb964660c00c12d8593cff03126f67b48f360677355ed4'))(new Error('boom'));
 assert.equal(errMsg(),'boom');
}

// 4. Mutation & relocation refusal controls (34 mutations + 1 move = 35).
const bare=structuredClone(appMod.rows);
for(const r of bare)for(const c of r.callbacks)delete c.reviewed;
const check=primitiveReviewSnapshot(bundle);
let refused=0;
for(const [entry,name,digest] of reviewedInteractionHelpers){
 const changed=structuredClone(bare);
 const targetRow=changed.find(r=>r.entry===entry);
 const cb=targetRow.callbacks.find(c=>c.name===name&&c.sha256===digest);
 assert.ok(cb,'Missing bare callback '+name);
 cb.sha256='0'.repeat(64);
 assert.throws(()=>check(appPath,changed,tree),/Unreviewed host helper roleLabel/);
 refused++;
}
{
 const moved=structuredClone(bare);
 const targetRow=moved.find(r=>r.entry==='roleLabel');
 const cb=targetRow.callbacks.find(c=>c.name==='flowStep'&&c.sha256==='6f65df39ab924aae844fc29135dbd9e9fbffd6fbaa20611c8f892f2558fb911c');
 cb.line=0;
 assert.throws(()=>check(appPath,moved,tree),/Moved host helper/);
 refused++;
}

// 5. Verify composed-review browserSites count on e78f20a3 (340 = 306 + 34).
const browserSites=appMod.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed)).length;
assert.equal(browserSites,340,'Expected 340 reviewed browser sites on e78f20a3');

console.log({
 counts:review.decisions.counts,
 cleared:reviewedInteractionHelpers.length,
 open:{library:openGroup.library,mixed:openGroup.mixed,total:openInteractionHelpers.length},
 browserSites,
 refused
});
