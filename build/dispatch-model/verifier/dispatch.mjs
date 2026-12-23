// Expectations derive from the public manifest, request protocol and kernel
// reply contract. No table of the candidate's compiled routing decisions is read.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {servedOrigin,stable} from './modeled-origin.mjs';
export function protocolCases(source){
 const rows=[];
 const add=(method,args,expected,mode,readback={})=>rows.push({name:({request:'flow.request',inspect:'flow.inspect',prepare:'capability.prepare',artifact:'draft.artifact',document:'draft.document'})[method]||'mcp.'+method,args,expected,mode,readback});
 const request=(method,params,id=73,headers={})=>({method:'POST',headers,bodyText:JSON.stringify({jsonrpc:'2.0',id,method,params})});
 const rpc=(method,params,effect,mode,readback={})=>add('dispatch',[request(method,params)],effect,mode,{1462484:73,...readback});
 const kernel=source.models['/artifacts/edge-kernel-manifest.json'].admissionKernelVersion;
 const manifest=source.models['/mcp-manifest.json'].initialize;
 assert.match(manifest.instructions,/rank-12 anti.opaque-passive-mcp-interface/);
 assert.match(manifest.instructions,/rank-39 anti.cross-namespace-conflation/);
 const expose={'access-control-allow-origin':'*','access-control-expose-headers':'Mcp-Session-Id, MCP-Protocol-Version, WWW-Authenticate, X-UOR-Admission-Kernel','x-uor-admission-kernel':kernel};
 const common={'content-type':'application/json',...expose,'cache-control':'no-store',pragma:'no-cache'};
 const auth=id=>({op:'respond',status:401,headers:{...common,'www-authenticate':'Bearer resource_metadata="'+servedOrigin(source)+'/.well-known/oauth-protected-resource/mcp"'},
  body:JSON.stringify({jsonrpc:'2.0',id,error:{code:-32001,message:'Authentication required: private user or agent resources cannot be discovered anonymously'}})});
 const owner='uor://sampler',args={owner,agentUri:owner+'/agents/one',namespace:owner,uri:owner+'/record'};
 for(const name of ['get_workspace','list_containers','prism_workspace_draft','prism_agent_storage','prism_agent_message']){
  const params={name,arguments:args};
  add('access',[request('tools/call',params),name,args],[auth(51)],0);
  for(const value of [args,JSON.stringify(args)])rpc('tools/call',{name,arguments:value},auth(73),0);
 }
 rpc('resources/read',{uri:args.uri},auth(73),0);
 for(const version of ['2024-11-05','2025-03-26','2025-06-18','2025-11-25','unknown','',null]){
  const protocolVersion=version&&version!=='unknown'?version:'2025-11-25';
  const result={...manifest,protocolVersion,serverInfo:{name:'uor/containers',version:source.version},
   _meta:{'uor/pureKappaWriteLoop':true,'uor/rekorLedger':'https://rekor.sigstore.dev','uor/edgeKernelMode':'wasm-effect-kernel','uor/operatingContextUri':'uor://uor/context/agent-operating-context','uor/admissionSpecVersion':source.version,'uor/admissionKernelVersion':kernel}};
  const reply=id=>({op:'respond',status:200,headers:{...common,'mcp-session-id':'uor-gmi-1490','mcp-protocol-version':protocolVersion},body:JSON.stringify({jsonrpc:'2.0',id,result})});
  add('initialize',[version],reply(51),0);
  rpc('initialize',{protocolVersion:version},reply(73),0);
 }
 rpc('ping',{}, {op:'respond',status:200,headers:common,body:JSON.stringify({jsonrpc:'2.0',id:73,result:{}})},0);
 for(const method of ['notifications/initialized','notifications/cancelled'])rpc(method,{}, {op:'respond',status:202,headers:expose},63);
 for(const method of ['tools/list','resources/list','resources/templates/list','prompts/list','prompts/get']){
  const params={cursor:'next'};
  rpc(method,params,{op:'fetch_cid',path:'/mcp-manifest.json'},25,{1462372:method,1462376:params});
 }
 const documents=['containers/artifacts/uorc-rule-table-v1.json','containers/artifacts/mcp-manifest.json','standards/catalog','standards/conformance-witness','context/agent-operating-context','admission/observer-model','runtime/capabilities','runtime/media-projections','runtime/emission-policy','runtime/flow-control','protocol/oauth-model','prisms/compile/standards'];
 const paths=['uorc-rule-table-v1','mcp-manifest','standards-catalog','standards-conformance-witness','agent-operating-context','admission-observer-model','runtime-capabilities','prism-media-projections','emission-policy','flow-control-model','oauth-protocol-model','standards-catalog'];
 for(const [i,suffix] of documents.entries()){
   const uri='uor://uor/'+suffix;
   rpc('resources/read',{uri},{op:'fetch_cid',path:(i===1?'/':'/artifacts/')+paths[i]+'.json'},i===1?12:i===11?26:11,{1462272:uri});
 }
 for(const [name,mode]of [['prism_assemble_bundle',34],['prism_prepare_release_delta',42],['prism_mutate',18],['prism_verify_testnet',16]]){
  const params={operations:[{op:'verification-example'}]};
  const effect={op:'fetch_cid',path:'/artifacts/uorc-rule-table-v1.json'};
  add('execute',[request('tools/call',{name,arguments:params}),name,params],[effect],mode);
  rpc('tools/call',{name,arguments:JSON.stringify(params)},effect,mode,{1462456:params});
 }
 const output=(value,failed=false)=>{
  const result={_meta:{},structuredContent:value,content:[{type:'text',text:JSON.stringify(value)}],...(failed?{isError:true}:{})};
  return {op:'respond',status:200,headers:common,body:JSON.stringify({jsonrpc:'2.0',id:51,result})};
 };
 const testRequest=request('tools/call',{});
 const table={op:'fetch_cid',path:'/artifacts/uorc-rule-table-v1.json'};
 const bad=(code,message)=>output({code,error:message},true);
 const lookup=(name,op)=>add('compiler',[testRequest,{action:name}],op[0],op[1]);
 lookup('project_oauth',[{op:'fetch_cid',path:'/artifacts/oauth-protocol-model.json'},30]);
 lookup('inspect',[{op:'fetch_cid',path:'/mcp-manifest.json'},17]);
 {const x={action:'compile_wasm',prismUri:'uor://prism/prisms/compiler'};add('compiler',[testRequest,x],{op:'fetch_cid',path:'/artifacts/console-ui-model.json'},49);}
 for(const [name,params,mode,target] of [['prism_render_media',{},32,'shell'],['prism_compile',{action:'compile_wasm'},49,'compiler']]){
   rpc('tools/call',{name,arguments:params},{op:'fetch_cid',path:'/artifacts/console-ui-model.json'},mode,{1462272:'uor://prism/prisms/'+target,1462456:params});
 }
 lookup('project_context',[{op:'batch',ops:[table,...['/artifacts/admission-observer-model.json','/mcp-manifest.json','/artifacts/standards-catalog.json','/artifacts/runtime-capabilities.json'].map(path=>({op:'fetch_cid',path}))]},31]);
 for(const action of ['get','put','put_artifact','delete','get_artifact'])
  add('draft',[testRequest,{action}],output({error:'draftId required'},true),0);
 const draftKey='uor-draft:'+owner+':doc';
 add('document',[{},draftKey],output({error:'prismModel object or non-empty operations array required for put'},true),0);
 const part=(args,expected)=>add('artifact',[{path:'/test.json',contentText:'{}',...args},draftKey],expected,0);
 for(const path of ['','no-slash'])part({path},bad('INVALID_ARTIFACT_PATH',"path starting with '/' is required for put_artifact"));
 for(const contentText of ['', 'x'.repeat(38501)])part({contentText},bad('ARTIFACT_CHUNK_TOO_LARGE','Artifact chunk bytes must be 1..=38500 (split larger files with chunkIndex/chunkCount).'));
 for(const [chunkIndex,chunkCount] of [[-1,2],[2,2],[1,0],[2147483647,2147483647]])
   part({chunkIndex,chunkCount},bad('INVALID_CHUNK_BOUNDS','chunkIndex must satisfy 0 <= chunkIndex < chunkCount'));
 part({contentText:'{'},output({code:'MALFORMED_JSON_ARTIFACT',error:'Single-chunk .json artifact must parse as valid JSON',path:'/test.json'},true));
 for(const path of ['/test.json','/index.html','/manager-app.js'])
   part({path,contentBase64:Buffer.from('other').toString('base64')},bad('CONFLICTING_ARTIFACT_CONTENT','Text and base64 must identify the same bytes'));
 part({visibility:'private'},bad('DRAFT_E2EE_KEY_REQUIRED','Private artifact chunks require E2EE draftKey.'));
 const flowKey='flow-run:sample';
 for(const action of ['get','advance','delete']){
  const label={get:'get_flow',advance:'advance_flow',delete:'del_flow'}[action];
  add('request',[{flowId:'sample',action}],{op:action==='delete'?'cache_del':'cache_get',key:flowKey},38,{1462380:label,1462384:flowKey});
 }
 const failure='FLOW_CHECKPOINT_SEAL_MISMATCH';
 add('request',[{flowId:'sample',flowState:{steps:[]}}],output({error:failure,code:failure},true),0);
 const verdict=(code,message)=>output({verified:false,contradictions:[{code,message,prism:'flow-control'}],admissionKernelVersion:kernel});
 add('inspect',[{}],verdict('FLOW_VERIFICATION_INPUT_REQUIRED','Supply a flow model, sealed flow run or nonempty step list'),0);
 add('inspect',[{flowRun:{}}],verdict(failure,'Flow run requires a matching checkpoint and emission receipt'),0);
 const streamUri='uor://sampler/shared',issuer='uor://sampler',pk=Buffer.alloc(32,4).toString('base64url');
 const base={issuer,issuerPublicKeyRaw:pk,resources:[issuer+'/resource'],grantee:'uor://named-user'},denied='UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN';
 const prepare=(args,value,failed=true)=>add('prepare',[args],output(value,failed),0);
 for(const bad of [{issuer:''},{issuerPublicKeyRaw:''},{resources:[]},{resources:'bad'}])
   prepare({...base,...bad},{error:'issuer, issuerPublicKeyRaw, and non-empty resources array required'});
 prepare({...base,grantee:'named-user'},{error:"grantee must be a valid uor:// URI or '*'"});
 prepare({...base,grantee:'*'},{code:denied,error:'Wildcard grant requires streamUri'});
 prepare({...base,grantee:'*',streamUri,resources:[issuer+'/agents/private']},{code:denied,error:"Wildcard grantee '*' forbidden over /agents/ resources"});
 for(const [ttlSec,duration]of [[0,86400],[60,86400],[61,61],[2592000,2592000],[2592001,86400]]){
  for(const wildcard of [false,true]){
   const sub=wildcard?'*':base.grantee;
   const claims={typ:'uor.capability-grant.v1',iss:issuer,sub,...(wildcard?{streamUri}:{}),resources:base.resources,scopes:['read'],issuerPublicKeyRaw:pk,iat:1700000000,exp:1700000000+duration};
   const canonicalBytes=Buffer.from(JSON.stringify(Object.fromEntries(Object.keys(claims).sort().map(k=>[k,claims[k]]))));
   prepare({...base,ttlSec,grantee:sub,...(wildcard?{streamUri}:{})},{claims,signingInput:'uor_cap1.'+canonicalBytes.toString('base64url'),algorithm:'Ed25519',header:'X-UOR-Capability'},false);
  }
 }
 const preview={op:'batch',ops:['console-ui-model','oauth-protocol-model','uorc-rule-table-v1','standards-catalog'].map(name=>({op:'fetch_cid',path:'/artifacts/'+name+'.json'}))};
 rpc('tools/call',{name:'prism_preview_candidate',arguments:{}},preview,33);
 const checkGraph=(service,args,expected,mode,readback={},registers={})=>rows.push({name:'graphql.'+service,args,expected,mode,readback,registers});
 const documentsByField={runtimeCapabilities:'runtime-capabilities',mediaProjections:'prism-media-projections',emissionPolicy:'emission-policy',flowControlModel:'flow-control-model'};
 for(let mask=1;mask<16;mask++){
   const entries=Object.entries(documentsByField).filter((_,index)=>mask&(1<<index));
   const ops=entries.map(([,file])=>({op:'fetch_cid',path:'/artifacts/'+file+'.json'}));
   const many=ops.length>1;
   checkGraph('catalog',['query { '+entries.map(([field])=>field).reverse().join(' ')+' }'],many?{op:'batch',ops}:ops[0],many?39:36,many?{}:{1462388:entries[0][0]},{1462396:many?mask:0});
 }
 const ui={op:'fetch_cid',path:'/artifacts/console-ui-model.json'};
 for(const [name,mode]of [['emitConsoleSurface',37],['emitPrismMedia',37],['renderPrismMedia',32],['compilePrismWasm',49]]){
   const query='query { '+name+' }';
   checkGraph('media',[testRequest,query,name],ui,mode,{1462388:name,1462272:'uor://prism/prisms/'+(mode===49?'compiler':'shell')});
 }
 for(const [name,action]of [['getFlowRun','get_flow'],['advanceFlowRun','advance_flow']]){
   const key='flow-run:flow-default';
   checkGraph('flow',['query { '+name+' }',{},name],{op:'cache_get',key},38,{1462380:action,1462384:key,1462388:name});
 }
 for(const transport of [0,1]){
   const stmt='mutation { prepareGraphDeltaStatement }';
   checkGraph('release',[testRequest,stmt,transport],table,63,{1462460:stmt},{1462516:transport,1462320:0});
   for(const [name,mode]of [['prepareReleaseDelta',42],['emitStagedRelease',34]])
     checkGraph('runtime',[testRequest,'query { '+name+' }',transport],table,mode,{1462388:name});
 }
 for(const [service,fields]of Object.entries({account:['userAccount','prepareAccountUpdateStatement','updateUserAccount'],commit:['prepareNamespaceCommitStatement','publishNamespaceCommit'],drafts:['workspaceDraftArtifact','workspaceDrafts','dismissWorkspaceDraft']})){
  for(const name of fields){
    const query='query { '+name+' }';
    for(const target of [service,'dispatch']){
      const args=[testRequest,query,{}];
      if(target==='dispatch')args.push(null);
      checkGraph(target,args,auth(51),0,{1462208:query,1462304:{}});
    }
  }
 }
 checkGraph('resources',[testRequest,'query { mediaProjections }',0],{op:'fetch_cid',path:'/artifacts/prism-media-projections.json'},36,{1462388:'mediaProjections'});
 const invalidEnvelope='INVALID_DSSE_ENVELOPE';
 checkGraph('accountWrite',[null,null,null],bad(invalidEnvelope,'dsseEnvelope required for registerUserAccount'),0);
 checkGraph('accountWrite',[{},owner,[]],bad(invalidEnvelope,'Malformed dsseEnvelope fields'),0);
 checkGraph('publish',[null,'d'],bad(invalidEnvelope,'dsseEnvelope object required'),0);
 checkGraph('publish',[{},'d'],bad('SILENT_MAINTAINER_CUSTODY_BYPASS_FORBIDDEN','dsseEnvelope requires payloadBase64, signatureBase64, and publicKeyRaw'),0);
 const proposals={op:'fetch_cid',path:'/proposals.json'};
 const accountLookup=handle=>({op:'fetch',method:'POST',url:'https://rekor.sigstore.dev/api/v1/index/retrieve',headers:{'content-type':'application/json'},
   body:JSON.stringify({hash:'sha256:'+createHash('sha256').update('uor-account-handle-v1:'+handle).digest('hex')})});
 for(const handle of ['mira','sampler','luna-7']){
   const query='query { checkHandleAvailability(input:$input) }';
   checkGraph('enrollment',[query,{input:{handle}},'checkHandleAvailability'],{op:'batch',ops:[proposals,accountLookup(handle)]},56,{1462252:handle});
 }
 const publicKeyRaw=Buffer.alloc(32,8).toString('base64url'),signatureBase64=Buffer.alloc(64,7).toString('base64');
 const predicate={subject:owner,handle:'sampler',publicKeyRaw};
 const payload=JSON.stringify({predicateType:'https://uor.foundation/predicates/user-account/v1',predicate});
 const envelope={payloadBase64:Buffer.from(payload).toString('base64'),signatureBase64,publicKeyRaw};
 const type='application/vnd.in-toto+json';
 const dataBase64=Buffer.from(['DSSEv1',type.length,type,Buffer.byteLength(payload),payload].join(' ')).toString('base64');
 const verify={op:'ed25519_verify',publicKeyRaw,signatureBase64,dataBase64,urlSafeSig:false};
 for(const updating of [false,true]){
  const ops=updating?[verify,accountLookup('sampler')]:[verify,proposals,accountLookup('sampler')];
  checkGraph('accountWrite',[envelope,updating?owner:null,[]],{op:'batch',ops},updating?61:58,{1462160:envelope,1462164:publicKeyRaw,1462284:predicate});
 }
 const issue=(message,prism='uor-containers',code='UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN')=>({code,message,prism});
 const surface=message=>issue(message,'console-ui','UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN');
 const absent=[issue('Missing catalog'),issue('Missing standards-conformance-witness.json'),
  surface('console-ui-model.json and prism-app-bundle-manifest.json modelKappa mismatch or missing (Rank 26 / Rank 42)'),
  issue('standards-conformance-witness.json catalogKappa does not match standards-catalog.json kappa (Rank 25 / Rank 42)'),
  issue('standards-conformance-witness.json kernelSha256 does not match edge-kernel-manifest.json sha256 (Rank 25 / Rank 42)'),
  ...['oauth-protocol-model.json','admission-observer-model.json','MCP manifest','rule table','runtime-capabilities.json'].map(name=>issue('Missing '+name)),
  issue('Missing prism-media-projections.json','console-ui','UNMODELED_MEDIA_OUTPUT_FORBIDDEN'),
  issue('Missing emission-policy.json','release-authority','UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN'),
  issue('Missing flow-control-model.json','admission','AD_HOC_FLOW_CONTROL_FORBIDDEN'),
  surface('index.html failed in-Prism HTML5/DTCG provenance or role check'),
  surface('sw.js failed dynamic route bypass, Source Model Kappa, or role check'),
  surface('brand-theme.css missing DTCG oklch tokens or matching Source Model Kappa'),
  surface('manager-app.js failed JS audit, role contract, or Source Model Kappa closure'),
  ...['/index.html','/manager-app.js','/sw.js','/brand-theme.css'].map(file=>surface('Bundle manifest entry or body missing for '+file))];
 rows.push({name:'standards.audit',args:[{}],expected:absent,mode:63,readback:{}});
 const profileSet=Array.from({length:36},(_,i)=>({id:'candidate-'+i,validatorIntegrity:'sha256:'+String(i).padStart(64,'0')}));
 const claims=profileSet.map(row=>({standardId:row.id,validatorIntegrity:row.validatorIntegrity,failedChecks:0,passedChecks:1,negativeChecks:1}));
 const record=value=>({ok:true,bodyText:JSON.stringify(value)});
 for(const [verifications,contradictions]of [[[],[]],[claims.slice(1),[]],[claims.map(()=>claims[0]),[]],[claims,[issue('Wrong kernel')]]]){
  const results=Array(14).fill(null);
  results[0]=record({standards:profileSet});
  results[13]=record({type:'uor.standards-conformance-witness.v1',allPassed:true,conformanceLevel:'full',verifications});
  const expected={type:'uor.standards-conformance-witness.v1',specVersion:source.version,admissionKernelVersion:kernel,conformanceLevel:'unverified',allPassed:false,
   verifiedCount:0,catalogCount:36,negativeChecksTotal:0,contradictions,kernelSha256:'',verifications:[],witnessDocument:'/artifacts/standards-conformance-witness.json',consoleUiModelKappa:'',bundleManifestKappa:''};
  rows.push({name:'standards.report',args:[{results},contradictions],expected,mode:63,readback:{}});
 }
 const replayNames=['client.document','client.loopback','client.secret','resource.origin','issuer.binding','runtime.accepted','runtime.externalRejected','media.accepted','media.noRefusalRejected','manifest.coverage','observer.coverage'];
 // Exercise both issuer choices. Legacy images still check the stable
 // issuer and fail the resource check when served elsewhere.
 const moved=servedOrigin(source)!==stable;
 const replayAtOrigin=moved&&!JSON.stringify(source.runtime.services['protocol.replay']).includes(stable);
 const passing=moved&&!replayAtOrigin?[1,2]:[1,2,3];
 for(const [index,document,accept]of [
   [0,{},-1],
   [0,{authorizationServerMetadata:{issuer:stable}},replayAtOrigin?-1:4],...(moved?[[0,{authorizationServerMetadata:{issuer:servedOrigin(source)}},replayAtOrigin?4:-1]]:[]),
   [1,{prisms:Array(12).fill({})},10],
   [3,{tools:Array(28).fill({}),machineJourneys:Array(33).fill({})},9]
 ]){
  const results=Array(7).fill(null);results[index]=record(document);
  const checks=replayNames.map((id,i)=>({id,pass:passing.concat(accept).includes(i)}));
  const expected={type:'uor.capability-conformance-transcript.v1',specVersion:source.version,admissionKernelVersion:kernel,externalCimdFetched:false,
    checks,replayedChecksPassed:passing.length+Number(accept>=0),allPassed:false};
  rows.push({name:'protocol.replay',args:[{results}],expected,mode:63,readback:{}});
 }
 return rows;
}
export function inspectDispatch(source,{invoke,memory,store,get}){
 const bytes=new Uint8Array(memory.buffer),words=new DataView(memory.buffer);
 const rows=protocolCases(source);
 for(const [i,{name,args,expected,mode,readback,registers={}}]of rows.entries()){
  bytes.fill(0,1462160,1462520);words.setUint32(1462484,store(51),true);words.setUint32(1462436,63,true);
  const label=name+' observation '+i;
  const returned=invoke(name,structuredClone(args));
  assert.deepEqual(returned,expected,label);
  assert.equal(words.getUint32(1462436,true),mode,label);
  for(const [offset,value]of Object.entries(registers))assert.equal(words.getUint32(+offset,true),value,label);
  for(const [offset,value]of Object.entries(readback))assert.deepEqual(get(words.getUint32(+offset,true)),value,label);
 }
 bytes.fill(0,1462160,1462520);
 return rows.length;
}
