import {authorityCases} from './authority-cases.mjs';
import {blake3} from '@noble/hashes/blake3';
// Expectations describe the public graph and facet contracts. No inherited
// instruction bodies are used as an oracle for the new service signatures.
import assert from 'node:assert/strict';
export function gateCases({table,clean,contracts,run,bundle}){
 const tests=new Map();
 const slots=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel.functions;
 const slot=name=>{const index=slots.findIndex(f=>f.service===name);assert.ok(index>=0,name);return index};
 const id='b'.repeat(80),releaseKappa=bundle.manifest.sourceBlake3,revision=releaseKappa.slice(7);
 const parent=bundle.manifest.parentRevision??JSON.parse(bundle.assets["/mcp-snapshot.json"].bodyText).revision;
 const start={state:{phase:'start'}},pin={expectedSource:releaseKappa},reference='edit-'+revision+'@'+id;
 const message='Supply a flow model, sealed flow run or nonempty step list';
 const rejection={verified:false,admissionKernelVersion:'7.9.0',contradictions:[{code:'FLOW_VERIFICATION_INPUT_REQUIRED',message,prism:'flow-control'}]};
 for(const bad of [{},{flowRun:[]},{flowModel:'wrong'},{steps:[]},{steps:'wrong'}])test(slot('flow.verdict'),[bad,[]],rejection);
 test(slot('flow.verdict'),[{flowRun:{}},[]],{...rejection,contradictions:[{code:'FLOW_CHECKPOINT_SEAL_MISMATCH',message:'Flow run requires a matching checkpoint and emission receipt',prism:'flow-control'}]});
 for(const bad of [{contentText:3},{path:{}},{maxChunkBytes:'12'}])test(slot('compiler.chunks'),[bad,'digest'],{compiled:false,refused:true,code:'INVALID_CHUNK_INPUT'});
 const diagnostic=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.diagnostics.artifactRole;
 const html=bundle.assets['/index.html'].bodyText,worker=bundle.assets['/sw.js'].bodyText;
 const manager=bundle.assets['/manager-app.js'].bodyText;
 for(const [path,source,reason]of [
    ['/index.html',html,'accepted'],['/sw.js',worker,'accepted'],['/manager-app.js',manager,'accepted'],
    ['/index.html','no script','loaderMissing'],['/manager-app.js',worker,'workerInManager'],
    ['/manager-app.js','', 'managerMissing'],['/sw.js','document.title','domInWorker'],['/sw.js','', 'fetchMissing'],
    ['/manager-app.js','self.addEventListener("fetch", fn)','workerInManager'],['/manager-app.js','evt.respondWith(resp)','workerInManager'],
    ['/sw.js','getElementById("x")','domInWorker'],['/unrelated','', 'accepted']]){
   for(const complete of [true,false]){
     const value=!complete&&reason.endsWith('Missing')?'accepted':reason;
     const expected=value==='accepted'?null:[diagnostic.code,diagnostic.messages[value]];
     test(slot('artifact.role'),[{path,complete},source],value);
     test(333,[null,path,source,Number(complete)],expected);
     if(complete)test(378,[null,path,source],expected);
   }
 }
 const rules=JSON.parse(bundle.assets['/artifacts/uorc-rule-table-v1.json'].bodyText);
 for(const [text,ok] of [[html,true],[' '.repeat(412)+html,true],[html+'<button>unbound</button>',false],
    [html+'<a href="/">bad</a>',false],[html.replace('Source Model Kappa:','Absent:'),false],
    [html.replace('manager-app.js','none'),false],[html+'<p style="color:red">x</p>',false],
    ['Ω'.repeat(524289),false],['',false],[null,false]])
   test(slot('standards.document'),[text,rules],ok);
 const file='/probe.bin',data=new Uint8Array([65,226,132,166,255,66]);
 test(slot('artifact.request'),[file,{path:file}],{op:'fetch_cid',path:file});
 for(const [offset,limit] of [[0,1],[1,3],[2,2],[0,6],[5,2147483647],[6,1],[1,0]]){
   const part=Buffer.from(data.slice(offset,offset+limit)),text=part.toString('utf8');
   test(slot('artifact.range'),[data,{path:file,offset,limit}],{
     ok:true,path:file,totalBytes:6,offset,returnedBytes:part.length,contentBase64:part.toString('base64'),
     ...Buffer.from(text).equals(part)?{content:text}:{},blake3:'blake3:'+Buffer.from(blake3(data)).toString('hex')});
 }
 for(const args of [{offset:-1},{limit:1.2},{offset:7},{offset:2147483648},{limit:'1'}])
   test(slot('artifact.range'),[data,{path:file,...args}],{error:'INVALID_ARTIFACT_RANGE',status:400});
 for(const [response,path,error,status] of [
   [{ok:false,status:502},file,'ARTIFACT_NOT_FOUND',502],
   [{ok:true,bodyText:'text only'},file,'ARTIFACT_BYTES_UNAVAILABLE',502],
   [{ok:true,bodyBase64:'ZGF0YQ=='},'/proposals.json','ARTIFACT_NOT_FOUND',404]]){
   test(slot('artifact.inspect'),[response,{path}],{error,status,...response.ok?{}:{path}});
 }
 const draft='prism_workspace_draft',args={action:'open_revision',...pin,reference};
 const get={invoke:{name:draft,arguments:{action:'get_artifact',draftId:'edit-'+revision,recordUuid:id,chunkIndex:0,path:'/workspace/edit.json'}},state:{phase:'retrieved',reference}};
 for(const request of [{},{action:'create',flowId:'x',steps:[]},{action:'run',flowId:'x'},{action:'get',flowId:'x',flowState:{},event:{}}])
   test(slot('flow.execute'),[request,releaseKappa],{error:'INVALID_FLOW_REQUEST'});
 test(slot('agent.workspace'),[{name:'prism_compile',arguments:{}},start],null);
 test(slot('agent.workspace'),[{name:draft,arguments:args},start],get);
 test(slot('agent.workspace'),[{name:'prism_agent_message',arguments:{action:'inbox'}},start],{invoke:{name:'prism_agent_message',arguments:{action:'list'}},state:{phase:'listed'}});
 test(slot('agent.begin'),[args,start],get);
 for(const invalid of [{...args,expectedSource:'bad'},{...args,owner:'uor://other'},{action:'save_revision',...pin,edits:[]}])
   test(slot('agent.begin'),[invalid,start],{error:'REVISION_REQUEST_INVALID'});
 test(slot('agent.begin'),[{...args,reference:'unbound'},start],{error:'INVALID_REVISION_REFERENCE'});
 test(slot('agent.read'),[args,{state:get.state,reply:{found:false}}],{error:'REVISION_UNAVAILABLE'});
 test(slot('agent.read'),[args,{state:{phase:'checked',reference},reply:{}}],{error:'REVISION_PENDING',reference});
 test(slot('agent.compiled'),[args,{...start,reply:{}}],{error:'REVISION_COMPILE_FAILED'});
 test(slot('agent.stored'),[args,{...start,reply:{stored:true}}],{error:'REVISION_WRITE_MISMATCH'});
 const patch={operations:[clean]},v={simdVerified:true,admissible:true,headRevision:parent,expectedRevision:parent,ruleTableRankCount:42,
   ruleTableDynamic:true,kernelSha256:bundle.manifest.sha256,admissionKernelVersion:'7.9.0',contradictions:[]};
 test(slot('agent.reconcile'),[patch,start],{invoke:{name:'prism_reconcile_patch',arguments:patch},state:{phase:'authorized'}});
 for(const role of ['operator','maintainer','contributor']){
   const previous={role,activeRevision:parent,reconciled:true,patchAuthorized:true,deltaVerdict:v};
   if(role==='contributor')test(slot('agent.reconcile'),[patch,{state:{phase:'authorized'},reply:previous}],{result:{...previous,reconciled:false,patchAuthorized:false}});
   else for(const change of [{},{headRevision:'stale'},{kernelSha256:'other'},{ruleTableDynamic:false},{admissionKernelVersion:'7.8.0'},{contradictions:[{}]}]){
     const valid=Object.keys(change).length===0;
     test(slot('agent.reconcile'),[patch,{state:{phase:'evaluated',previous},reply:{data:{evaluateGraphDelta:{...v,...change}}}}],
      {result:{...previous,reconciled:valid,patchAuthorized:valid,deltaVerdict:{...v,...change,admissible:valid}}});
   }
 }
 const candidate={candidateUuid:id,expectedRevision:parent,candidateRevision:revision,status:'ready_to_sign',operations:[clean],
    admission:{eligible:true,admissible:true,predecessorOk:true},releaseKappa};
 const shown={heading:'Graph preview',notice:'Review the proposed operations below. The active runtime is unchanged.',
    candidateUuid:id,revision,parent,releaseKappa,operations:[clean]};
 test(slot('release.preview'),[id,[candidate]],shown);
 test(slot('release.preview'),[id,[{...candidate,status:'approved_ready_to_promote'}]],shown);
 for(const rows of [[],[candidate,candidate],...[{candidateUuid:'missing'},{candidateRevision:'bad'},{expectedRevision:revision},{status:'superseded'},
    {admission:{...candidate.admission,eligible:false}},{admission:{...candidate.admission,admissible:false}},
    {admission:{...candidate.admission,predecessorOk:false}},{releaseKappa:'unverified'},{operations:[]}].map(patch=>[{...candidate,...patch}])])
   test(slot('release.preview'),[id,rows],null);
 function test(slot,args,expected){
   if(!tests.has(slot))tests.set(slot,[]);
   tests.get(slot).push({args,expected});
 }
 const base='uor://uor/containers',me='uor://example',other='uor://second';
 for(const [uri,expected] of [['uor/containers',base],[base,base],['UOR://EXAMPLE/page#here',me],
   ['example?view=graph',me],['uor://uor.foundation/prisms','uor://uor.foundation'],['example/x',null],['',null],[null,null]])
   test(335,[uri],expected);
 const personal={uri:me+'/prisms/demo'},nested={payload:{uri:me+'/a'}},foreign={namespace:other};
 for(const [operation,expected]of [[clean,base],[personal,me],[nested,me],[foreign,other],
   [{facets:{api:{uri:me+'/prisms'}}},me],[{value:{uri:me}},me],[{organization:other},other],[{uri:'uor://prism/user'},base]])
   test(334,[operation],expected);
 for(const [ops,authority,mixed]of [[[],base,false],[[clean],base,false],[[personal,nested],me,false],
   [[clean,personal],me,true],[[personal,clean],me,true],[[personal,foreign],me,true],[[{...nested,...foreign}],me,true]])
   test(303,[null,ops],{authority,mixed});
 const states=['new','review','done'],edge={from:'new',to:'review',event:'offer'},last={from:'review',to:'done',event:'accept'};
 const uml={states,initialState:'new',transitions:[last,edge]};
 const opl={objects:['draft'],processes:['review'],links:[{from:'draft',to:'review'}]};
 function audit(slot,doc,code){test(slot,[doc,[]],code)}
 audit(310,uml,null);
 for(const [partial,code]of [[{states:[]},'EMPTY_OR_INVALID_STATES'],[{states:Array(129).fill('x')},'EMPTY_OR_INVALID_STATES'],
  [{initialState:'unknown'},'UNDEFINED_INITIAL_STATE'],[{states:[...states,'new']},'DUPLICATE_STATE'],
  [{transitions:[edge,last,edge]},'DUPLICATE_TRANSITION'],[{transitions:[{...edge,to:'gone'}]},'UNDEFINED_STATE_TRANSITION'],
  [{transitions:[{...edge,event:0}]},'UNDEFINED_STATE_TRANSITION'],[{transitions:[last]},'UNREACHABLE_STATE'],
  [{transitions:undefined},'UNREACHABLE_STATE'],[{transitions:[]},'UNREACHABLE_STATE'],[{transitions:{}},'UNDEFINED_STATE_TRANSITION']])
   audit(310,{...uml,...partial},'UML_'+code);
 audit(311,opl,null);
 for(const [partial,code]of [[{objects:[]},'EMPTY_OR_INVALID_ENTITIES'],[{processes:['review','review']},'DUPLICATE_ENTITY'],
   [{processes:['draft']},'OBJECT_PROCESS_COLLISION'],[{links:[{from:'draft',to:'draft'}]},'SELF_LOOP_LINK'],
   [{links:[{from:'draft',to:'ghost'}]},'DANGLING_LINK_ENDPOINT'],[{links:'review'},'DANGLING_LINK_ENDPOINT']])
   audit(311,{...opl,...partial},'OPL_'+code);
 const facets={humanStakeholder:{goal:'review'},machineStakeholder:{goal:'publish'},concerns:[{id:'draft'}],
   threats:[{id:'access',control:'roles'}],authorization:{scope:'review'},aesthetics:{scale:1},desiredState:{version:'1.0.0'},
   health:{status:'ready'},api:{uri:me},uml,opl,standardsProfile:contracts[312][0][0]};
 const ok={facetsNonEmpty:true,umlStatesClosed:true,umlReachable:true,oplLinksClosed:true,standardsCatalogClosed:true,uriAndSemverValid:true,controlsBound:true};
 const good={facets,controls:[{uml:'new->review',opm:'draft->review'}]};
 for(const [doc,field,code]of [[good],[{specification:facets}],[{...good,version:'bad'},'uriAndSemverValid','INVALID_SEMVER'],
  [{facets:{...facets,api:{}}},'facetsNonEmpty','EMPTY_MANDATORY_FACET'],
  [{facets:{...facets,uml:{states}}},'umlReachable','UML_UNREACHABLE_STATE'],
  [{facets:{...facets,opl:{...opl,links:[{from:'draft',to:'ghost'}]}}},'oplLinksClosed','OPL_DANGLING_LINK_ENDPOINT'],
  [{...good,controls:[{uml:'new->ghost'}]},'controlsBound','CONTROL_UML_BINDING_MISMATCH'],
  [{...good,controls:[{opm:'draft->ghost'}]},'controlsBound','CONTROL_OPL_BINDING_MISMATCH']]){
    test(308,[doc,[{code:'INVALID_SEMVER'}]],{expected:field?{...ok,[field]:false}:ok,code});
 }
 const report=run(266,[table,[]]).value;
 const claim={op:'record_otel_signal',prism:'otel',payload:{prism:'testnet',severity:'INFO',operationsKappa:run(269,[[clean]]).value,
   ...Object.fromEntries(['specVersion','admissionKernelVersion','ruleTableKappa','userAdmissible','userContradictions','orphans','allPassed','plantedDefectsCaught','plantedDefectsTotal','ruleTableRankCount','closureGates','batteryRevision'].map(k=>[k,report[k]]))}};
 const empty='EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN',fake='FABRICATED_VERIFIER_EVIDENCE_FORBIDDEN';
 const check=(ops,code,stage=[])=>test(191,[ops,stage,table,1,[]],code);
 check([clean,claim],null);
 for(const ops of [[],[null],[{op:'upsert_role_binding',role:'viewer'}],[{...clean,payload:{}}],[{...clean,payload:{id:'missing'}}]])check(ops,empty);
 check([{op:'unknown'}],'UNKNOWN_OPERATION_FORBIDDEN');
 check([{...clean,...personal}],'CROSS_NAMESPACE_CONFLATION_FORBIDDEN');
 check([clean,{...clean,...personal}],'MIXED_NAMESPACE_DELTA_FORBIDDEN');
 check([clean],'INCOMPLETE_RELEASE_ARTIFACT_CLOSURE',[{kind:'unknown'}]);
 check([clean],'HOARE_TESTNET_WITNESS_REQUIRED',[{kind:'chunk',path:'/x'}]);
 check([clean,claim,claim],fake);
 for(const patch of [{batteryRevision:'stale'},{ruleTableKappa:'stale'},{plantedDefectsCaught:53},{plantedDefectsTotal:53},{userAdmissible:false},{userContradictions:[{}]},{orphans:1},{operationsKappa:'wrong'}])
    check([clean,{...claim,payload:{...claim.payload,...patch}}],fake);
 {
 const testIdentity=(name,argumentsList,expected)=>test(slot(name),argumentsList,expected);
 const issuer='https://accounts.google.com',email='reader@example.invalid',rawKey='fixture-public-key';
 const operator='uor://reader/agents/browser',root='uor://reader';
 const good={issuer:'uor://uor.foundation',revoked:false,subject:operator,publicKey:{raw:rawKey},attestedClaims:[{issuer,subject:email}]};
 const list=(...items)=>({issuedCertificates:items.map(certificate=>({certificate}))});
 const live=list(good),inactive={...good,revoked:true},forged={...good,issuer:'uor://unknown'};
 for(const [a,b,pass] of [['abc','ABC',1],['ÁBC','Ábc',1],['a','b',0],['','',0],[null,null,0],['Δ'.repeat(256),'Δ'.repeat(256),1],
   ['λ'.repeat(260),'λ'.repeat(260),0],['x'.repeat(256)+'a','x'.repeat(256)+'b',0],[{},'text',0]])testIdentity('identity.sameName',[a,b],pass);
 const provider=(issuer,clientIds)=>({issuer,clientIds});
 for(const [providers,want] of [[[provider(issuer,['x'])],['x']],[[provider(issuer+'/other',['x'])],[]],
   [[provider('accounts.google.com',['a','b'])],['a','b']],[[null,provider(issuer,3),provider(issuer,['b'])],['b']],[null,[]]])
   testIdentity('oidc.googleClients',[{externalIdentityProviders:providers}],want);
 for(const [record,active] of [[good,1],[inactive,0],[forged,0],[{...good,revoked:null},0],[{...good,subject:'reader'},0],[{...good,publicKey:{}},0]]){
   const dir=list(record);
   testIdentity('authority.controlsSubject',[dir,root,rawKey],active);
   testIdentity('authority.controlsSubject',[dir,operator,rawKey],active);
   testIdentity('authority.ownsKey',[dir,operator,rawKey],active);
   testIdentity('authority.keySubject',[dir,rawKey],active?operator:null);
   testIdentity('authority.googleCertificate',[dir,email.toUpperCase()],active?record:null);
 }
 testIdentity('authority.controlsSubject',[live,'uor://other',rawKey],0);
 testIdentity('authority.controlsSubject',[live,root,'other'],0);
 testIdentity('authority.ownsKey',[live,root,rawKey],0);
 testIdentity('authority.ownsKey',[{},operator,rawKey],0);
 testIdentity('authority.keySubject',[live,'other'],null);
 testIdentity('authority.googleCertificate',[list({...good,attestedClaims:[{issuer:'unrecognized',subject:email}]}),email],null);
 testIdentity('authority.googleCertificate',[live,'another@example.invalid'],null);
 for(const [doc,key,want] of [[live,null,rawKey],[live,rawKey,null],[list(inactive),null,rawKey],[list(forged),null,null],
   [list({...good,publicKey:{}}),null,'system-enrolled'],[{},null,null]])
   testIdentity('authority.subjectConflict',[doc,operator.toUpperCase(),key],want);
 }
 {
   const grant={issuer:'https://prism.uor.foundation',key:'pub',issued:910,now:960,scope:'openid',client_id:'app',accessId:'record',keyDigest:'digest'};
   const source={issuer:'uor://uor.foundation',subject:'uor://user',publicKey:{raw:'pub'},revoked:false};
   const directory={issuedCertificates:[{certificate:source}]};
   const root={iss:grant.issuer,sub:source.subject,iat:960,exp:1260};
   const access={...root,aud:grant.issuer+'/oauth/identity/userinfo',client_id:'app',scope:'openid',jti:'record',cnfKey:'digest'};
   const id={...root,aud:'app',auth_time:910};
   const index=slot('oidc.issueClaims');
   test(index,[grant,directory],{id,access});
   test(index,[{...grant,nonce:'value'},directory],{id:{...id,nonce:'value'},access});
   for(const change of [{issuer:'different'},{key:'wrong'},{scope:'email'},{now:970},{now:909},{client_id:null},{accessId:null},{keyDigest:null}])
     test(index,[{...grant,...change},directory],null);
   for(const change of [{revoked:true},{issuer:'other'},{revoked:null}])
     test(index,[grant,{issuedCertificates:[{certificate:{...source,...change}}]}],null);
 }
 for(const {name,args,want}of authorityCases(parent))test(slot(name),args,want);
 for(const [slot,rows]of tests)contracts[slot]=rows.map(r=>r.args);
 return {has:slot=>tests.has(slot),verify(slot,index,value){
   const {expected}=tests.get(slot)[index],context=slot+' case '+index;
   if(slots[slot].service==='artifact.inspect'){
     const rpc=JSON.parse(value.body);
     assert.equal(rpc.result.isError,true);assert.deepEqual(rpc.result.structuredContent,expected,context);
     assert.equal(rpc.id,index===0?51:1);
   }else if(slot===308){
     assert.deepEqual(value.assessment,expected.expected,context);
     assert.equal(value.issues[0].code,'INVALID_SEMVER');
     assert.equal(value.issues[1]?.code,expected.code,context);
   }else if([191,310,311].includes(slot)){
     const codes=value.issues.map(r=>r.code);
     if(expected===null)assert.deepEqual(codes,[],context);
     else assert.ok(codes.includes(expected),context+' expected '+expected+' got '+codes);
   }else assert.deepEqual(value??null,expected,context);
 }};
}
