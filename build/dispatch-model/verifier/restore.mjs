import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
const head='head',who='uor://sample',id='f'.repeat(40),releaseKappa='K',candidateRevision='new',targetVersion='1.1.0';
const snapshot={workspace:{address:'genesis',uri:'uor://uor/containers',revision:head,version:'1.0.0'},revision:head,version:'1.0.0',prismSummaries:[{prism:'alpha',inSpec:true,facetBitmask:7}],simdLoweringContract:{requiredFacetMask:7,facetBits:{uml:1,opl:2,flow:4}},prisms:{alpha:{prism:'alpha'}}};
const reader={uri:who,role:'maintainer',isMaintainer:true,authorizedResources:['uor://*'],publicKeyRaw:'pk'};
const edit={op:'upsert_concern',prism:'alpha',payload:{id:'risk',summary:'test'}};
const candidate={uuid:id,logIndex:1,actorUri:who,predicate:{releaseKappa,expectedRevision:head,candidateRevision,targetVersion,operations:[edit]}};
const approval={uuid:'a',actorUri:who,logIndex:2,isMaintainer:true,predicate:{candidateUuid:id,releaseKappa,decision:'approve'}};
const promotion={uuid:'p',actorUri:who,logIndex:3,isMaintainer:true,predicate:{candidateUuid:id,releaseKappa,predecessorRevision:head,targetRevision:candidateRevision,targetVersion,channel:'stable'}};
const proposed={candidates:[candidate],approvals:[approval],promotions:[]};
const directory={...proposed,promotions:[promotion]};
const base={snapshot,directory,reader,admissionState:{adjacencyRows:[0],sha256:'sample'},httpRequest:{origin:'https://example.test'},gatewayId:80,variables:{},operationCode:1};
const active={...base,directory:proposed};
const agentUri=who+'/agents/demo',agentPublicKeyRaw='test-key';
const delegation={uuid:'grant',logIndex:22,predicate:{agentUri,agentAlias:'demo',delegatorUri:who,agentPublicKeyRaw,role:'operator',authorizedResources:['uor://uor/containers']}};
const connected={...reader,uri:agentUri,isDelegatedAgent:true,publicKeyRaw:agentPublicKeyRaw};
const graph=[edit],state={site:snapshot,applied:[]};
const digest=input=>Buffer.from(blake3(input)).toString('hex');
const uleb=n=>{const out=[];do{const next=n>>>7;out.push((n&127)|(next?128:0));n=next}while(n);return Buffer.from(out)};
const payload={op:'test'},mime='application/vnd.in-toto+json',b64=v=>Buffer.from(v).toString('base64');
const env={payloadType:mime,payload:b64(JSON.stringify(payload)),signatures:[{sig:b64('sample')}]};
export const services=['workspace.restore','ledger.snapshot','ledger.advance','ledger.proposal','ledger.workspace','ledger.route','release.evaluate','release.agentProof','release.chunk','release.submit','codec.chunkLength'];
export function examples(){
 const observations=[];
 const add=(name,args,context,test)=>observations.push({name,args,context,test});
 const main=(context,test)=>add('workspace.restore',[],context,test);
 const stable=site=>{
  assert.equal(site.revision,candidateRevision);
  assert.equal(site.version,targetVersion);
  assert.equal(site.workspace.revision,candidateRevision);
  assert.deepEqual(site.prisms.alpha.concerns.risk,edit.payload);
 };
 const accepted=(reply,{site})=>{assert.equal(reply?.status,200);stable(site);assert.equal(site.releaseProposals[0].status,'promoted');assert.equal(site.pureKappaLedger.appliedPromotions.length,1)};
 main(base,accepted);
 main({...base,directory:{...directory,promotions:[promotion,promotion]}},accepted);
 const refused=(reply,{site})=>{
  assert.equal(reply?.status,200);
  assert.equal(site?.revision,head);
  assert.equal(site.pureKappaLedger.appliedPromotions.length,0);
  assert.equal(site.prisms.alpha.concerns,undefined);
 };
 const change=(row,fields)=>({...row,predicate:{...row.predicate,...fields}});
 for(const patch of [{channel:'preview'},{candidateUuid:'unknown'},{predecessorRevision:'stale'},{targetRevision:'other'},{targetVersion:'unrelated'},{releaseKappa:'other'}])
  main({...base,directory:{...directory,promotions:[change(promotion,patch)]}},refused);
 for(const patch of [{approvals:[]},{approvals:[change(approval,{releaseKappa:'other'})]},{promotions:[{...promotion,isMaintainer:false}]},
  {candidates:[]},{candidates:[change(candidate,{expectedRevision:'old'})]},{candidates:[change(candidate,{operations:[]})]}])
  main({...base,directory:{...directory,...patch}},refused);
 for(const n of [2,3,4]){
   const latestCheckpoint={uuid:'checkpoint',logIndex:4,predicate:{stateSnapshot:{version:snapshot.version,revision:head},checkpointLogIndex:n,checkpointRevision:head}};
   main({...base,directory:{...directory,latestCheckpoint}},n===2?accepted:refused);
 }
 const preview={...active,httpRequest:{...base.httpRequest,query:{candidate:id}}};
 main(preview,(reply,{site})=>{stable(site);assert.equal(site.workspace.channel,'preview');assert.equal(site.pureKappaLedger.activeRevision,head);assert.equal(site.previewCandidateUuid,id)});
 main({...preview,directory:{...proposed,candidates:[change(candidate,{expectedRevision:'old'})]}},refused);
 for(const [actor,session,present]of [[reader,'s',false],[connected,null,false],[connected,'s',true],[{...connected,publicKeyRaw:'another'},'s',false]]){
   main({...base,directory:{activeDelegations:[delegation]},reader:actor,session},(reply,{site})=>{
    assert.equal(site.userAgents.agents[0].liveConnected,present);
    assert.equal(site.connectedMcpAgents.sessions.length,Number(present));
   });
 }
 const status=n=>(reply,{continuation,pending})=>{assert.equal(reply?.status,n);assert.equal(continuation,0);assert.equal(pending,null)};
 const effect=(step,op,verify)=> (reply,{continuation,pending})=>{assert.equal(reply?.op,op);assert.equal(continuation,step);verify?.(reply,pending)};
 const op=(operationCode,variables,test,context=active)=>main({...context,operationCode,variables},test);
 const params={candidateUuid:id};
 for(const n of [5,31])op(n,{expectedRevision:head,operations:graph},effect(9,'sha256',(r,p)=>{assert.deepEqual(p.predCore.operations,graph);assert.equal(r.text,canonical({baseRevision:head,operations:graph}))}));
 for(const [n,step] of [[6,10],[7,11],[15,21]]){
  op(n,params,effect(step,'sha256',(r,p)=>{assert.equal(p.cand.uuid,id);assert.equal(p.isPromo,n!==6);assert.equal(r.text,canonical(p.pred))}));
  op(n,{candidateUuid:'missing'},status(404));
 }
 op(7,params,status(409),base);
 op(7,params,status(400),{...active,directory:{...proposed,approvals:[]}});
 op(19,params,status(404));
 op(16,params,status(400));
 const grant={ownerAlias:'sample',agentAlias:'demo',role:'operator',agentPublicKeyRaw};
 const checkGrant=effect(21,'sha256',(r,p)=>{assert.equal(p.isDelegPrep,true);assert.equal(p.pred.agentUri,agentUri);assert.equal(p.pred.scopes.length,7);assert.equal(r.text,canonical(p.pred))});
 op(8,grant,checkGrant);
 op(8,{},status(400));op(8,{...grant,role:'maintainer'},status(400));
 op(9,{agentUri},effect(21,'sha256',(r,p)=>{assert.equal(p.isRevokePrep,true);assert.equal(p.pred.reason,'Revoked')}));
 op(9,{},status(400));
 const submit=effect(12,'ed25519_verify',(r,p)=>{
   assert.deepEqual(p.stmt,payload);assert.equal(p.env.publicKeyRaw,'pk');
   assert.equal(p.payloadBytesLen,JSON.stringify(payload).length);assert.equal(r.signatureBase64,b64('sample'));
 });
 op(3,{dsseEnvelope:env},submit);
 op(3,{dsseEnvelope:{...env,publicKeyRaw:'wrong'}},status(401));
 op(3,{dsseEnvelope:{...env,payload:b64('not json')}},status(401));
 op(3,{},status(401));op(3,{dsseEnvelope:env},status(401),{...active,reader:null});
 op(21,{},status(400));
 op(21,{ipnsName:'example',ipnsRecordBase64:b64('test')},effect(15,'fetch',r=>assert.equal(r.method,'PUT')));
 op(21,{ipnsName:'example',ipnsRecordBase64:b64('test')},status(403),{...active,reader:{uri:who,role:'operator'}});
 const chunk=input=>effect(26,'batch',(r,p)=>{
   const bytes=Buffer.from(input),length=uleb(bytes.length);
   const frame=Buffer.concat([Buffer.from('UORC\x03\x00'),length,length,bytes]);
   const result=Buffer.concat([frame,Buffer.from(digest(frame),'hex')]);
   assert.equal(p.pred.uorcChunkBase64,result.toString('base64'));assert.equal(p.uorcBytes,result.length);
   assert.equal(p.blake3,'blake3:'+digest(bytes));assert.equal(r.ops.length,2);assert.equal(r.ops[1].text,canonical(p.pred));
 });
 for(const n of [0,1,127,128,16383,16384,40001,65000]){
   const data=Buffer.alloc(n,254);
   op(18,{path:'/file',contentBase64:b64(data)},chunk(data));
 }
 op(18,{path:'/file',contentText:'Δ'},chunk('Δ'));
 op(18,{path:'/file',contentText:'x'.repeat(65001)},status(400));
 op(18,{path:'bad',contentText:'x'},status(400));
 op(18,{path:'/file',contentText:'text'},status(403),{...active,reader:{uri:who,role:'viewer',authorizedResources:['uor://*']}});
 op(18,{},status(401),{...active,reader:null});
 op(27,{},status(200));
 add('ledger.snapshot',[null],base,r=>stable(r.site));
 add('ledger.advance',[state,promotion],base,r=>stable(r.site));
 add('ledger.proposal',[snapshot,candidate,[]],active,r=>assert.equal(r?.status,'approved_ready_to_promote'));
 add('ledger.workspace',[state,null],active,r=>assert.equal(r?.pureKappaLedger?.candidateCount,1));
 add('ledger.route',[snapshot],{...active,operationCode:1},status(200));
 add('release.evaluate',[snapshot],{...active,operationCode:7,workspace:snapshot,variables:params},effect(11,'sha256'));
 add('release.agentProof',[grant],{...active,operationCode:8,variables:grant},checkGrant);
 add('release.chunk',[snapshot],{...active,variables:{path:'/file',contentText:'Δ'}},chunk('Δ'));
 add('release.submit',[snapshot],{...active,operationCode:3,variables:{dsseEnvelope:env}},submit);
 for(const n of [0,128,65000,65001])add('codec.chunkLength',[n],active,x=>n>65000?assert.equal(x,null):assert.deepEqual(Buffer.from(x),uleb(n)));
 return observations;
}
export function inspectRestore(memory,store,get,lookup){
 const segment=new Uint8Array(memory.buffer,691268,124),prior=segment.slice(),d=new DataView(memory.buffer);
 let n=0;
 try{
  for(const {context,args,name,test} of examples()){
    segment.fill(0);
    for(const [k,addr]of Object.entries({workspace:691336,snapshot:691340,query:691352,variables:691344,reader:691348,admissionState:691380,gatewayId:691360,manifest:691368,publication:691364,session:691304,artifactIndex:691292,directory:691356,httpRequest:691328}))d.setInt32(addr,store(structuredClone(context[k])),true);
    d.setUint8(691325,context.operationCode||0);
    const inputs=structuredClone(args),output=get(lookup(name)(...inputs.map(x=>store(x))));
    const read=off=>get(d.getInt32(off,true));
    try{
      test(output,{site:read(691336),continuation:d.getUint8(691324),pending:read(691376)});
      assert.deepEqual(inputs,args);assert.deepEqual(read(691340),context.snapshot);assert.deepEqual(read(691356),context.directory);
    }catch(e){assert.fail(name+' observation '+n+' '+e.message.slice(0,240))}
    n++;
  }
 }finally{segment.set(prior)}
 return n;
}
