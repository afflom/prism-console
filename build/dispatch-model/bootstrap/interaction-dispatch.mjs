// Separate interaction service/action/template selection and commit decisions
// from the installInteractions interpreter, moving the remaining dispatch
// policy into runtime.interactionRules. Install on the issuer-transport image
// (e78f20a3) without changing it.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {marker,compiled} from '../verifier/interaction-rules.mjs';
import {changer} from './handoff-review.mjs';

const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

export function dispatchedRules(interactionRules){
 const {removed,added,extended}=JSON.parse(local('models/interaction-dispatch.json')),next=structuredClone(interactionRules);
 for(const name of removed){assert.ok(Object.hasOwn(next,name),name);delete next[name]}
 for(const [name,value] of Object.entries(added)){assert.ok(!Object.hasOwn(next,name),name);next[name]=value}
 for(const [name,rows] of Object.entries(extended)){
  assert.ok(Object.hasOwn(next,name),name);
  if(name==='transactions'){
   for(const [kind,fields] of Object.entries(rows)){
    assert.ok(Object.hasOwn(next.transactions,kind),kind);
    for(const [k,v] of Object.entries(fields)){assert.ok(!Object.hasOwn(next.transactions[kind],k),k);next.transactions[kind][k]=v}
   }
  }else{
   for(const [k,v] of Object.entries(rows)){assert.ok(!Object.hasOwn(next[name],k),k);next[name][k]=v}
  }
 }
 return next;
}

const exact=(text,before,after)=>{
 assert.equal(text.split(before).length,2,'The console code here is not the code that was compared: '+before.slice(0,120));
 return text.replace(before,()=>after);
};

const templateHelper=`function selectOperationTemplate(op){const cfg=flowRules.template,described=name=>state.lastSchema?.operationVocabulary?.find(row=>row.op===name);const template=name=>{if(Object.hasOwn(OP_TEMPLATES,name))return OP_TEMPLATES[name];const descriptor=described(name);if(!descriptor)throw Error(flowText('operation'));return{op:name,...Object.fromEntries((descriptor.required||[]).filter(k=>k!=='op').map(k=>[k,cfg.objectFields.includes(k)?{}:'']))};};const next=structuredClone(template(op));let batch;try{batch=JSON.parse(el(cfg.input)?.value.trim()||cfg.empty)}catch{batch=null}if(!Array.isArray(batch))throw Error(flowText('batch'));const first=batch[0],unedited=batch.length===1&&first!==null&&typeof first==='object'&&typeof first.op==='string'&&(Object.hasOwn(OP_TEMPLATES,first.op)||described(first.op))&&sameRecord(first,template(first.op)),replace=config.studio.select.replace;if((!batch.length&&replace.includes(cfg.replaceEmpty))||(unedited&&replace.includes(cfg.replaceUnedited))){state._studioIdx=0;return[next];}state._studioIdx=batch.length;return[...batch,next];}`;

const serviceHelper=`function runInteractionService(services,step,get,press,selection,initialKey,publicKey){const policy=Object.hasOwn(flowRules.servicePolicies,step.service)?flowRules.servicePolicies[step.service]:null;if(policy?.direct)flowStep('direct',press());const args=get('args');if(policy?.checksQueue)flowStep('queue',{selection,count:args.length,chosen:args[0],first:initialKey,key:publicKey(),current:reviewedProposal()});if(!Object.hasOwn(services,step.service))throw Error('Unknown interaction symbol '+step.service);return{policy,args,signer:publicKey(),promise:services[step.service](...args)};}`;

const prepareHelper=`function planInteractionPrepare(step,get,press,publicKey,verified){flowStep('prepare',press());if(!Object.hasOwn(flowRules.transactions,step.kind))throw Error('Unknown interaction symbol '+step.kind);const t=flowRules.transactions[step.kind],values=get('values'),key=publicKey(),checked=verified.get(step.verified);if(t.review){flowStep('graph',{checked,key,values});verified.delete(step.verified);for(const k of t.carry)values[k]=checked[k];}return{t,values,key,checked,reviewed:t.review?structuredClone(values):null};}`;

const submitHelper=`function planInteractionSubmit(step,get,press,publicKey,prepared){if(!Object.hasOwn(flowRules.transactions,step.kind))throw Error('Unknown interaction symbol '+step.kind);const t=flowRules.transactions[step.kind],p=prepared.get(step.statement);flowStep('prepared',{...press(),prepared:p,kind:step.kind,key:publicKey()});prepared.delete(step.statement);if(t.review)flowStep('unchanged',{prepared:p,operations:get('operations')});return{t,p,studio:{...t.context,vars:p.reviewed,version:p.checked?.version,signer:p.key}};}function readInteractionReceipt(t,answer){if(answer==null||!Object.hasOwn(answer,t.receipt))throw Error('Unknown interaction symbol '+t.receipt);return answer[t.receipt];}`;

export function changeInteractionDispatch(parts){
 const at=parts.indexOf(marker);
 assert.ok(at>=1&&parts[at-1].endsWith('const flowRules=')&&parts[at+1].startsWith(';function flowStep('),'Unexpected interactionRules marker placement');
 const sw=parts.indexOf('@prism:stateWrites@'),ei=parts.indexOf('@prism:eventInputs@');
 assert.equal(sw,at+2,'Expected stateWrites marker after interactionRules');
 assert.equal(ei,at+4,'Expected eventInputs marker after stateWrites');
 assert.equal(parts.filter(p=>p===marker).length,1);
 assert.equal(parts.filter(p=>p==='@prism:stateWrites@').length,1);
 assert.equal(parts.filter(p=>p==='@prism:eventInputs@').length,1);

 let p30=parts[at+1],p32=parts[at+3],p34=parts[at+5];
 const splitAt='const installedInteractions=new Map();';
 assert.equal(p30.split(splitAt).length,2);
 const [head,tail]=p30.split(splitAt);
 const body=exact(splitAt+tail,"'graph.evaluate':async operations=>(await gql(flowRules.queries.evaluate,{ops:operations})).evaluateGraphDelta,","'graph.evaluate':async operations=>(await gql(flowRules.queries.evaluate,{ops:operations}))[flowRules.queries.evaluateResult],");
 const bodyNoSetters=exact(exact(body,'const setters={',''),'const {transactions}=flowRules;','');

 let m32=exact(p32,'\n};const pending=new Set();','const pending=new Set();');
 m32=exact(m32,"if(event==='submit')input.preventDefault();","if(flowRules.prevent.includes(event))input.preventDefault();");
 m32=exact(m32,'const selection=parameters?.reviewSelection?reviewedProposal():null;','const selection=parameters?.[flowRules.selection]?reviewedProposal():null;');
 m32=exact(m32,'const sources={','');

 let m34=exact(p34,'\n};const value=','const sources=interactionSources(receiver,input,selection,subject,publicKey,signedIn,accountProfile);const value=');
 const tplStart="if(own(v,'template')){";
 const tplEnd="return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,sub(x)]));";
 const ti=m34.indexOf(tplStart),te=m34.indexOf(tplEnd,ti);
 assert.ok(ti>=0&&te>ti,'Template block not found');
 m34=m34.slice(0,ti)+"if(own(v,'template'))return selectOperationTemplate(sub(v.template));"+m34.slice(te);

 m34=exact(
  m34,
  "case 'invoke':{if(flowRules.direct.includes(step.service))flowStep('direct',press());const args=get('args');if(step.service===flowRules.queue)flowStep('queue',{selection,count:args.length,chosen:args[0],first:initialKey,key:publicKey(),current:reviewedProposal()});const signer=publicKey();result=await lookup(services,step.service)(...args);if(step.service===flowRules.review.service)verified.set(step.as,{...result,signer,input:args[0]});break;}",
  "case 'invoke':{const call=runInteractionService(services,step,get,press,selection,initialKey,publicKey);result=await call.promise;if(call.policy?.recordsVerification)verified.set(step.as,{...result,signer:call.signer,input:call.args[0]});break;}"
 );
 m34=exact(
  m34,
  "case 'prepare':{flowStep('prepare',press());const graph=step.kind===flowRules.review.kind;const t=lookup(transactions,step.kind);const values=get('values'),key=publicKey();const checked=verified.get(step.verified);if(graph){flowStep('graph',{checked,key,values});verified.delete(step.verified);values.expectedRevision=checked.expectedRevision;values.operations=checked.operations;}const reviewed=graph?structuredClone(values):null;const response=await gql(t.prepare,values,{requireAuth:true});const statement=Object.freeze({...response?.[t.prepared]});flowStep('statement',{statement});if(graph){await proposalReview().compare(statement,{...flowRules.review.context,vars:reviewed,version:checked.version});flowStep('draft',{reviewed,values});}prepared.set(step.as,{kind:step.kind,statement,key,checked,reviewed});continue;}",
  "case 'prepare':{const plan=planInteractionPrepare(step,get,press,publicKey,verified);const response=await gql(plan.t.prepare,plan.values,{requireAuth:plan.t.requireAuth});const statement=Object.freeze({...response?.[plan.t.prepared]});flowStep('statement',{statement});if(plan.t.review){await proposalReview().compare(statement,{...plan.t.context,vars:plan.reviewed,version:plan.checked.version});flowStep('draft',{reviewed:plan.reviewed,values:plan.values});}prepared.set(step.as,{kind:step.kind,statement,key:plan.key,checked:plan.checked,reviewed:plan.reviewed});continue;}"
 );
 m34=exact(
  m34,
  "case 'submit':{const t=lookup(transactions,step.kind),p=prepared.get(step.statement);flowStep('prepared',{...press(),prepared:p,kind:step.kind,key:publicKey()});const graph=p.kind===flowRules.review.kind;prepared.delete(step.statement);if(graph)flowStep('unchanged',{prepared:p,operations:get('operations')});const{payloadType,payloadBase64,paeBase64}=p.statement;const studio={...flowRules.review.context,vars:p.reviewed,version:p.checked?.version,signer:p.key};const signatureBase64=graph?await proposalReview().authorize(p.statement,studio,proposalHead,()=>{flowStep('ready',press());flowStep('review',{prepared:p,operations:get('operations')});return{...studio,signer:publicKey()};},signPaeB64):await signPaeB64(paeBase64);flowStep('signer',{...press(),prepared:p,key:publicKey()});const answer=await gql(t.submit,{d:{payloadType,payloadBase64,signatureBase64,publicKeyRaw:p.key}},{requireAuth:true});result=lookup(answer,t.receipt);break;}",
  "case 'submit':{const{t,p,studio}=planInteractionSubmit(step,get,press,publicKey,prepared);const{payloadType,payloadBase64,paeBase64}=p.statement;const signatureBase64=t.review?await proposalReview().authorize(p.statement,studio,proposalHead,()=>{flowStep('ready',press());flowStep('review',{prepared:p,operations:get('operations')});return{...studio,signer:publicKey()};},signPaeB64):await signPaeB64(paeBase64);flowStep('signer',{...press(),prepared:p,key:publicKey()});result=readInteractionReceipt(t,await gql(t.submit,{[t.envelope]:{payloadType,payloadBase64,signatureBase64,publicKeyRaw:p.key}},{requireAuth:t.requireAuth}));break;}"
 );
 m34=exact(m34,"case 'assign':lookup(setters,get('name'))(get('value'));","case 'assign':lookup(interactionSetters,get('name'))(get('value'));");
 m34=exact(m34,"lookup(setters,name)(options[current===options[1]?0:1]);","lookup(interactionSetters,name)(options[current===options[1]?0:1]);");
 m34=exact(m34,"if(input.key!=='Tab'||input.altKey||input.ctrlKey||input.metaKey)break;","if(input.key!==flowRules.focus.key||input.altKey||input.ctrlKey||input.metaKey)break;");
 m34=exact(m34,"panel.hidden=get('mode')==='toggle'?!panel.hidden:true;if(step.toggle)el(get('toggle'))?.setAttribute('aria-expanded',String(!panel.hidden));","panel.hidden=get('mode')===flowRules.panel.toggleMode?!panel.hidden:true;if(step.toggle)el(get('toggle'))?.setAttribute(flowRules.panel.expandedAttr,String(!panel.hidden));");
 m34=exact(m34,"el(id)?.setAttribute('aria-pressed',String(id===target));","el(id)?.setAttribute(flowRules.pressedAttr,String(id===target));");
 m34=exact(m34,"const {fields,keep,handle,visibility}=flowRules.profile;","const {fields,keep,handle,visibility,normalizeField,defaultField}=flowRules.profile;");
 m34=exact(m34,"if(key==='handle'&&step.normalize)val=normalizeHandleLocal(val||handle);if(key==='visibility'&&!val)val=visibility;","if(key===normalizeField&&step.normalize)val=normalizeHandleLocal(val||handle);if(key===defaultField&&!val)val=visibility;");

 const helpers=[templateHelper,serviceHelper,prepareHelper,submitHelper].join('');
 parts[at+1]=head+'const interactionSetters={';
 parts[at+3]='};\nfunction interactionSources(receiver,input,selection,subject,publicKey,signedIn,accountProfile){return {';
 parts[at+5]='};}\n'+helpers+bodyNoSetters+m32+m34;
 return parts;
}

export function installInteractionDispatch(source,lib,host,extend){
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x))),{runtime}=source,next=dispatchedRules(runtime.interactionRules);
 assert.ok(lib.drivers.controller.includes(marker));
 assert.equal(digest(runtime.interactionRules),compiled);
 changeInteractionDispatch(lib.drivers.controller);
 extend?.(lib.drivers.controller,next,host);
 changer(source,lib,host)('compiler.controller',output=>{
  const equal=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-6).$equal;
  assert.equal(equal[1],compiled);equal[1]=digest(next);
 });
 // The compiler that knows the new rules is built first.
 return ()=>{runtime.interactionRules=next};
}
