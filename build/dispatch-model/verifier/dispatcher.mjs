import assert from 'node:assert/strict';
const fields={lookupUri:1462356,requestId:1462484,appArgs:1462456,mediaOperation:1462380,graphField:1462388,flowRecord:1462400,draftPath:1462344,draftRevision:1462412,scope:1462364,pendingRpc:1462268,pendingUri:1462272,proposedAccount:1462284,handle:1462252,publicKey:1462164,oidcSubject:1462172,oidcProvider:1462168,incoming:1462452};
export function initialize(memory,store,ctx){
 const words=new DataView(memory.buffer);
 new Uint8Array(memory.buffer,1462160,360).fill(0);
 for(const [k,a]of Object.entries(fields))words.setInt32(a,store(structuredClone(ctx[k])),true);
 for(const [a,x]of [[1462436,ctx.phase],[1462228,ctx.action],[1462248,ctx.proof],[1134476,ctx.chunk??-1]])words.setInt32(a,x??0,true);
}
export function readDispatcher(memory,get){
 const d=new DataView(memory.buffer);
 return {mode:d.getInt32(1462436,true),verified:d.getUint8(1462236),owner:get(d.getInt32(1462356,true))};
}
const parsed=r=>JSON.parse(r.body),content=r=>parsed(r).result.structuredContent;
const ok=x=>({status:200,ok:true,bodyText:JSON.stringify(x)}),batch=(...results)=>({results});
const owner='uor://fixture',draftId='review',prism={title:'Review',uri:owner+'/sample'},document={type:'uor.workspace-draft.v1',owner,draftId,prismModel:prism,kind:'workspace-draft'};
const file={type:document.type,owner,draftId,kind:'workspace-draft-artifact',path:'/sample',chunkCount:2,chunkIndex:0,contentBase64:'YQ==',contentType:'text/plain',rawBytes:1,blake3:'one'};
function entry(id,logIndex,predicate){
 const predicateType=predicate.type==='uor.user-account.v1'?'user-account':'workspace-draft';
 const data=Buffer.from(JSON.stringify({predicateType:'https://uor.foundation/predicates/'+predicateType+'/v1',predicate})).toString('base64');
 return {[id]:{logIndex,attestation:{data}}};
}
const account={type:'uor.user-account.v1',subject:owner,handle:'fixture',publicKeyRaw:'fixture-key',role:'member'};
const provider='https://accounts.google.com',identity={issuer:provider,subject:'fixture-identity',verified:true};
export function examples(){
 const tests=[];
 const base={lookupUri:owner,requestId:42,appArgs:{draftId},incoming:{method:'POST',pathname:'/mcp',bodyText:JSON.stringify({method:'tools/call',params:{name:'who_am_i'}})}};
 function add(name,args,ctx,check,mode=0){
   tests.push({name:'response.'+name,context:{...base,...ctx,dispatchFixture:true},args,test(r,s){assert.equal(s.mode,mode);check(r,s)}});
 }
 const state=(name,phase,reply,ctx,test,mode=0)=>{
   for(const key of [name,'dispatch'])add(key,[reply],{...ctx,phase},test,mode);
 };
 const refusal=r=>assert.equal(r.issues[0].code,'ARTIFACT_ROLE_MISMATCH_FORBIDDEN');
 for(const path of ['/sw.js','/index.html','/manager-app.js'])add('bundlePart',[{path,prismModel:prism},{},38000],{},refusal);
 state('assembly',34,{}, {},r=>{const t=content(r);assert.equal(t.assembled,false);assert.equal(t.totalChunks,0)});
 state('assembly',34,ok({}),{appArgs:{artifacts:[{path:'/sw.js',prismModel:prism}]}},r=>{const t=content(r);assert.equal(t.totalArtifacts,1);assert.equal(t.admissionPassed,false);assert.equal(t.contradictions.length,1)});
 state('assembly',34,ok({}),{appArgs:{artifacts:[{path:'/sample.json',contentText:'{}',contentType:'application/json'}]}},r=>{
  const t=content(r);assert.equal(t.totalArtifacts,1);assert.equal(t.totalChunks,1);assert.deepEqual(t.requiredChunkTags,t.chunks.map(c=>c.tagSha256));
 });
 add('scope',[{}],{},t=>{assert.equal(t.targetLayer,'system');assert.equal(t.defaultVisibility,'public')});
 add('edit',[document,prism,true],{},r=>{assert.equal(content(r).durable,true);assert.equal(content(r).owner,owner)});
 add('edit',[{},null,true],{mediaOperation:'patch_graph'},r=>assert.match(content(r).error,/no prismModel/));
 state('cache',35,{hit:true,value:JSON.stringify(prism)}, {},r=>assert.deepEqual(content(r).prismModel,prism));
 state('cache',35,{hit:true,value:{tombstone:true}}, {},r=>assert.equal(content(r).code,'DRAFT_NOT_FOUND'));
 state('cache',35,{}, {},r=>assert.equal(r.op,'batch'),44);
 state('cache',35,{}, {mediaOperation:'put',flowRecord:prism},r=>assert.equal(content(r).draftState.modelKappa,content(r).modelKappa));
 state('cache',35,{}, {mediaOperation:'delete'},r=>assert.equal(content(r).deleted,true));
 state('drafts',44,{}, {mediaOperation:'list'},r=>assert.deepEqual(content(r).drafts,[]));
 state('drafts',44,{}, {},r=>assert.equal(content(r).durableChecked,true));
 const ids=Array.from({length:66},(_,i)=>'entry-'+i);
 state('drafts',44,batch(ok(ids),ok(ids)), {},r=>{
   assert.equal(r.op,'batch');assert.equal(r.ops.length,7);assert.deepEqual(r.ops.flatMap(req=>JSON.parse(req.body).entryUUIDs),ids.slice(2));
 },47);
 const chunk2={...file,chunkIndex:1,blake3:'two'};
 const rows=[entry('first',1,document),entry('high',4294967300,{...document,summary:'latest'}),entry('stale',4294967295,{...document,tombstone:true}),entry('other',4294967301,{...document,owner:'uor://other'}),entry('part1',4,file),entry('part2',5,chunk2)];
 const payload=batch(ok(rows));
 add('readDrafts',[payload],{},x=>{assert.equal(x.docs.length,1);assert.equal(x.docs[0].rekorUuid,'high');assert.equal(x.pieces.length,2)});
 add('listEntry',[document,[file]],{},x=>{assert.equal(x.stagedDraftArtifacts[0].complete,false);assert.equal(x.stagedDraftArtifacts[0].receivedChunks,1)});
 state('open',47,payload,{mediaOperation:'list'},r=>{const t=content(r);assert.equal(t.count,1);assert.equal(t.drafts[0].stagedDraftArtifacts[0].complete,true)});
 state('open',47,payload,{},r=>{const t=content(r);assert.equal(t.summary,'latest');assert.deepEqual(t.prismModel,prism)});
 state('open',47,payload,{mediaOperation:'get_artifact',draftPath:file.path,chunk:1},r=>assert.equal(content(r).blake3,'two'));
 state('open',47,payload,{mediaOperation:'get_artifact',draftPath:file.path},r=>assert.equal(content(r).chunks.length,2));
 state('open',47,payload,{mediaOperation:'get_artifact',draftPath:'/different'},r=>assert.equal(content(r).code,'ARTIFACT_CHUNK_NOT_FOUND'));
 state('open',47,batch(ok([...rows,entry('deleted',4294967302,{...document,tombstone:true})])),{},r=>assert.equal(content(r).code,'DRAFT_NOT_FOUND'));
 const receipt=ok({published:{logIndex:5}});
 add('ack',[receipt],{},r=>assert.deepEqual(r,{rekorUuid:'published',rekorLogIndex:5}));
 add('ack',[{status:409,headers:{location:'/api/v1/'+'f'.repeat(80)}}],{},r=>assert.equal(r.rekorUuid,'f'.repeat(80)));
 state('anchored',43,batch(receipt),{scope:document},r=>{assert.equal(content(r).stored,true);assert.equal(content(r).durable,true)});
 state('anchored',43,batch(receipt),{scope:document,mediaOperation:'delete'},r=>assert.equal(content(r).deleted,true));
 state('anchored',43,batch({status:503}),{scope:document},r=>assert.equal(content(r).code,'REKOR_DRAFT_ANCHOR_FAILED'));
 state('delta',45,{}, {},r=>assert.equal(parsed(r).error.message,'Bad stage'));
 const pendingRpc={result:{structuredContent:{admissible:true},content:[{type:'text',text:''}]}};
 for(const item of [receipt,{status:503}])state('handoff',46,item,{scope:document,pendingRpc,pendingUri:{op:'respond',status:200,bodyBase64:'stale'}},r=>{
  assert.ok(!('bodyBase64'in r));assert.equal(content(r).durableDraft.durable,item===receipt);assert.deepEqual(JSON.parse(parsed(r).result.content[0].text),content(r));
 });
 add('profile',[account],{proposedAccount:{profile:{visibility:'other'}}},r=>assert.equal(content(r).code,'INVALID_VISIBILITY'));
 add('profile',[account],{proposedAccount:{profile:{avatarDataUrl:'x'.repeat(32769)}}},r=>assert.equal(content(r).code,'AVATAR_TOO_LARGE'));
 state('accounts',61,batch(ok([])),{action:1},r=>assert.equal(content(r).found,false));
 state('accounts',61,batch(ok(ids)),{action:1},r=>assert.deepEqual(JSON.parse(r.ops[0].body).entryUUIDs,ids.slice(-12)),62);
 state('accounts',61,batch({ok:false}),{action:3},r=>assert.equal(content(r).code,'INVALID_CUSTODY_SIGNATURE'));
 add('agents',[{userAgents:{agents:[]}},{...account,agents:[{agentAlias:'agent',agentPublicKeyRaw:'key',revoked:false}]}],{},r=>assert.equal(r.userAgents.agents[0].agentAlias,'agent'));
 const auth={action:5,proof:7,oidcProvider:provider,oidcSubject:identity.subject};
 const assertIdentity=(r,s)=>{assert.equal(s.verified,1);assert.equal(content(r).uri,owner)};
 const linked={...account,linkedIdentities:[identity]};
 add('identity',[linked],auth,assertIdentity);
 add('identity',[account],auth,(r,s)=>{assert.equal(s.verified,0);assert.equal(r.status,401)});
 state('account',62,batch(ok([entry('linked',3,linked)])),auth,assertIdentity);
 state('account',62,batch(ok([entry('account',3,account)])),{action:1},r=>assert.deepEqual(content(r).account,account));
 state('account',62,batch(ok([entry('account',3,account)])),{action:3,publicKey:'different'},r=>assert.equal(r.status,403));
 return tests;
}
export const services=[...new Set(examples().map(x=>x.name))];
export function inspectDispatcher(memory,store,get,lookup){
 const segment=new Uint8Array(memory.buffer,1462160,360),prior=segment.slice();
 const chunk=new DataView(memory.buffer,1134476,4),saved=chunk.getInt32(0,true);let n=0;
 try{
  for(const {args,name,test,context} of examples()){
   segment.fill(0);initialize(memory,store,context);
   const inputs=structuredClone(args),output=get(lookup(name)(...inputs.map(x=>store(x))));
   try{test(output,readDispatcher(memory,get));assert.deepEqual(inputs,args)}
   catch(e){assert.fail(name+' observation '+n+' '+e.message.slice(0,340))}
   n++;
  }
 }finally{segment.set(prior);chunk.setInt32(0,saved,true)}
 return n;
}
