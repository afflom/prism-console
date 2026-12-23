// Independent review of the shared signing interpreters, not the callers
// that select release actions. Exercise the functions emitted in each image.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {parse as graphql,print} from 'graphql';

const raw=readFileSync(process.argv[2]??'build/issuer-browser-checks.json');
const image=JSON.parse(raw),script=image.assets['/manager-app.js'].bodyText;
const source=JSON.parse(image.assets['/artifacts/prism-workspace-source.json'].bodyText);
const tree=parse(script,{ecmaVersion:'latest',sourceType:'module'});
const body=node=>script.slice(node.start,node.end);
const variable=name=>{
 const found=tree.body.flatMap(n=>n.declarations??[]).filter(d=>d.id.name===name);
 assert.equal(found.length,1);
 return JSON.parse(body(found[0].init));
};
const signing=variable('signing'),reviewProtocol=variable('reviewProtocol');
assert.deepEqual(signing,source.runtime.signingJourney);
const names=['journeyIs','journeyStep','journeyText','journeyView','journeyStatus','journeyAsk','journeyWrite',
 'signedEnvelope','draftOptions','waitForCausalWrite'];
const code=[...names,'handoffRule','requireMatch','graphValue'].map(name=>{
 const funcs=tree.body.filter(n=>n.id?.name===name);
 assert.equal(funcs.length,1);
 return body(funcs[0]);
}).join('\n');
const waits=[],calls=[],signed=[];
let failures=0,result;
const bindings={signing,reviewProtocol,sameRecord:isDeepStrictEqual,
 setTimeout:(fn,ms)=>{waits.push(ms);fn()},
 gql:async(...args)=>{calls.push(args);if(failures>0){failures--;throw Error('HTTP 503')}return result},
 signPaeB64:async data=>{signed.push(data);return 'signature'},
 document:{createElement:tag=>({tag,attrs:{},setAttribute(k,v){this.attrs[k]=v},append(...nodes){this.children=nodes}})},
 bindButtonData:(node,...args)=>{node.binding=args},
 bindRow:(node,...args)=>{node.row=args}
};
const api=new Function(...Object.keys(bindings),code+'\nreturn {'+names.join(',')+'}')(...Object.values(bindings));

// Read the actual query with a GraphQL parser. Check the variable types,
// required flags, field, argument names, and forwarding of options and data.
const requests=Object.entries(signing.requests);
for(const [name,record] of requests){
 const args={sample:name},options={requireAuth:true,headers:{sample:name}};
 const [operation,field,...params]=Array.isArray(record)?[null,record[1]]:record.replace(/^causalConfirm /,'').split(' ');
 result={extra:true,...field?{[field]:{sample:name}}:{}};
 calls.length=0;
 assert.equal(await api.journeyAsk(name,args,options),field?result[field]:result);
 assert.equal(calls.length,1);
 const [[query,values,sent]]=calls;
 assert.equal(values,args);assert.equal(sent,options);
 const ast=graphql(query);
 if(Array.isArray(record)){assert.equal(query,record[0]);continue}
 const [op]=ast.definitions,[selection]=op.selectionSet.selections;
 assert.equal(ast.definitions.length,1);
 assert.equal(op.operation,operation);
 assert.equal(op.selectionSet.selections.length,1);
 assert.equal(selection.name.value,field);
 assert.equal(selection.alias,undefined);
 assert.deepEqual(op.variableDefinitions.map(v=>v.variable.name.value),selection.arguments.map(a=>a.value.name.value));
 assert.deepEqual(selection.arguments.map((a,i)=>{
   const t=print(op.variableDefinitions[i].type);
   return a.name.value+':'+a.value.name.value+t.replace('String','').replace('JSON','*').replace('Int','#');
 }),params);
 failures=1;calls.length=waits.length=0;
 if(record.startsWith('causalConfirm ')){
   assert.equal(await api.journeyWrite(name,args),result[field]);
   assert.deepEqual(calls,[ [query,args,{requireAuth:true}], [query,args,{requireAuth:true}] ]);
   assert.deepEqual(waits,[400]);
 }else{
   await assert.rejects(api.journeyWrite(name,args),/HTTP 503/);
   assert.deepEqual(calls,[[query,args,{requireAuth:true}]]);
   assert.deepEqual(waits,[]);
 }
}
assert.deepEqual(api.draftOptions('hint'),{requireAuth:true,headers:{[signing.terms.keyHeader]:'hint'}});
assert.deepEqual(api.draftOptions(),{requireAuth:true,headers:{}});
const payload={payloadType:'type',payloadBase64:'content'};
assert.deepEqual(await api.signedEnvelope({...payload,other:1},'frame','public'),{...payload,signatureBase64:'signature',publicKeyRaw:'public'});
assert.deepEqual(signed,['frame']);

// Vary every legal attempt count and exercise every retryable error, the
// consecutive failure bound, a permanent refusal, and capped Retry-After.
let schedules=0;
const initial=signing.attempts;
for(const limit of [1,2,3,4,5,6]){
 signing.attempts=limit;
 for(const message of [...signing.retry.again,'HTTP 503 Retry-After: 2','HTTP 429 Retry-After: 42','permission denied']){
   waits.length=0;
   const notices=[],calls=[],retryable=message!=='permission denied';
   const count=retryable?Math.min(limit,5):1;
   const controller={credits:8,minCredits:1,maxCredits:8,consecutiveFailures:0};
   await assert.rejects(api.waitForCausalWrite(i=>{calls.push(i);throw Error(message)},
     {controller,onRetry:(...args)=>notices.push(args)}),e=>e.message===message);
   const indexes=Array.from({length:count},(_,i)=>i+1);
   assert.deepEqual(calls,indexes);
   assert.deepEqual(notices,indexes.slice(1).map(i=>[i-1,limit,message,Math.max(1,8/2**(i-1))]));
   assert.deepEqual(waits,message.endsWith(': 2')?Array(count-1).fill(2000):
     message.endsWith(': 42')?Array(count-1).fill(10000):[400,800,1600,3200].slice(0,count-1));
   assert.equal(controller.consecutiveFailures,count);
   const before=controller.credits;
   assert.equal(await api.waitForCausalWrite(()=>17,{controller}),17);
   assert.equal(controller.consecutiveFailures,0);assert.equal(controller.credits,Math.min(8,before+1));
   schedules++;
 }
}
signing.attempts=initial;

// Construct a witness for each declared step, then break one condition at
// a time. Compare the error selected by the model, including its suffix.
const get=(obj,path)=>path.split('.').reduce((v,k)=>v?.[k],obj);
function set(obj,path,value){
 const keys=path.split('.'),key=keys.pop();
 for(const k of keys)obj=obj[k]??={};
 obj[key]=value;
}
let refusals=0;
for(const [name,step] of Object.entries(signing.steps)){
 const [error,...conditions]=step.split('|'),facts={};
 const rules=conditions.map(text=>text.split(' '));
 for(const [test,path,arg] of rules){
   if(test==='is')set(facts,path,JSON.parse(arg));
   else if(test==='present')set(facts,path,true);
   else if(test==='!present')set(facts,path,false);
   else{
     assert.equal(test,'same');
     const known={...facts,protocol:reviewProtocol,staging:signing.staging};
     const value=get(known,arg)??get(facts,path)??'test';
     set(facts,path,structuredClone(value));
     if(get(known,arg)===undefined)set(facts,arg,structuredClone(value));
   }
 }
 api.journeyStep(name,facts);
 for(const [test,path] of rules){
   const copy=structuredClone(facts);
   set(copy,path,test==='!present'?true:null);
   assert.throws(()=>api.journeyStep(name,copy,'/check'),e=>e.message===error+'/check',name+' '+path);
   refusals++;
 }
}

// A small DOM records data bindings without generating events or HTML.
for(const [control,record] of Object.entries(signing.controls)){
 const [change,state,pattern,service,journey]=record.split(' ');
 const data={record:{name:'<sample>'},missing:null,zero:0},named={};
 const [card]=api.journeyView(['article',{id:'card'},
   ['span',{when:'present missing',text:'hidden'}],
   ['button',{type:'button',id:'target',control,attributes:{title:'test'},row:['action',{target:'target',name:'record.name'}],
     text:[{when:'present record',then:'{record.name:4}',else:'hidden'},'{missing?none}','{zero|fallback}','{zero?none}']}],
   ['pre',{json:{label:'record.name'}}]],data,named);
 const [button,pre]=card.children;
 assert.equal(card.children.length,2);assert.equal(card,named.card);assert.equal(button,named.target);
 assert.equal(button.tag,'button');assert.equal(button.type,'button');assert.equal(button.attrs.title,'test');
 assert.equal(button.textContent,'<samnonefallback0');
 assert.deepEqual(JSON.parse(pre.textContent),{label:'<sample>'});
 assert.deepEqual(button.binding,[change,state,signing.owner.prism,signing.owner.patterns+pattern,service,journey,signing.owner.role]);
 assert.equal(button.row[0],'action');assert.equal(button.row[1].target,button);assert.equal(button.row[1].name,'<sample>');
}
const message={};
api.journeyStatus(message)('loading',{proposal:'test'});
assert.equal(message.textContent,signing.messages.loading.replace('{proposal}','test'));
console.log(createHash('sha256').update(raw).digest('hex'),{requests:requests.length,schedules,
 steps:Object.keys(signing.steps).length,refusals,controls:Object.keys(signing.controls).length});
