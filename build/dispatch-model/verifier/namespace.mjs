import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const namespace='uor://tester',prism='alpha',uri=namespace+'/prisms/'+prism,lookupKey='test';
const doc={prism,namespace,visibility:'private',uri,title:'雪',version:'1.0.0',commitRevision:'head'};
// Archived compatibility fixture produced by the preceding isolated kernel.
const box={"type":"uor.workspace-draft.v1","sealed":true,"alg":"sha256-ctr+mac.v1","nonceHex":"9b6ae89958a95ec556358dcc1cbbdd51","mac":"c5c15cc6fab31ad595e590b8abe78fc9f851b6ac41d0c494e257e8b55e3ffa29","cipherB64":"9iEN6H4Yg0RN90c1rUmmpUPf/pG3YGE/G+zRorrVbGBm69Z2QrK0zgom2hUoqOxgUJXpBa0XvLVtJqd1Nl153XL+V3ehymifTu9TggkjjAaeOAokTUp33GpeVE5j2vYw2OAx8IkveeGYWljFi9zcXA3wBMT1Nbog9He0eX8CNNA3uZPQ5WUYmx+gQcJ1jaD54bpHV5UJQdXtYNAniw=="};
const type='uor.namespace-commit.v1',commit={...doc,type,visibility:'public',prismModel:{operator:'test'},modelKappa:'model'};
const fields={namespaceTarget:1462200,recentCommits:1462192,namespaceSubject:1462476,namespaceArgs:1462456,namespaceMedia:1462188,mediaOperation:1462380,namespaceVisibility:1462480,namespaceCommit:1462328,lookupUri:1462356,lookupKey:1462280,token:1462496,requestId:1462484};
export function initialize(memory,store,context){
 const d=new DataView(memory.buffer);
 for(const [name,addr]of Object.entries(fields))d.setInt32(addr,store(structuredClone(context[name])),true);
 d.setInt32(1462196,context.operation,true);
 d.setInt32(1462436,52,true);
 d.setUint8(1462288,+!!context.verified);
}
const base={lookupUri:namespace,lookupKey,namespaceTarget:namespace,namespaceSubject:prism,requestId:11,operation:1,personalFixture:true};
const foreign={lookupUri:'uor://guest'},token={resources:[uri],scopes:['read']},cap={...foreign,token,verified:true};
const data=f=>(r,s)=>{assert.equal(r.status,200);let m=JSON.parse(r.body);assert.equal(m.id,11);f(m.result.structuredContent,s)};
const denied=r=>assert.equal(r.status,403);
const code=k=>data(x=>assert.equal(x.code,k));
const recent=(...recentCommits)=>({recentCommits});
const entry=(uuid,logIndex,value)=>({[uuid]:{logIndex,attestation:{data:Buffer.from(JSON.stringify({predicate:value})).toString('base64')}}});
export function examples(){
 const rows=[],add=(name,args,ctx,test)=>rows.push({name,args,context:{...base,...ctx},test});
 const route=(operation,ctx,test,history=[])=>add('namespace.resume',[history],{...ctx,operation},test);
 add('draft.open',[lookupKey,box],{},value=>assert.deepEqual(value,doc));
 for(const k of ['',null,3,'other','Ω'.repeat(115)])add('draft.open',[k,box],{},x=>assert.equal(x,null));
 for(const change of [{nonceHex:''},{nonceHex:'1'.repeat(32)},{mac:'x'.repeat(64)},{mac:null},{cipherB64:''},{cipherB64:'e30='},{cipherB64:'a'.repeat(98193)}])
   add('draft.open',[lookupKey,{...box,...change}],{},x=>assert.equal(x,null));
 const item=value=>[{value,order:3,recent:false,uuid:'entry',logIndex:3}];
 add('namespace.visible',item(box),{},x=>assert.deepEqual(x,{order:3,recent:false,doc:{...doc,sealed:true,rekorUuid:'entry',rekorLogIndex:3}}));
 for(const value of [{},null,{prism:'constructor'},{...doc,namespace:'uor://other'}])add('namespace.visible',item(value),{},x=>assert.equal(x,null));
 for(const value of [doc,box,{...doc,visibility:'shared'}]){
  for(const ctx of [foreign,{...cap,verified:false},{...cap,token:{resources:[uri],scopes:['write']}},{...cap,token:{resources:['uor://other'],scopes:['read']}}])
    route(3,{...ctx,...recent(value)},denied);
  for(const ctx of [base,cap])route(3,{...ctx,...recent(value)},data(x=>{assert.equal(x.uri,uri);assert.equal(x.title,'雪');assert.equal(x.sealed,value===box)}));
 }
 route(3,{...recent(box),lookupKey:null},code('PRIVATE_NAMESPACE_KEY_REQUIRED'));
 route(3,{...recent(box),lookupKey:'wrong'},denied);
 route(3,{},code('PERSONAL_PRISM_NOT_FOUND'));
 route(3,{...foreign,...recent(commit)},data(x=>assert.equal(x.version,'1.0.0')));
 route(1,{},data((x,s)=>{assert.equal(x.revision,'genesis:'+namespace);assert.equal(x.commitCount,0);assert.equal(s.mode,0)}));
 route(2,{...foreign,...recent(box,commit)},data(x=>{assert.equal(x.count,1);assert.equal(x.containers[0].visibility,'public')}));
 const old={...commit,commitRevision:'old',version:'0.2.0'};
 const history=[entry('current',12,commit),entry('old',3,old),entry('ignore',15,{...commit,type:'draft'}),{},null];
 route(1,recent(commit),data(x=>{assert.equal(x.revision,'head');assert.equal(x.commitCount,2);assert.deepEqual(x.components,[prism]);assert.equal(x.prisms.alpha.rekorUuid,'current')}),history);
 add('namespace.history',[history],recent({...old,prism:'beta',commitRevision:'new'}),x=>{assert.equal(x.commitCount,3);assert.equal(x.revision,'new');assert.deepEqual(x.names,['alpha','beta'])});
 route(2,recent({...old,rekorLogIndex:1,commitRevision:'early'}),data(x=>assert.equal(x.containers[0].revision,'head')),history);
 route(1,{},data(x=>assert.equal(x.revision,'head')),[entry('old','9007199254740992',old),entry('current','9007199254740993',commit)]);
 route(1,{},data(x=>assert.equal(x.revision,'head')),[entry('current','9007199254740993',commit),entry('old','9007199254740992',old)]);
 add('namespace.resolve',[commit],{operation:3},data(x=>assert.equal(x.operator,'test')));
 route(4,recent(commit),data(x=>assert.equal(x.mediaType,'application/uor-holo+json')));
 for(const mode of [5,6])route(mode,recent(commit),code('SEMANTIC_VALIDATION_FAILED'));
 const check=(parent,sealed)=>data(x=>{
  assert.equal(x.parentRevision,parent);assert.equal(x.sealed,sealed);
  const expected=createHash('sha256').update(['uor-ns-rev-v1',namespace,parent,'model','1.0.0'].join(':')).digest('hex');
  assert.equal(x.commitRevision,expected);const raw=Buffer.from(x.payloadBase64,'base64'),statement=JSON.parse(raw);
  assert.equal(statement.subject[0].name,sealed?namespace+'/prisms/sealed':uri);
  assert.equal(statement.predicate.commitRevision,expected);assert.equal(statement.predicate.sealed,sealed);
  assert.equal(statement.predicate.type,type);
  if(sealed){assert.equal(statement.predicate.prismModel,undefined);assert.ok(statement.predicate.mac.length===64)}
  else assert.deepEqual(statement.predicate.prismModel,commit.prismModel);
  assert.deepEqual(Buffer.from(x.dssePaeBase64,'base64'),Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+raw.length+' '),raw]));
 });
 for(const visibility of ['shared','public','private'])for(const k of [null,lookupKey]){
   const ctx={namespaceVisibility:visibility,namespaceCommit:{...commit,visibility},lookupKey:k},sealed=visibility!=='public'&&!!k;
   const test=parent=>visibility==='private'&&!k?code('PRIVATE_NAMESPACE_KEY_REQUIRED'):check(parent,sealed);
   add('namespace.prepare',['prev'],ctx,test('prev'));
   route(7,ctx,test('genesis:'+namespace));
 }
 add('namespace.prepare',['prev'],{namespaceVisibility:'private',namespaceCommit:{...commit,data:'x'.repeat(74000)}},code('COMMIT_PAYLOAD_TOO_LARGE'));
 return rows;
}
export const services=[...new Set(examples().map(x=>x.name))];
export function inspectNamespace(memory,store,get,lookup){
 const segment=new Uint8Array(memory.buffer,1462176,350),prior=segment.slice(),d=new DataView(memory.buffer);
 let n=0;
 try{
  for(const {context,args,name,test} of examples()){
   segment.fill(0);initialize(memory,store,context);
   const inputs=structuredClone(args),output=get(lookup(name)(...inputs.map(x=>store(x))));
   try{
     test(output,{mode:d.getInt32(1462436,true)});assert.deepEqual(inputs,args);
   }catch(e){assert.fail(name+' observation '+n+' '+e.message.slice(0,260))}
   n++;
  }
 }finally{segment.set(prior)}
 return n;
}
