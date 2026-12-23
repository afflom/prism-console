import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
import {createPublicKey} from 'node:crypto';
const uri='uor://uor/containers',workspace={uri,revision:'head'},workspaceDigest='tag';
const key=Buffer.from(Array.from({length:32},(_,i)=>255-i)).toString('base64url');
const cert={certificate:{publicKey:{raw:key},role:'maintainer',revoked:false,subject:'uor://tester',issuer:'uor://uor.foundation'}};
const certificates={issuedCertificates:[cert]},base={workspace,workspaceDigest,gatewayId:99,session:null,operationCode:0,snapshot:{},directory:null,reader:{},variables:{},releaseState:{},publication:null};
const statement=(name,predicate={})=>({predicateType:'https://uor.foundation/predicates/'+name+'/v1',subject:[{digest:{sha256:workspaceDigest}}],predicate});
const b64=x=>Buffer.from(x).toString('base64'),digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const pem=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:key},format:'jwk'}).export({type:'spki',format:'pem'});
function logged(stmt,logIndex=2){
 const payload=b64(JSON.stringify(stmt)),signature=b64(Buffer.alloc(64,0x5a));
 const envelope={payloadType:'application/vnd.in-toto+json',payload:b64(payload),signatures:[{keyid:key,sig:b64(signature),publicKey:b64(pem)}]};
 return {logIndex,body:b64(JSON.stringify({spec:{content:{envelope}}})),attestation:{data:payload}};
}
const entry=(name,logIndex,predicate={},extra={})=>({uuid:name+logIndex,logIndex,isMaintainer:true,statement:statement(name,predicate),predicate,...extra});
const grant={role:'operator',agentUri:'uor://agent',agentPublicKeyRaw:'agent-key',delegatorUri:'uor://tester',authorizedResources:[uri]};
const approve=x=>({...x,delegationKappa:digest(canonical(x))}),delegation=entry('agent-delegation',1,approve(grant));
const revocation=entry('agent-revocation',4,{agentUri:'uor://agent'}),agent={isMaintainer:false,publicKeyRaw:'agent-key'};
const candidate=entry('release-candidate',2,{},agent),approval=entry('release-approval',3,{},agent),late=entry('channel-promotion',5,{},agent);
const empty={candidates:[],approvals:[],promotions:[],delegations:[],revocations:[],activeDelegations:[],ledgerTag:workspaceDigest};
const ok={ok:true},reply=x=>({...ok,bodyText:JSON.stringify(x)}),batch=(...results)=>({results}),hashes=batch({sha256:'first'},{sha256:'second'});
const pending=releaseState=>({releaseState}),call=(operationCode,name,fields={},more={})=>({operationCode,...pending({stmt:statement(name,fields),env:{payloadType:'application/vnd.in-toto+json',publicKeyRaw:key,signatureBase64:b64('signature'),payloadBase64:b64('{}')}}),...more});
const error=(code,message)=>(r,s)=>{assert.equal(r.status,code);assert.equal(JSON.parse(r.body).error.message,message)};
const handle=(op,next,extra=()=>{})=>(r,s)=>{assert.equal(r.op,op);assert.equal(s.continuation,next);extra(r,s)};
const content=check=>(r,s)=>{assert.equal(r.status,200);check(JSON.parse(r.body).result.structuredContent,s)};
const closed=error(400,'INCOMPLETE_RELEASE_ARTIFACT_CLOSURE'),badSig=error(401,'Bad DSSE sig');
// The Testnet image loads the rule table before any reader runs and judges a
// submission here. These are the refusals admission.proof made in earlier images.
const tableRequest=handle('fetch_cid',31,r=>assert.equal(r.path,'/artifacts/uorc-rule-table-v1.json'));
function imageExamples(stage,ruleTable){
 stage(5,{value:empty},(r,s)=>{tableRequest(r,s);assert.deepEqual(s.directory,empty)});
 stage(6,batch(reply([])),(r,s)=>{tableRequest(r,s);assert.deepEqual(s.directory,empty)});
 stage(8,{results:[]},tableRequest,{unverified:[]});
 stage(31,reply(ruleTable),(r,s)=>{assert.equal(r.status,401);assert.deepEqual(s.ruleTable,ruleTable)});
 stage(31,{},(r,s)=>{assert.equal(r.status,401);assert.ok(!s.ruleTable)});
 const op={op:'upsert_concern',prism:'console-ui',payload:{id:'abc',summary:'example',implemented:true}};
 const reader={uri:'uor://tester',role:'maintainer',isMaintainer:true};
 for(const [fields,...codes] of [
   [{operations:[]},'EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN'],
   [{operations:[{}]},'UNKNOWN_OPERATION_FORBIDDEN'],
   [{operations:[op],stagedArtifacts:[{}]},'INCOMPLETE_RELEASE_ARTIFACT_CLOSURE','HOARE_TESTNET_WITNESS_REQUIRED'],
   [{operations:[op],stagedArtifacts:[stagedBytes('/x','text/plain',Buffer.from('x'),5).chunks[0]]},'HOARE_TESTNET_WITNESS_REQUIRED']
 ]){
   const predicate={...fields,expectedRevision:'head'};
   stage(12,ok,content(r=>{assert.equal(r.admitted,false);for(const code of codes)assert.ok(r.contradictions.some(x=>x.code===code),code)}),
     call(10,'release-candidate',{...predicate,releaseKappa:digest(canonical(predicate))},{reader,ruleTable}));
 }
}
// The compact image reads the signed tags of a head in groups of 64, up to 512.
// Each staged chunk must hold its place in the whole head, and the next group is
// only requested once every signature of the current one has verified.
function batchExamples(stage,{head,stagedSet,pinned,envelope}){
 const tags=n=>Array.from({length:n},(_,i)=>i.toString(16).padStart(64,'0'));
 const group=(all,start)=>handle('batch',28,(r,s)=>{
  const part=all.slice(start,start+64);
  assert.equal(r.ops.length,part.length);
  part.forEach((tag,i)=>assert.ok(JSON.stringify(r.ops[i]).includes(tag)));
  assert.deepEqual(s.pending.reqTags,part);assert.deepEqual(s.pending.remainingTags,all.slice(start+64));
  assert.equal(s.pending.tagOffset,start);assert.equal(s.pending.tagTotal,all.length);
 });
 const uuid=pending({khUuid:'id'});
 for(const n of [1,64,65,220,512])stage(27,head(tags(n)),group(tags(n),0),uuid);
 for(const bad of [tags(513),[...tags(64),'x'],[...tags(64),7]])stage(27,head(bad),closed,uuid);
 const next=(all,start,results)=>[{results},pending({...envelope,reqTags:all.slice(start,start+64),remainingTags:all.slice(start+64),
  tagOffset:start,tagTotal:all.length,closureUuids:all.slice(start,start+64).map((_,i)=>i)})];
 for(const [n,start] of [[65,0],[220,0],[220,64],[220,128]]){
  const all=tags(n),[good,context]=next(all,start,Array(64).fill(ok));
  stage(30,good,group(all,start+64),context);
  stage(30,{results:good.results.with(63,{})},closed,context);
  stage(30,{results:good.results.slice(1)},closed,context);
 }
 const [last,context]=next(tags(220),192,Array(28).fill(ok));
 stage(30,last,handle('batch',12,(_,s)=>assert.equal(s.pending.awaitingRekorHashes,true)),context);
 stage(30,{results:last.results.with(27,{})},closed,context);
 // This staged chunk is the first of two.
 for(const [tagOffset,tagTotal,accepted] of [[0,2,true],[1,2,false],[64,2,false],[0,1,false],[0,3,false]])
  stage(29,stagedSet,accepted?handle('batch',30):closed,{certificates,...pending({...pinned,tagOffset,tagTotal})});
}
export function examples(ruleTable,batched=false){
 const rows=[];
 const add=(name,args,ctx,test)=>rows.push({name:'ledger.'+name,args,context:{...base,...ctx},test});
 const stage=(ledgerPhase,input,test,ctx={})=>add('resume',[input],{ledgerPhase,...ctx},test);
 const direct=(name,ledgerPhase,input,test,ctx={})=>add(name,[input],{ledgerPhase,...ctx},test);
 if(ruleTable)imageExamples(stage,ruleTable);
 for(const x of ruleTable?[0,32,255]:[0,31,32,255])stage(x,{},error(500,'Bad stage'));
 for(const doc of [reply({x:1}),{bodyText:'{'}])stage(1,doc,r=>assert.deepEqual(JSON.parse(r.body),doc.bodyText==='{'?{fallback:true}:{x:1}),{fallbackDocument:{fallback:true}});
 const docs=batch(...[{title:'catalog'},{proposalIpns:'seed'},{pureKappaGenesis:{},uri},{machine:true},{artifacts:[{id:'a',path:'/a',tagSha256:'tag',blake3:'hash'}]}].map(reply));
 const boot=handle('sha256',4,(r,s)=>{
  assert.equal(s.snapshot.pureKappaGenesis.genesisHeader.proposalIpns,'seed');
  assert.deepEqual(s.snapshot.simdLoweringContract,{machine:true});assert.equal(s.inventory.artifacts[0].downloadUrl,'https://prism.uor.foundation/a');
  assert.equal(s.inventory.artifacts[0].mcpResourceUri,'uor://uor/containers/artifacts/a');assert.equal(s.inventory.artifacts[0].chunks[0].blake3,'hash');
 });
 direct('bootstrap',2,docs,boot,{operationCode:1});stage(2,docs,boot,{operationCode:30});
 stage(2,{},r=>assert.equal(r.status,502),{operationCode:1});
 const bearer=t=>({httpRequest:{headers:{authorization:'Bearer '+t}}}),token='uor1.'+Buffer.from(JSON.stringify({subKey:key})).toString('base64url')+'.sig';
 stage(2,docs,handle('fetch_ipns',3,r=>assert.equal(r.ipns,'seed')),bearer(token));
 for(const t of ['uor1.a','uor1.e30.s.x','uor1.!.sig','no'])stage(3,reply(certificates),error(401,'Bad token'),bearer(t));
 stage(3,reply({}),error(401,'Missing pubKey'),bearer('uor1.e30.s'));
 direct('identity',3,reply(certificates),handle('ed25519_verify',3,(r,s)=>{assert.equal(r.text,token.slice(0,-4));assert.equal(r.publicKeyRaw,key);assert.equal(s.pending.verifyPhase,true)}),bearer(token));
 stage(3,reply({}),handle('sha256',4,(_,s)=>assert.equal(s.delegation.pubRaw,key)),bearer(token));
 stage(3,{},error(401,'Invalid Ed25519 bearer signature'),pending({verifyPhase:true}));
 for(const delegated of [false,true])stage(3,ok,(r,s)=>{assert.equal(s.reader.role,delegated?'operator':'maintainer');assert.equal(s.reader.isMaintainer,!delegated);assert.equal(s.pending,null)},
  pending({verifyPhase:true,cert,pubRaw:key,isAgentDelegation:delegated,deleg:delegation}));
 stage(4,{sha256:'abc'},handle('cache_get',5,(r,s)=>{assert.equal(r.key,'ledger:abc');assert.equal(s.digest,'abc')}));
 stage(5,{},handle('batch',6,r=>assert.equal(r.ops.length,1)));
 stage(5,{value:empty},(_,s)=>assert.deepEqual(s.directory,empty));
 direct('index',6,{},error(500,'Rekor index err'));
 stage(6,batch(reply([])),(_,s)=>assert.deepEqual(s.directory,empty));
 stage(6,batch(reply(['one','two'])),handle('batch',7,r=>assert.equal(r.ops.length,2)),{snapshot:{proposalIpns:'seed'}});
 const candidateProof=logged(statement('release-candidate')),listed=reply([{id:candidateProof}]);
 direct('entries',7,batch(listed,reply(certificates)),handle('batch',8,(r,s)=>{assert.equal(r.ops[0].op,'ed25519_verify');assert.equal(s.unverified[0].actorUri,'uor://tester');assert.equal(s.unverified[0].uuid,'id')}));
 stage(7,batch(reply([{id:logged(statement('agent-delegation'))}])),(_,s)=>assert.deepEqual(s.directory,empty));
 stage(7,batch(listed),handle('batch',8,(_,s)=>assert.equal(s.unverified[0].isCertIssued,false)));
 const sequence=[late,revocation,approval,candidate,delegation];
 direct('replay',8,{results:sequence.map(()=>ok)},(_,s)=>{
  assert.equal(s.directory.candidates[0].actorUri,'uor://agent');assert.equal(s.directory.approvals[0].isOperator,true);
  assert.deepEqual(s.directory.promotions,[]);assert.deepEqual(s.directory.activeDelegations,[]);assert.equal(s.directory.revocations.length,1);
 },{unverified:sequence});
 stage(8,batch(ok,ok,ok,ok,{}),(_,s)=>assert.deepEqual(s.directory.candidates,[]),{unverified:sequence});
 const cp=n=>entry('ledger-checkpoint',n,{checkpointRevision:'r'+n,stateSnapshot:{}});
 stage(8,batch(ok,ok,ok),(_,s)=>assert.equal(s.directory.latestCheckpoint.logIndex,15),{unverified:[cp(3),cp(15),cp(9)]});
 stage(8,batch(ok,ok),(_,s)=>assert.equal(s.directory.candidates[0].uuid,'first'),{unverified:[entry('release-candidate',8,{},{uuid:'first'}),entry('release-candidate',8,{},{uuid:'second'})]});
 const expired=entry('agent-delegation',1,approve({...grant,expiresAt:10}));
 for(const row of [expired,entry('agent-delegation',1,grant),{...delegation,isMaintainer:false}])add('integrate',[empty,row,11],{},r=>assert.deepEqual(r,empty));
 add('integrate',[empty,expired,10],{},r=>assert.equal(r.activeDelegations.length,1));
 const sha={sha256:'hash'},review=pending({pred:{releaseKappa:'k'},cand:{uuid:'id',predicate:{stagedArtifacts:[]}}});
 direct('candidate',9,sha,handle('sha256',9,(r,s)=>{assert.equal(s.pending.releaseKappa,digest(canonical({candidateRevision:'hash',version:1})));assert.deepEqual(JSON.parse(r.text),s.pending.predicate)}),pending({predCore:{version:1}}));
 const checkStatement=type=>content(r=>{assert.equal(r.statement.predicateType,statement(type).predicateType);assert.deepEqual(JSON.parse(Buffer.from(r.payloadBase64,'base64')),r.statement);assert.ok(Buffer.from(r.paeBase64,'base64').toString().startsWith('DSSEv1 '))});
 stage(9,sha,checkStatement('release-candidate'),pending({hasItemSha:true,releaseKappa:'k',nsUri:uri,predicate:{}}));
 stage(10,sha,checkStatement('release-approval'),review);
 direct('prepare',11,sha,checkStatement('channel-promotion'),pending({...review.releaseState,isPromo:true}));
 direct('submit',12,{},badSig);
 const mismatch=error(400,'Pred/tag mismatch');
 for(const op of [10,11,12,13,14])stage(12,ok,mismatch,call(op,'unknown'));
 for(const op of [0,9,15,18,19,21])stage(12,ok,error(500,'Bad action'),call(op,'unknown'));
 direct('admit',12,ok,error(400,'Kappa mismatch'),call(10,'release-candidate',{releaseKappa:'invalid'}));
 stage(12,ok,error(403,'Approval required'),call(10,'ledger-checkpoint'));
 stage(12,ok,error(400,'Bad checkpoint'),call(10,'ledger-checkpoint',{stateSnapshot:{},checkpointRevision:'stale'},{reader:{role:'operator'}}));
 stage(12,ok,handle('batch',12,r=>assert.equal(r.ops.length,2)),call(10,'ledger-checkpoint',{stateSnapshot:{},checkpointRevision:'head'},{reader:{role:'operator'}}));
 direct('review',12,ok,error(404,'No candidate'),call(11,'release-approval'));
 stage(12,ok,error(400,'Bad deleg'),call(13,'agent-delegation',grant));
 stage(12,ok,handle('batch',12,(_,s)=>assert.equal(s.pending.pred.agentUri,grant.agentUri)),call(13,'agent-delegation',approve(grant)));
 stage(12,ok,error(400,'/uri/pk rq'),call(14,'agent-revocation'));
 stage(12,ok,handle('batch',12),call(14,'agent-revocation',{agentUri:uri}));
 direct('publish',12,ok,error(404,'Not pinned'),call(20,'edge-kernel'));
 stage(12,ok,error(403,'RESOURCE_SCOPE_UNAUTHORIZED: uor://uor/containers'),call(17,'staged-uorc-chunk'));
 stage(12,hashes,handle('fetch',13,(r,s)=>{assert.equal(r.method,'POST');const c=JSON.parse(r.body).spec.content;
   assert.equal(c.hash.value,'first');assert.equal(c.payloadHash.value,'second');assert.equal(s.pending.awaitingRekorHashes,false)}),pending({awaitingRekorHashes:true,rekorEnvObj:{example:true}}));
 direct('receipt',13,{status:409,headers:{location:'/entry/uuid'}},handle('fetch',14,(_,s)=>assert.equal(s.pending.uuid409,'uuid')));
 stage(13,{status:409},error(500,'Rekor 409 no UUID'));stage(13,{status:201,...reply({})},error(500,'Rekor empty map'));
 stage(13,{status:503,bodyText:'down'},error(502,'Rekor err: down'));
 for(const n of [13,14])stage(n,{status:201,...reply({id:{logIndex:5}})},content(r=>{assert.equal(r.candidateUuid,'id');assert.equal(r.rekorLogIndex,5)}),{operationCode:10,...pending({uuid409:'id'})});
 stage(15,{ok:false,status:502},content(r=>assert.equal(r.published,false)),{operationCode:21});
 direct('delivery',16,{ok:true,bodyBase64:'abc'},r=>{assert.equal(r.status,200);assert.equal(r.bodyBase64,'abc');assert.equal(r.headers['content-type'],'application/octet-stream')});
 stage(16,{},r=>assert.equal(r.status,502));stage(17,{},error(404,'Boot unavailable'));
 stage(17,reply({}),content(r=>assert.equal(r.data.compiledArtifact.verified,true)),{artifactReference:{}});
 const requested={chunkRequests:[{},{}]},hits=batch(reply(['a','b']),reply(['b','c']));
 direct('chunkIndex',18,{},error(502,'Chunks unanchored'),requested);
 stage(18,hits,handle('batch',19,r=>assert.deepEqual(JSON.parse(r.ops[0].body).entryUUIDs,['a','b','c'])),requested);
 const bytes=Buffer.from('Prism ☁'),parts=stagedBytes('/x','text/plain',bytes,5).chunks,chunkRequests=parts.map(({blake3})=>({blake3}));
 const rowsForChunks=parts.map((x,i)=>({['id'+i]:logged(statement('uorc-chunk',x))})),records=reply(rowsForChunks);
 direct('chunkEntries',19,batch(records),handle('batch',20,(r,s)=>{assert.equal(r.ops.length,2);assert.equal(s.unverified[1].chunkIdx,1)}),{chunkRequests,certificates});
 stage(19,batch(records),error(502,'No chunks verified'),{chunkRequests});
 const staged={chunkRequests,unverified:parts.map((x,chunkIdx)=>({...x,chunkIdx})).reverse(),artifactReference:{blake3:digest(bytes)}};
 direct('assemble',20,batch(ok,ok),content(r=>assert.equal(r.data.compiledArtifact.content,bytes.toString())),staged);
 stage(20,batch(ok,ok),error(502,'BLAKE3 err'),{...staged,artifactReference:{blake3:'wrong'}});
 for(const results of [[],[ok],[{},ok],[ok,{}]])stage(20,{results},error(502,'Bad chunk'),staged);
 stage(20,{},error(502,'Bad chunk'));
 stage(21,sha,checkStatement('agent-delegation'),pending({isDelegPrep:true,agentUri:'uri',pred:grant}));
 stage(21,sha,checkStatement('agent-revocation'),pending({isRevokePrep:true,pred:{agentUri:'uri'}}));
 stage(21,sha,content(r=>assert.equal(r.stage,'approved-awaiting-promotion')),pending({...review.releaseState,afterApprovalStep:true}));
 direct('signature',22,sha,handle('ed25519_verify',12,(r,s)=>{assert.equal(r.publicKeyRaw,key);assert.equal(s.pending.env.signatureBase64,'AQI=')}),pending({...review.releaseState,pkRaw:key,sigB64u:'AQI'}));
 direct('staged',23,{},error(404,'Artifact not found'));stage(23,reply({}),error(400,'Bad entry'),pending({au:'id'}));
 stage(23,reply({id:candidateProof}),error(400,'Bad staged type'),{certificates,...pending({au:'id'})});
 const stagedStmt=statement('staged-uorc-chunk',parts[0]),proof=reply({id:logged(stagedStmt)});
 stage(23,proof,error(403,'Bad signer'),pending({au:'id'}));
 stage(23,proof,handle('ed25519_verify',24,(_,s)=>assert.deepEqual(s.pending.stagedStmt,stagedStmt)),{certificates,...pending({au:'id'})});
 direct('counter',24,{},badSig);stage(24,ok,error(400,'Missing predicate'));
 for(const [i,name] of ['uorc-chunk','edge-kernel','edge-kernel-head'].entries())stage(25,hashes,checkStatement(name),pending({artKindIdx:i,stagedPred:{blake3:'x',manifest:{sha256:'y'},kernelSha256:'z'}}));
 direct('artifact',26,hashes,checkStatement('staged-uorc-chunk'),pending({blake3:'x',pred:parts[0]}));
 stage(26,hashes,error(400,'Payload >= 85 KB'),pending({blake3:'x',pred:{note:'x'.repeat(87040)}}));
 for(const n of [27,28,29,30])stage(n,{},closed);
 const head=tags=>reply({id:logged(statement('edge-kernel-head',{requiredChunkTags:tags}))});
 direct('head',27,head(['a','b']),handle('batch',28,(r,s)=>{assert.equal(r.ops.length,2);assert.deepEqual(s.pending.reqTags,['a','b'])}),pending({khUuid:'id'}));
 for(const tags of [[],Array(65).fill('x')])stage(27,head(tags),closed,pending({khUuid:'id'}));
 const reqTags=['a','b'],closureTags=[['id0'],['id1']],envelope={reqTags,closureTags,env:{payloadType:'application/vnd.in-toto+json',publicKeyRaw:key,signatureBase64:b64('signature'),payloadBase64:b64('{}')}};
 direct('tags',28,hits,handle('batch',29,(r,s)=>assert.deepEqual(s.pending.closureTags,[['a','b'],['b','c']])),pending({reqTags}));
 stage(28,batch(reply(['id'])),closed,pending({reqTags}));
 stage(28,batch(reply(['1','2','3','4','5','6','7'])),handle('batch',29,(_,s)=>assert.equal(s.pending.closureTags[0].length,6)),pending({reqTags:['a']}));
 direct('closure',29,batch(records),handle('batch',30,(r,s)=>{assert.equal(r.ops.length,2);assert.deepEqual(s.pending.closureUuids,[0,1])}),{certificates,...pending(envelope)});
 stage(29,batch(records),closed,pending(envelope));
 const stagedSet=batch(reply([{id:logged(stagedStmt)}])),pinned={reqTags:['a'],closureTags:[['id']],pinnedMap:{id:true},...(batched?{tagOffset:0,tagTotal:2}:{})};
 if(batched)batchExamples(stage,{head,stagedSet,pinned,envelope});
 stage(29,stagedSet,handle('batch',30),{certificates,...pending(pinned)});
 for(const extra of [{isPromoClosure:true},{pinnedMap:{}}])stage(29,stagedSet,closed,{certificates,...pending({...pinned,...extra})});
 for(const closureUuids of [[0],[1],[0,0],[0,2],[]])stage(30,batch(ok,ok),closed,pending({...envelope,closureUuids}));
 direct('coverage',30,batch(ok,{},ok),handle('batch',12,(r,s)=>{assert.equal(s.pending.awaitingRekorHashes,true);assert.equal(r.ops.length,2)}),pending({...envelope,closureUuids:[1,0,0]}));
 stage(30,batch({},ok),closed,pending({...envelope,closureUuids:[1,0]}));
 return rows;
}
import {stagedBytes} from './uorc.mjs';
export const services=[...new Set(examples().map(x=>x.name))];
export const addresses={workspace:691336,snapshot:691340,query:691352,variables:691344,reader:691348,admissionState:691380,gatewayId:691360,manifest:691368,publication:691364,session:691304,artifactIndex:691292,directory:691356,httpRequest:691328,rpcRequest:691332,workspaceDigest:691284,unverified:691296,artifactReference:691300,chunkRequests:691308,delegationRequest:691316,fallbackDocument:691320,certificates:691372,releaseState:691376};
const ruleTableSlot=1462440;
export function observations(read,continuation){
 return {continuation,digest:read(691284),inventory:read(691292),unverified:read(691296),delegation:read(691316),reader:read(691348),directory:read(691356),pending:read(691376),snapshot:read(691340),ruleTable:read(ruleTableSlot)};
}
export function inspectLedger(memory,store,get,lookup,{ruleTable,batched=false}={}){
 const segment=new Uint8Array(memory.buffer,691268,124),prior=segment.slice(),d=new DataView(memory.buffer),priorTable=d.getInt32(ruleTableSlot,true);
 let n=0;
 try{
  for(const {context,args,name,test} of examples(ruleTable,batched)){
   segment.fill(0);d.setInt32(ruleTableSlot,context.ruleTable?store(structuredClone(context.ruleTable)):0,true);
   for(const [k,addr]of Object.entries(addresses))d.setInt32(addr,store(structuredClone(context[k])),true);
   d.setUint8(691325,context.operationCode);
   d.setUint8(691324,context.ledgerPhase??0);
   const inputs=structuredClone(args),output=get(lookup(name)(...inputs.map(x=>store(x))));
   try{
    test(output,observations(off=>get(d.getInt32(off,true)),d.getUint8(691324)));
    assert.deepEqual(inputs,args);
   }catch(e){assert.fail(name+' observation '+n+' phase '+context.ledgerPhase+' '+e.message.slice(0,280))}
   n++;
  }
 }finally{segment.set(prior);d.setInt32(ruleTableSlot,priorTable,true)}
 return n;
}
