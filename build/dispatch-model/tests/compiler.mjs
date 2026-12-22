import {examples as contextExamples} from '../verifier/contexts.mjs';
import {inputExamples} from '../verifier/inputs.mjs';
import {lexicalExamples} from '../verifier/lexemes.mjs';
import {pathExamples,sequenceExamples} from '../verifier/path-layout.mjs';
import {rangeExamples} from '../verifier/ranges.mjs';
import {cacheExamples} from '../verifier/worker.mjs';
import {driverExamples} from '../verifier/driver-ports.mjs';
import {layoutExamples} from '../verifier/layouts.mjs';
import {examples as planExamples} from '../verifier/plans.mjs';
import {examples as operandExamples} from '../verifier/operands.mjs';
import {invalidRules} from '../verifier/domains.mjs';
import {canonical} from "../verifier/canonical.mjs";
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {boot,loadHost,sourcePath} from './runtime.mjs';

// Change the instruction printer through the normal workspace edit API.
// Exercise that printer again after a cold start from just the child bundle.
export async function exerciseCompiler(bundle){
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const decode=b=>host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'test');
 const create=async (b,portable=false)=>{
   const {wasmBytes,assets}=await decode(b);
   const names=[sourcePath,'/artifacts/prism-runtime-library.json'];
   return boot(host,wasmBytes,new Map(names.map(key=>[key,assets.get(key)])),portable);
 };
 const call=await create(bundle);
 const rebuild=(session,context={})=>session({action:'rebuild_workspace',context:{view:'bundle',...context}});
 const name='compiler.serviceLine',edit={op:'setProjection',service:name,path:[1],value:'\r\n'};
 const response=await rebuild(call,{expectedSource:bundle.manifest.sourceBlake3,edits:[edit]});
 assert.ok(!response.isError,response.structuredContent.code);
 const {bundle:child,releaseReady}=response.structuredContent;
 assert.equal(releaseReady,false);
 assert.notEqual(child.manifest.sha256,bundle.manifest.sha256);
 const runtime=JSON.parse(child.assets['/artifacts/prism-runtime-library.json'].bodyText);
 const slots=runtime.kernel.functions;
 const slot=slots.findIndex(f=>f.service===name)+runtime.kernel.imports.length;
 const convert=(command,input)=>execFileSync('wasm-tools',[command,'-'],{input,maxBuffer:14<<20});
 for(const [current,ending] of [[bundle,'\n'],[child,'\r\n']]){
   const wat=convert('print',Buffer.from(current.wasmBase64,'base64')).toString();
   const tapped=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "printer" (func '+slot+')))');
   for(const portable of [false,true]){
     const env=host.createHostEnv();
     const compiled=portable?{parsed:host.parseWasmPortable(tapped)}:await host.compileKernel(tapped);
     const instance=await host.instantiateKernel(compiled,env.imports);env.attach(instance);
     new Uint8Array(instance.exports.memory.buffer).set(Buffer.from('drop'),800000);
     const record=[];
     instance.exports.printer(env.alloc(record),800000,4);
     assert.deepEqual(record,['drop',ending]);
   }
 }
 for(const portable of [false,true]){
   const attempt=await rebuild(await create(child,portable));
   assert.ok(!attempt.isError,attempt.structuredContent.code);
   assert.ok(JSON.stringify(attempt.structuredContent.bundle)===JSON.stringify(child),'compiler child drift');
 }
 const parent=await rebuild(call);
 assert.ok(JSON.stringify(parent.structuredContent.bundle)===JSON.stringify(bundle));
 console.log('Compiler edit changed the generated printer on both engines. Both cold starts reproduced the child and the parent stayed unchanged.');
}

import {blake3} from '@noble/hashes/blake3';
const digest=text=>'blake3:'+Buffer.from(blake3(Buffer.from(text))).toString('hex');
export function compilerCases(functions,contracts,source){
 const expected={};
 const add=(name,inputs,result)=>{
   const slot=functions.findIndex(f=>f.service==='compiler.'+name);
   assert.ok(slot>0,name);
   (contracts[slot]??=[]).push(inputs);
   (expected[slot]??=[]).push(result);
 };
 {
   for(const name of ['emitLiteral','emitSpan']){
     const blank={used:0,data:[],literals:{},code:[]};
     const start=242*65536,entry=[start,'z'];
     add(name,[null,blank,'z'],[null,{used:1,data:[entry],literals:{':z':entry},code:['i32.const '+start+'\ni32.const 1\n'+(name==='emitLiteral'?'call 15\n':'')]}]);
     const full={...blank,used:655360};
     add(name,[null,full,'z'],['PROJECTION_LITERAL_LIMIT',full]);
   }
   for(const [key,args,want] of inputExamples())add(key,[null,...args],want);
   for(const [key,args,want] of lexicalExamples())add(key,[null,...args],want);
   for(const [key,args,want] of pathExamples())add(key,[null,...args],want);
   for(const [key,args,want] of rangeExamples())add(key,[null,...args],want);
   for(const [key,args,want] of contextExamples())add(key,[null,...args],want);
   for(const [args,want] of cacheExamples(source))add('cacheParts',[null,...args],want);
   for(const [key,want]of sequenceExamples())add('byteSequence',[key],want);
   for(const [key,output] of driverExamples(source))add('driverModule',[key],output);
   const recordUuid='aAf9'.repeat(20),other='c'.repeat(64);
   for(const id of [recordUuid,other,'F'.repeat(128),'F'.repeat(129),other.slice(1),other+'g',other+'é'])
     add('recordId',[id],Number(/^[a-fA-F0-9]{64,128}$/.test(id)));
   const lookup={action:'get_artifact',recordUuid,draftId:'abc',path:'/a',chunkIndex:0};
   const request=(patch,want)=>add('recordRequest',[null,{...lookup,...patch}],want);
   request({},recordUuid);
   add('recordRequest',[null,{action:'browse'}],null);
   for(const patch of [{path:''},{draftId:[]},{action:'list'},{chunkIndex:null}]) request(patch,'RECORD_REQUIRES_ARTIFACT_LOOKUP');
   for(const chunkIndex of [-1,0.3,'1']) request({chunkIndex},'EXPECTED_UNSIGNED_INTEGER');
   request({recordUuid:recordUuid+'G'},'BAD_DRAFT_RECORD');
   const op={method:'POST',url:'https://rekor.sigstore.dev/api/v1/index/retrieve'};
   for(const [ops,want] of [[[op],1],[[op,op],1],[[op,{...op,url:op.url+'?other'}],0],[[{...op,method:'GET'}],0],[[],0]])
     add('recordBatch',[{op:'batch',ops}],want);
   add('recordBatch',[{op:'respond',ops:[op]}],0);
   const entry=(ids,status=200)=>({status,bodyText:JSON.stringify(ids),tag:17});
   const results=[entry([other,recordUuid,recordUuid]),entry([other]),entry([other],403),entry({}),{status:200,bodyText:'broken'}];
   add('recordIndex',[{results,tag:'keep'},recordUuid],{results:[entry([recordUuid]),entry([]),...results.slice(2)],tag:'keep'});
   add('recordIndex',[{results:[]},recordUuid],{results:[]});
   add('recordIndex',[{error:true},recordUuid],{error:true});
   for(const [found,id,want]of [[true,recordUuid,1],[true,other,0],[true,undefined,0],[false,other,1],[false,undefined,1]]){
     const body=JSON.stringify({result:{structuredContent:{found,rekorUuid:id}}});
     add('recordReply',[{op:'respond',body},recordUuid],want);
   }
   add('recordReply',[{op:'batch',ops:[op]},recordUuid],1);
 }
 {
   const paths=[sourcePath,'/artifacts/prism-runtime-library.json'];
   const effect={op:'batch',ops:paths.map(path=>({op:'fetch_cid',path}))};
   const request=(args,result,opts={})=>{
     const {name='prism_compile',id='ζ',rpc={},...http}=opts;
     const bodyText=JSON.stringify({jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args},...rpc});
     add('workspaceCall',[{method:'POST',pathname:'/mcp',bodyText,...http}],result?{kind:result,args,id,...(result==='compile'?{effect}:{})}:null);
   };
   const compile={action:'rebuild_workspace'};
   request(compile,'compile');
   request({action:'assemble_kernel_bundle',context:{source:sourcePath}},'compile',{id:0});
   request({action:'assemble_kernel_bundle',context:{source:paths[1]}},null);
   request({action:'assemble_kernel_bundle'},null);
   request({action:'save'},'draft',{name:'prism_workspace_draft'});
   request({action:'test'},null);
   for(const opts of [{name:'other'},{rpc:{method:'tools/list'}},{rpc:{jsonrpc:'1.0'}},{method:'GET'},{pathname:'/other'},{bodyText:'not json'}])
     request(compile,null,opts);
   const details={uploadCount:4,bundleBlake3:'bb',bundleBytes:5000,sourceBlake3:'ss',releaseReady:false};
   const reply=(data,error,projection)=>{
     const structuredContent=error?{code:error,generated:false}:data;
     const result={...(error?{isError:true}:{}),content:[{type:'text',text:JSON.stringify(projection??structuredContent)}],structuredContent};
     add('workspaceReply',[17,data,error],{op:'respond',status:200,headers:{'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify({jsonrpc:'2.0',id:17,result})});
   };
   reply({href:'/π'},null);
   reply({bundle:'redact'},'BAD_REQUEST');
   reply({...details,bundle:{wasmBase64:'omitted'}},null,details);
   reply({...details,uploads:['omitted']},null,details);
   const root={graph:{identityKeys:source.graph.identityKeys},type:'prism.workspace.source.v2',version:'1.52.0',parentRevision:'previous',library:'library'};
   const ok={libraryBlake3:'library',parentRevision:'previous',baseSource:'original',releaseReady:false};
   const validate=(args,patch,want)=>add('workspaceCheck',[null,args,{...root,...patch},'original','library'],want);
   validate({},{},ok);
   validate({context:{source:sourcePath,expectedSource:'original',view:'edit',edits:[]},targetVersion:'1.52.0'},{},ok);
   invalidRules(source,validate);
       validate({},{models:{'/proposals.json':[]}},'PRIVATE_DIRECTORY_IN_BUILD');
   validate({},{models:{private:[{issuedCertificates:{}}]}},'PRIVATE_DIRECTORY_IN_BUILD');
   validate({},{type:'not-source'},'WORKSPACE_SOURCE_INVALID');
   validate({context:'x'},{},'INVALID_CONTEXT');
   validate({context:{unknownFlag:1}},{},'UNSUPPORTED_WORKSPACE_FIELD');
   validate({context:{source:'file:other'}},{},'UNKNOWN_WORKSPACE_SOURCE');
   validate({},{library:'wrong'},'RUNTIME_LIBRARY_MISMATCH');
   validate({context:{expectedSource:'stale'}},{},'STALE_WORKSPACE');
   validate({targetVersion:'2.0.0'},{},'VERSION_MISMATCH');
 }
 {
   const names=Array.from({length:33},(_,i)=>'row'+i);
   const rowPorts={},dynamicControls={};
   for(const name of names){
     const contract={event:'click',exclusive:true,consent:false};
     rowPorts[name]={...contract,allowed:['one','two']};
     dynamicControls[name]={...contract,steps:['two','one'],failure:'notify'};
   }
   const drivers={rowPorts,controller:['header',{field:'ui'},{field:'interactionGraph'},'tail']};
   const ui={interactions:[],interactionFlows:{},dynamicControls};
   const example={drivers,ui};
   const render=(change,want)=>{
     const edited=structuredClone(example);
     change(edited.ui.dynamicControls.row0,edited.ui.dynamicControls,edited.drivers);
     add('controller',[null,edited.drivers,edited.ui,'stamp'],want);
   };
   render(()=>{},['header','stamp','function wireEvents() {\n  installInteractions([], {});\n}\nconst rowControls='+JSON.stringify(dynamicControls)+';\n','tail']);
   render((r,rows,d)=>delete d.controller,'ARRAY_REQUIRED');
   render((r,rows,d)=>d.controller.pop()&&d.controller.pop(),'MISSING_INTERACTION_GRAPH');
   render((r,rows,d)=>d.controller.push({field:'interactionGraph'}),'BAD_CONTROLLER_PROJECTION');
   render((r,rows,d)=>d.controller.push({field:'script'}),'BAD_CONTROLLER_PROJECTION');
   render((r,rows)=>delete rows.row1,'INCOMPLETE_ROW_BINDINGS');
   for(const fields of [{event:'input'},{consent:true},{exclusive:false},{failure:'fail'},{extra:'script'}])
     render(r=>Object.assign(r,fields),'INVALID_ROW_BINDING');
   for(const [steps,want] of [[null,'ARRAY_REQUIRED'],[[],'INCOMPLETE_ROW_EFFECTS'],[['one'],'INCOMPLETE_ROW_EFFECTS'],
     [['one','one'],'INVALID_ROW_EFFECT'],[['one','missing'],'INVALID_ROW_EFFECT'],[['two',1],'INVALID_ROW_EFFECT']])
     render(r=>r.steps=steps,want);
   const {directory,interop,issuer}=source.runtime;
   const emit=(changes,expected,edgeHost=['a','b','c','d'])=>{
     const runtime={directory,interop,issuer,...changes};
     add('edgeHost',[null,{edgeHost},runtime],expected??['a',JSON.stringify(runtime.directory),'b',JSON.stringify(runtime.issuer),'c',JSON.stringify(runtime.interop),'d']);
   };
   emit({});emit({},'ARRAY_REQUIRED',false);emit({},'INVALID_DIRECTORY_POLICY',['a']);
   for(const patch of [{publisher:'uor://other'},{roles:['maintainer']},{grants:{...directory.grants,named:'anonymous'}}])
     emit({directory:{...directory,...patch}},'INVALID_DIRECTORY_POLICY');
   for(const [key,low,high] of [['requestSeconds',30,600],['codeSeconds',10,90],['sessionSeconds',30,900]]){
     for(const n of [low,high])emit({issuer:{...issuer,[key]:n}});
     for(const n of [low-1,high+1,String(low)])emit({issuer:{...issuer,[key]:n}},'INVALID_ISSUER_POLICY');
   }
   emit({issuer:{...issuer,discovery:{...issuer.discovery,issuer:'https://example.invalid'}}},'INVALID_ISSUER_POLICY');
   emit({interop:{...interop,audience:'https://example.invalid'}},'INVALID_INTEROP_POLICY');
 }
 {
   const catalog='/artifacts/standards-catalog.json';
   const outputs={'/a':digest('試験'),'/z':digest(Buffer.from([0,255])),[catalog]:digest('[]')};
   add('outputs',[{}],{});
   add('outputs',[{'/z':{bodyBase64:'AP8='},'/a':{bodyText:'試験'},[catalog]:{bodyText:'[]'}}],outputs);
   const info={parentRevision:'parent',sourceBlake3:'source',libraryBlake3:'library',bundleBlake3:'bundle'};
   const {publisher,target,evidence}=source.graph.handoff;
   const doc={version:'1.52.0',graph:{handoff:{publisher,target,evidence}}};
   const example={...info,kernel:{sha256:'kernel',ruleTableKappa:'table'},machineComponent:{blake3:'component'},app:{modelKappa:'ui'},outputs};
   for(const claims of [{},{releaseReady:true,verified:true}])add('reviewSubject',[doc,{...example,...claims}],{
     type:'prism.release.subject.v1',...info,publisher,target,evidence,version:doc.version,kernelSha256:'kernel',ruleTableKappa:'table',
     modelKappa:'ui',componentBlake3:'component',catalogBlake3:outputs[catalog],outputsBlake3:digest(canonical(outputs))});
 }
 {
   const schema=source.graph.contextSchema.properties.edits.items,criteria=schema.allOf;
   const options=criteria.find(c=>c.if.properties.op.const==='setReaderLimit').then.oneOf;
   const edge={from:'Idle',event:'go',to:'Ready'},button={element:'button',children:['Open'],control:'open'};
   const parameters={route:'home'},service={inputs:['text'],output:{label:'Example'}},flow={initialCredits:3};
   const ui={builtInPrisms:[{prism:'demo',facets:{uml:{states:['Idle','Ready','Closed'],transitions:[edge]}}}],
     document:[button],interactions:[{operation:'navigate',target:'open',parameters}]};
   const client={client_name:'Prism'};
   const root={title:'Example',parentRevision:'parent',models:{'/artifacts/console-ui-model.json':ui,
     '/artifacts/flow-control-model.json':{backpressurePolicy:flow},'/artifacts/oauth-protocol-model.json':{selfClientMetadata:client}},
     graph:{transport:{partBytes:4096},contextSchema:{properties:{edits:{items:{allOf:criteria}}}}},
     runtime:{services:{sample:service},spans:Object.fromEntries(options.map(({properties:p})=>{
       const [name,key]=p.setting.const.split('.');return [name,{[key]:p.value.minimum}];
     }))}};
   const decide=(op,value,extra,want)=>add('editDecision',[null,root,{op,value,...extra}],want);
   const change=(op,value,extra,target,key,mode)=>decide(op,value,extra,{target,key,value,...(mode?{mode}:{})});
   change('setTitle','Prism Δ',{},root,'title');
   change('setPartBytes',24000,{},root.graph.transport,'partBytes');
   change('setClientName','Name',{},client,'client_name');
   decide('setControlLabel','Start',{control:'open'},{target:button,key:'children',value:['Start']});
   change('setRoute','scm',{control:'open'},parameters,'route');
   change('setTransition','Closed',{prism:'demo',from:'Idle',event:'go'},edge,'to');
   change('setProjection',false,{service:'sample'},service,'output');
   change('setProjection','Header',{service:'sample',path:['label']},service.output,['label'],'scalar');
   for(const field of schema.properties.field.enum){
     const max=field==='deadlineBudgetMs'?86400000:field==='defaultRetryAfterSec'?86400:128;
     change('setFlowPolicy',max,{field},flow,field);
     for(const n of [0,max+1,1.5,'42'])decide('setFlowPolicy',n,{field},'INVALID_FLOW_POLICY_VALUE');
   }
   add('readerLimits',[null,root],options);
   add('readerLimits',[null,{}],'ARRAY_REQUIRED');
   add('readerLimits',[null,{graph:{contextSchema:{properties:{edits:{items:{allOf:[]}}}}}}],'READER_SCHEMA_REQUIRED');
   const reader=(setting,n)=>decide('setReaderLimit',n,{setting},'INVALID_READER_LIMIT');
   for(const {properties:p} of options){
     const setting=p.setting.const,[name,key]=setting.split('.');
     change('setReaderLimit',p.value.maximum,{setting},root.runtime.spans[name],key);
     for(const n of [p.value.minimum-1,p.value.maximum+1,0.5])reader(setting,n);
   }
   for(const row of [
     ['setTitle','A',{script:'x'},'UNSUPPORTED_EDIT_FIELD'],['setTitle','Δ'.repeat(33),{},'INVALID_TITLE'],
     ['setClientName','',{},'INVALID_EDIT_TEXT'],['setClientName','<button>',{},'INVALID_EDIT_TEXT'],
     ['setControlLabel','x',{},'UNKNOWN_CONTROL'],['setTransition','X',{prism:'demo'},'BAD_TRANSITION_TO'],
     ['setTransition','Ready',{prism:'invalid'},'UNKNOWN_TRANSITION'],['setRoute','testnet',{control:'missing'},'NOT_A_NAVIGATION_CONTROL'],
     ['setRoute','https://invalid.example',{control:'open'},'INVALID_ROUTE'],['setReaderLimit',3,{setting:'bad'},'UNKNOWN_READER_LIMIT'],
     ['setProjection',null,{service:'sample'},'MISSING_RUNTIME_OUTPUT'],['setProjection',false,{service:'absent'},'UNKNOWN_RUNTIME_SERVICE'],
     ['setFlowPolicy',3,{field:'absent'},'INVALID_FLOW_POLICY_FIELD'],['setPartBytes',1023,{},'INVALID_PART_SIZE'],
     ['setPartBytes',-1,{},'EXPECTED_UNSIGNED_INTEGER'],['setPartBytes',1.5,{},'EXPECTED_UNSIGNED_INTEGER'],
     ['attack','name',{},'UNSUPPORTED_EDIT'],['setClientName',false,{},'MISSING_TEXT']])decide(...row);
   const chain=[{op:'setTitle',value:'Stable'}],base='parent source';
   const checkpoint={type:'prism.workspace.edit.v1',baseSource:base,parentRevision:root.parentRevision,
     operations:chain,resultSource:digest(JSON.stringify(root))};
   const raw=canonical(checkpoint),hash=digest(raw);
   const command=(action,rest)=>({name:'prism_workspace_draft',arguments:{action,draftId:'edit-'+hash.slice(7),
     path:'/workspace/edit.json',chunkIndex:0,...rest}});
   const report={releaseReady:false};
   add('checkpoint',[null,root,base,chain,report],{...report,checkpoint,checkpointBlake3:hash,
     save:command('put_artifact',{visibility:'private',contentType:'application/json',contentText:raw,chunkCount:1}),
     restore:command('get_artifact',{})});
   add('checkpoint',[null,root,base,[{op:'setProjection',value:'Δ'.repeat(8010)}],report],'CHECKPOINT_TOO_LARGE');
   const history=(ctx,want)=>add('history',[null,root,ctx,base],want);
   const replay=checkpoint=>({expectedSource:base,checkpoint,checkpointBlake3:digest(canonical(checkpoint))});
   history({},[]);history(replay(checkpoint),chain);history({edits:chain,expectedSource:base},[]);
   history({edits:chain},'SOURCE_PIN_REQUIRED');history({checkpointBlake3:hash},'CHECKPOINT_REQUIRED');
   history({...replay(checkpoint),partBytes:2048},'AMBIGUOUS_EDIT');
   history({...replay(checkpoint),checkpointBlake3:'stale'},'CHECKPOINT_MISMATCH');
   history(replay({...checkpoint,parentRevision:'stale'}),'CHECKPOINT_MISMATCH');
   history(replay({...checkpoint,operations:[]}),[]);
   history(replay({...checkpoint,operations:null}),'ARRAY_REQUIRED');
   history(replay({...checkpoint,operations:Array(129).fill(chain[0])}),'HISTORY_LIMIT');
 }
 {
   const operations=[{op:'upsert_concern',prism:'console-ui'}],draft={view:'handoff',operations,summary:'Update Δ'};
   const validate=(context,edited,want)=>add('handoffPolicy',[null,context,edited],want);
   validate({view:'bundle'},false,false);
   validate({view:'edit'},true,true);
   validate(draft,false,'REVISION_REQUIRED');
   for(const key of ['summary','operations','includeUploads'])validate({view:'model',[key]:false},true,'HANDOFF_VIEW_REQUIRED');
   for(const fields of [{},{index:1},{includeUploads:false},{includeUploads:true},{operations:Array(128).fill({op:'x'})},
       {summary:'Δ'.repeat(128)},{operations:[{op:'record_otel_signal',prism:'compiler'}]}])validate({...draft,...fields},true,true);
   const fail=(fields,code)=>validate({...draft,...fields},true,code);
   fail({operations:null},'ARRAY_REQUIRED');
   for(const operations of [[],[{}],[{op:''}],[{op:0}],Array(129).fill({op:'x'}),[{op:'x',value:'Δ'.repeat(8000)}]])
     fail({operations},'INVALID_HANDOFF_OPERATIONS');
   for(const row of [{prism:'testnet'},{payload:{prism:'testnet'}}])fail({operations:[{op:'record_otel_signal',...row}]},'VERIFIER_OWNED_TELEMETRY');
   fail({summary:null},'MISSING_TEXT');
   for(const summary of ['', 'a'.repeat(257),'Δ'.repeat(129),...Array.from({length:33},(_,i)=>'a'+String.fromCharCode(i===32?127:i))])
     fail({summary},'INVALID_HANDOFF_SUMMARY');
   for(const fields of [{index:0,includeUploads:false},{includeUploads:1},{includeUploads:'false'}])fail(fields,'INVALID_HANDOFF_RANGE');

   const policy={...source.graph.handoff,chunkBytes:1024},root={version:source.version,graph:{handoff:policy}};
   const report={baseSource:'base',sourceBlake3:'child',parentRevision:'parent',libraryBlake3:'library',checkpoint:{operations:[],memo:'💠'},
       bundleBlake3:'bundle',checkpointBlake3:'checkpoint',reviewSubjectBlake3:'review',kernel:{sha256:'test',ruleTableKappa:'rules'}};
   const assets=Object.fromEntries(policy.files.slice(1).map(({path},i)=>[path,{contentType:i?'application/javascript':'application/json',
        bodyText:i?'a'.repeat(1023)+'💠'+'b'.repeat(1024):'Δ'.repeat(512)}]));
   const {type,target,publisher}=policy;
   const binding={parentRevision:'parent',sourceBlake3:'child',baseSource:'base',libraryBlake3:'library',bundleBlake3:'bundle',
     checkpointBlake3:'checkpoint',reviewSubjectBlake3:'review',type,target,publisher,operations,summary:draft.summary,targetVersion:source.version,kernelSha256:'test',ruleTableKappa:'rules'};
   const draftId='release-'+digest(canonical(binding)).slice(7);
   const request=(action,fields)=>({name:'prism_workspace_draft',arguments:{action,draftId,visibility:'private',...fields}});
   const uploads=[];
   const artifactManifest=policy.files.map(({path,role})=>{
     const {bodyText,contentType}=role==='revision'?{bodyText:canonical(report.checkpoint),contentType:'application/json'}:assets[path];
     const bytes=Buffer.from(bodyText);
     const segments=role==='controller'?[bytes.subarray(0,1023),bytes.subarray(1023,2047),bytes.subarray(2047)]:[bytes];
     const chunks=segments.map((part,chunkIndex)=>{
       uploads.push(request('put_artifact',{path,contentType,chunkIndex,chunkCount:segments.length,contentBase64:part.toString('base64')}));
       return {chunkIndex,rawBytes:part.length,blake3:digest(part)};
     });
     return {path,contentType,rawBytes:bytes.length,blake3:digest(bytes),chunks,chunkCount:chunks.length};
   });
   const finish=request('put',{operations,summary:draft.summary,targetVersion:source.version,kind:type,bundleRebuild:true,
     releaseKappa:'bundle',candidateRevision:'child',expectedRevision:'parent',artifactManifest});
   const emit=(policy,options,want)=>add('handoff',[null,{...root,graph:{handoff:policy}},{...draft,...options},report,assets],want);
   for(const fields of [{},{includeUploads:true},...uploads.map((_,index)=>({index}))])
     emit(policy,fields,{...report,binding,finish,uploads:fields.includeUploads?uploads:fields.index===undefined?[]:[uploads[fields.index]],uploadCount:uploads.length});
   for(const index of [-1,1.5,'0'])emit(policy,{index},'EXPECTED_UNSIGNED_INTEGER');
   emit(policy,{index:uploads.length},'UNKNOWN_PART');
   for(const patch of [{type:'another'},{visibility:'public'},{target:'uor://elsewhere'},{publisher:'uor://other'},
       {files:[]},{chunkBytes:1023},{chunkBytes:38501}])emit({...policy,...patch},{},'INVALID_HANDOFF_POLICY');
   emit({...policy,files:null},{},'ARRAY_REQUIRED');
   emit({...policy,files:policy.files.map(()=>policy.files[0])},{},'INVALID_HANDOFF_TARGET');
   add('handoff',[null,root,draft,report,{}],'BAD_CHUNK_BOUNDARY');
 }
 {
   const docs=source.models,profile='/artifacts/agent-operating-context.json',manifest='/mcp-manifest.json',
     snapshot='/mcp-snapshot.json',ui='/artifacts/console-ui-model.json',catalog='/artifacts/standards-catalog.json';
   const kernel={exports:[['test',0,2],['test2',0,3],['import',0,1],['wrongKind',3,3],['invalid',0,-1],['outside',0,4]],
     imports:['a','b'],functions:[{name:'first'},{name:'second'}]};
   for(const [name,want] of [['test',kernel.functions[0]],['test2',kernel.functions[1]],['invalid','EXPECTED_UNSIGNED_INTEGER'],
      ...['outside','missing','import','wrongKind'].map(k=>[k,'MISSING_MODEL_EXPORT'])])
     add('exportByName',[null,kernel,name],want);
   add('exportByName',[null,{...kernel,functions:{}},'test'],'ARRAY_REQUIRED');
   const context={graph:{type:'example'},version:'2.0',models:{[manifest]:{machineJourneys:[{id:'A'}]},
     [profile]:{layers:{agentProfile:'anonymous'},kappa:'old'},'/artifacts/edge-kernel-manifest.json':{admissionKernelVersion:'5'}}};
   add('agentContext',[null,context],{layers:{agentProfile:'anonymous'},specVersion:'2.0',admissionKernelVersion:'5',
     machineJourneys:[{id:'A'}],workspaceGraph:context.graph});
   for(const [change,error] of [[d=>d[manifest].machineJourneys=[],'INVALID_AGENT_CONTEXT'],
     [d=>delete d[manifest].machineJourneys,'ARRAY_REQUIRED'],[d=>d[profile].layers.agentProfile='publisher','INVALID_AGENT_CONTEXT']]){
     const test=structuredClone(context);change(test.models);add('agentContext',[null,test],error);
   }
   const resources={runtime:{resources:source.runtime.resources},models:{[snapshot]:{adrs:docs[snapshot].adrs},[ui]:{
     builtInPrisms:docs[ui].builtInPrisms,stratification:docs[ui].stratification}}};
   const projected=docs[ui].builtInPrisms.map(row=>{
     const {identity,fields}=resources.runtime.resources;
     const record={type:'prism.contract.v1',...Object.fromEntries(fields.map(k=>[k,row[k]]))};
     if(identity.contract===row.uri)record.identity=identity;
     record.kappa=digest(canonical(record));
     return record;
   });
   add('resourceContracts',[null,resources],projected);
   for(const [change,code] of [
     [p=>p.namespace='bad','INVALID_RESOURCE_POLICY'],[p=>p.identity.decision='missing','INVALID_RESOURCE_POLICY'],
     [p=>p.fields.push('unknown'),'INVALID_RESOURCE_FIELD'],[p=>p.fields.push('version'),'INVALID_RESOURCE_FIELD'],
     [p=>p.fields=p.fields.filter(k=>k!=='title'),'MISSING_RESOURCE_FIELD'],[(_,rows)=>rows.push(rows[0]),'INVALID_RESOURCE_URI'],
     [(_,rows)=>rows[0].operator='changed','INVALID_RESOURCE_URI'],[(_,rows)=>rows[0].builtIn=false,'INVALID_RESOURCE_URI'],
     [(_,rows)=>rows.splice(rows.findIndex(row=>row.prism==='prism-user'),1),'USER_CONTRACT_REQUIRED']]){
     const test=structuredClone(resources);change(test.runtime.resources,test.models[ui].builtInPrisms);
     add('resourceContracts',[null,test],code);
   }
   const rows=docs[snapshot].prismSummaries,simd='/simd-lowering-manifest.json';
   const inventory={version:source.version,models:{[snapshot]:{prismSummaries:rows},[manifest]:{graphqlSchema:{mandatoryFacets:docs[manifest].graphqlSchema.mandatoryFacets}},
     [catalog]:{prisms:docs[catalog].prisms,prismCount:rows.length,standards:docs[catalog].standards.map(({id})=>({id}))},[profile]:{},[simd]:{prisms:docs[simd].prisms}}};
   add('prismIndex',[null,inventory],{prisms:Object.fromEntries(rows.map(row=>[row.prism,row])),prismCount:rows.length,allPrismsInSpec:rows.every(row=>row.inSpec)});
   for(const [change,code] of [
     [m=>m[profile].prismCount=0,'STALE_PRISM_SUMMARY'],[m=>m[catalog].prismCount++,'INVALID_PRISM_INVENTORY'],
     [m=>m[simd].prisms.reverse(),'PRISM_INVENTORY_MISMATCH'],[m=>m[manifest].graphqlSchema.mandatoryFacets.fill('api'),'INVALID_PRISM_FACETS'],
     [m=>m[catalog].prisms[0].facets.api.push('unknown'),'UNKNOWN_PRISM_STANDARD'],
     [(_,row)=>row.facetBitmask=-1,'EXPECTED_UNSIGNED_INTEGER'],[(_,row)=>row.facetBitmask=0.5,'EXPECTED_UNSIGNED_INTEGER'],
     [(_,row)=>row.facetBitmask=8191,'INCONSISTENT_PRISM_SUMMARY'],[(_,row)=>row.complete=false,'INCONSISTENT_PRISM_SUMMARY']]){
     const test=structuredClone(inventory);change(test.models,test.models[snapshot].prismSummaries[0]);
     add('prismIndex',[null,test],code);
   }
 }
 {
   const prisms=source.models['/artifacts/console-ui-model.json'].builtInPrisms;
   const registry=Object.fromEntries(prisms.map(({prism,facets:{uml}},index)=>
     [prism,{uml,offset:256*index,events:[...new Set(uml.transitions.map(edge=>edge.event))]}]));
   const cases=[],receipt={tag:'original',transitionsPassed:false};
   for(const [prism,{uml,offset,events}] of Object.entries(registry)){
     for(const state of uml.states)for(const event of events){
       const edge=uml.transitions.find(t=>t.from===state&&t.event===event);
       const expected=edge?offset+uml.states.indexOf(edge.to):-1;
       const context={prism,state,event};
       cases.push({...context,expected,observed:expected,pass:true});
       add('runMachine',[null,context,registry,receipt],edge?
         {...receipt,...context,nextState:edge.to,executedBy:'workspace_transition'}:'TRANSITION_UNAVAILABLE');
     }
   }
   assert.equal(cases.length,81);
   const prism='prism-shell',event='summon';
   for(const [context,want] of [
     [{prism,event},{prism,event,state:'Idle',nextState:'Active',executedBy:'workspace_transition'}],
     [{prism:'unknown',event},'UNKNOWN_PRISM'],[{prism,event,state:'unknown'},'UNKNOWN_STATE'],
     [{prism,event:'unknown'},'UNKNOWN_EVENT'],[{prism},'UNKNOWN_EVENT']
   ])add('runMachine',[null,context,registry,{}],want);
   const review={...receipt,suite:'builtInPrisms.uml',cases,total:81,failed:0,transitionsPassed:true};
   add('testMachines',[null,registry,receipt],review);
   const altered=structuredClone(registry);
   altered[prism].uml.transitions[0].to='OfflineReady';
   add('testMachines',[null,altered,receipt],{...review,failed:1,transitionsPassed:false,
       cases:[{...cases[0],pass:false,expected:2},...cases.slice(1)]});
   const broken=structuredClone(registry[prism]);
   broken.uml.transitions[0].to='bad';
   const shape=(n,m)=>({uml:{states:Array(n).fill('s'),transitions:[]},events:Array(m).fill('e'),offset:0});
   for(const [entry,diagnostic] of [[{},'ARRAY_REQUIRED'],[shape(1,0),'INVALID_TESTNET_SIZE'],
     [shape(257,1),'INVALID_TESTNET_SIZE'],[shape(1,257),'INVALID_TESTNET_SIZE'],
     [shape(65,64),'INVALID_TESTNET_SIZE'],[broken,'BAD_TRANSITION_TO']])
     add('testMachines',[null,{[prism]:entry},receipt],diagnostic);
 }
 const catalog=source.runtime.services['compiler.spanCatalog'].output.$data;
 assert.equal(Object.keys(catalog).length,79);
 {
   const imports=[['input'],['output']];
   const fn=(name,action='return',kinds='v',more={})=>({derive:'projection',service:name,kinds,action,...more});
   const slots=[fn('zero','integer',''),{},fn('one','respond','vv'),fn('side','extend'),fn('test','test'),
     fn('unsafe','return','vvt'),fn('reset','extend','vv',{reset:true}),fn('http.sessionHeaders','extend','vv'),
     fn('worker','recognize','v'),fn('last','return','vvv')];
   const names=Object.fromEntries(slots.filter(f=>f.service).map(f=>[f.service,{}]));
   for(const [args,want] of layoutExamples())add('projectionBindings',[null,...args],want);
   const index=(functions,services,want)=>add('projectionBindings',[null,{imports,functions},services],want);
   index(slots,names,{zero:[2,0,false,false,true],one:[4,2,false,false,false],test:[6,1,true,false,false],reset:[8,2,false,true,false],
    'http.sessionHeaders':[9,2,false,true,false],worker:[10,1,true,false,false],last:[11,3,false,false,false]});
   index(null,{},'ARRAY_REQUIRED');
   index([fn('duplicate'),fn('duplicate')],{duplicate:{},missing:{}},'INVALID_SERVICE_BINDING');
   index([fn('ghost')],{replacement:{}},'INVALID_SERVICE_BINDING');
   index([fn('constructor')],{constructor:{}},'INVALID_SERVICE_BINDING');
   index(slots,{...names,extra:{}},'RUNTIME_SERVICE_COUNT');
   const functions=[{},...Object.keys(catalog).map(name=>({derive:'span',name})),{derive:'lexicon',relation:'fold'}];
   const expected=Object.fromEntries(functions.slice(1).map((x,i)=>[x.name??x.relation,i+3]));
   const spans=(rows,rules,want)=>add('spanBindings',[null,{imports,functions:rows},rules,catalog],want);
   spans(functions,catalog,expected);
   spans(functions.slice(1).reverse(),catalog,Object.fromEntries(Object.keys(expected).reverse().map((n,i)=>[n,i+2])));
   spans([...functions,functions.at(-1)],catalog,'DUPLICATE_SPAN_SYMBOL');
   spans([...functions,{derive:'lexicon',relation:functions[1].name}],catalog,'DUPLICATE_SPAN_SYMBOL');
   spans([functions[0],...functions.slice(2)],catalog,'INCOMPLETE_SPANS');
   spans(functions,{},'INCOMPLETE_SPANS');
   const select=(name,rule,want)=>add('spanRule',[null,{[name]:rule},{[name]:catalog[name]},name],want);
   for(const [name,rule] of Object.entries(source.runtime.spans)){
     select(name,rule,rule);
     select(name,{...rule,extra:true},catalog[name].diagnostic);
   }
   select('caseFold',{},'INVALID_SPAN_RULE');
   select('caseFold',null,'INVALID_SPAN');
   for(const size of [0,4097])select('caseFold',{map:'fold',maxBytes:size},'INVALID_SPAN_CAPACITY');
   const a='/artifacts/flow-control-model.json',b='/mcp-manifest.json';
   const edge={from:'idle',event:'go',guard:'allow',to:'done'},flow={states:['idle','done'],initialState:'idle',terminalStates:['done'],transitions:[edge]};
   const tool={name:'prism_flow_run',inputSchema:{properties:{event:{properties:{type:{enum:['go']}}}}}};
   const bind=(patch,want,tools=[tool],pairs=[['guards',{allow:true}]])=>add('flowBindings',[null,{[a]:{...flow,...patch},[b]:{tools}},{'flow.advance':{output:{$let:pairs}}}],want);
   bind({},['go']);bind({states:false},'ARRAY_REQUIRED');
   bind({},'MISSING_FLOW_TRANSITIONS',[]);bind({},'MISSING_FLOW_TRANSITIONS',[tool,tool]);
   bind({},'MISSING_FLOW_TRANSITIONS',[tool],[['guards',{}],['guards',{}]]);
   bind({initialState:'unknown'},'MISSING_FLOW_TRANSITIONS');
   bind({terminalStates:['end']},'INVALID_FLOW_ALPHABET');
   bind({states:['idle','done','idle']},'INVALID_FLOW_ALPHABET');
   bind({transitions:[edge,edge]},'DUPLICATE_FLOW_TRANSITION');
   for(const patch of [{from:'done'},{event:'no'},{guard:'deny'},{to:'end'}])bind({transitions:[{...edge,...patch}]},'INVALID_FLOW_TRANSITION');
   const extra=structuredClone(tool);extra.inputSchema.properties.event.properties.type.enum.push('unused');
   bind({},'UNBOUND_FLOW_EVENT',[extra]);
 }
 {
   for(const [name,inputs,want] of [...operandExamples(),...planExamples(source)])add(name,[null,...inputs],want);
   const data=source.runtime.services['compiler.intrinsicCatalog'].output.$data;
   add('intrinsicCatalog',[{}],data);
   const types=[[[],['i32']],[['i32'],['i32']],[['i32','i32'],['i32']],[['i32','i32','i32'],['i32']]];
   const functions=[{}],imports=[],want={};
   for(const [key,{origin,signature}]of Object.entries(data.ports)){
     const type=signature[0].length;
     if(origin==='host')imports.push([key,type]);
     else functions.push({service:key,derive:'projection',type});
   }
   const check=(kernel,ports,result)=>add('intrinsicBindings',[null,kernel,ports],result);
   for(const order of [imports,imports.toReversed()]){
     const result=Object.fromEntries(order.map(([name],i)=>[name,i]));
     functions.forEach(({service},i)=>{if(service)result[service]=imports.length+i});
     check({types,functions,imports:order},data.ports,result);
   }
   const kernel={types,functions,imports};
   check(kernel,{},'INVALID_INTRINSIC_BINDING');
   check({...kernel,types:null},data.ports,'ARRAY_REQUIRED');
   for(const [key,spec]of Object.entries(data.ports)){
     const shape={[key]:spec},host=spec.origin==='host',field=host?'imports':'functions';
     const index=kernel[field].findIndex(v=>(host?v[0]:v.service)===key);
     const other=kernel[field].filter((_,i)=>i!==index);
     check({...kernel,[field]:other},shape,'INVALID_INTRINSIC_BINDING');
     check({...kernel,[field]:[...kernel[field],kernel[field][index]]},shape,'INVALID_INTRINSIC_BINDING');
     check(kernel,{[key]:{...spec,signature:[spec.signature[0],[]]}},'INVALID_INTRINSIC_SIGNATURE');
     check(kernel,{[key]:{...spec,origin:'external'}},'INVALID_INTRINSIC_BINDING');
   }
 }
 {
   const button={element:'button',attributes:{id:'start'},control:'start',children:['Start']};
   const section={element:'section',children:[button]},tree=['title',section];
   add('elements',[tree,0],[{node:section},{node:button}]);
   add('elements',[tree,39],[{node:section},{node:button},{error:'DOCUMENT_DEPTH'}]);
   add('elements',[[],41],[{error:'DOCUMENT_DEPTH'}]);
   add('elements',[null,0],[{error:'ARRAY_REQUIRED'}]);
   const invoke={effect:'invoke',service:'workspace.edit',args:[]};
   const split={effect:'branch',yes:[invoke],no:[{effect:'focus'}]};
   const validate=(rows,want,level=0)=>add('effects',[rows,level],want);
   validate([split],'OK');validate([split],'FLOW_LIMIT',12);
   validate(Array(128).fill(invoke),'OK');validate(Array(129).fill(invoke),'FLOW_LIMIT');
   validate([{...split,yes:[{effect:'eval'}]}],'UNKNOWN_FLOW_EFFECT');
   validate([{...split,no:[{...invoke,service:'untrusted'}]}],'UNKNOWN_FLOW_SERVICE');
   validate([{...split,no:false}],'ARRAY_REQUIRED');
   validate([{...invoke,args:3}],'ARRAY_REQUIRED');
   const event={target:'start',event:'click',operation:'navigate',parameters:{route:'home'}};
   const flow={steps:[split],onFailure:[]};
   const ui={document:tree,interactions:[event],interactionFlows:{navigate:flow}};
   const change=(patch,want)=>add('interactions',[null,{...ui,...patch}],want);
   change({},[event]);
   change({interactions:[event,event]},'DUPLICATE_INTERACTION');
   change({document:[button,button]},'DUPLICATE_ELEMENT');
   change({document:[{attributes:{id:'@window'}}]},'DUPLICATE_ELEMENT');
   change({document:[{children:1}]},'ARRAY_REQUIRED');
   change({document:[]},'UNKNOWN_EVENT_TARGET');
   for(const [fields,want]of [[{event:'keydown'},'UNSUPPORTED_EVENT'],[{operation:'absent'},'UNRESOLVED_OPERATION'],
     [{parameters:{route:'elsewhere'}},'INVALID_ROUTE']])change({interactions:[{...event,...fields}]},want);
   for(const [fields,want] of [[{steps:[]},'EMPTY_FLOW'],[{onFailure:[{effect:'eval'}]},'UNKNOWN_FLOW_EFFECT'],
    [{steps:[{...invoke,service:'missing'}]},'UNKNOWN_FLOW_SERVICE'],[{steps:Array(129).fill(invoke)},'FLOW_LIMIT']])
     change({interactionFlows:{navigate:{...flow,...fields}}},want);
   change({interactionFlows:{navigate:flow,missing:flow}},'UNUSED_FLOW');
   const command={op:'setControlLabel',value:'New',control:'start'};
   for(const [document,want]of [[tree,{target:button,key:'children',value:['New']}],[[button,button],'DUPLICATE_ELEMENT'],
     [[{...button,children:[{element:'span',children:['Title']}]}],'NOT_A_TEXT_BUTTON'],[[{...button,element:'a'}],'NOT_A_TEXT_BUTTON'],[[],'UNKNOWN_CONTROL']])
     add('editDecision',[null,{models:{'/artifacts/console-ui-model.json':{document}}},command],want);
 }
 {
   const palette={night:{'ink-dark':{$value:'#233'}}};
   const row={property:'color',value:'token-night-ink-dark',important:true};
   const styles=[{selector:'.button',items:[row]}],parts=['.button',' {\n','color',': ','#233',' !important',';\n','}\n'];
   add('styleParts',[styles,palette,0],parts);
   add('styleParts',[[],palette,17],[{error:'STYLE_DEPTH'}]);
   const attrs={title:'A & B',hidden:''};
   const el={element:'button',attributes:attrs,children:['@@title@@']};
   const fields={ui:'stamp',title:'Δ <ok>',sha:'hash',testnet:{count:52},runtime:{services:{one:{}}}};
   const html=['<','button',' ','title','="','A &amp; B','"',' ','hidden','>','Δ &lt;ok&gt;','</','button','>'];
   add('documentParts',[[el],{},fields,0],html);
   add('documentParts',[[{doctype:'html'}],{},fields,0],['<!DOCTYPE html>']);
   add('documentParts',[[{element:'br',void:true}],{},fields,0],['<','br','>']);
   add('documentParts',[[],{},fields,41],[{error:'DOCUMENT_DEPTH'}]);
   const view=(role,ui,want)=>add('viewParts',[null,role,ui,fields],want);
   const sheet=(stylesheet,want)=>view('stylesheet',{stylesheet,designTokens:{color:palette}},want);
   sheet(styles,['/* Source Model Kappa: ','stamp',' */\n',...parts]);
   sheet([{property:'color',value:'token-unknown'}],'BAD_TOKEN');
   sheet([{property:'color',value:'token-day-ink'}],'MISSING_TOKEN');
   sheet([{property:'color',value:3}],'BAD_STYLE');
   sheet([{selector:'p',items:null}],'ARRAY_REQUIRED');
   view('unknown',{},'UNKNOWN_PROJECTION');
   view('document',{document:[el]},html);
   const doc=(node,want,extra={})=>view('document',{document:[node],...extra},want);
   doc({},'MISSING_ELEMENT');
   doc({...el,control:'button'},'CONTROL_ID_MISMATCH');
   const binding={...el,control:'button',attributes:{id:'button'}};
   doc(binding,'MISSING_CONTROL_BINDING');
   doc(binding,'EMPTY_CONTROL_BINDING',{elementBindings:{button:{}}});
   const option={element:'optgroup',runtimeOptions:true};
   doc(option,['<','optgroup','>','<option value="setProjection/','one','">','one','</option>','</','optgroup','>']);
   for(const name of ['machine','reader','runtime'])doc({...el,[name+'Options']:true},'INVALID_'+name.toUpperCase()+'_SELECTOR');
   doc({element:'script',configuration:true},'UNSAFE_EMBEDDED_CONFIG',{configuration:{value:'</script>',releaseMeta:{}}});
   doc({element:'script',configuration:true},['<','script','>',JSON.stringify({releaseMeta:{kernelSha256:'hash'},modelKappa:'stamp',testnet:fields.testnet}),'</','script','>'],{configuration:{releaseMeta:{}}});
 }
 add('spanCatalog',[{}],catalog);
 const schema=(rule,description,valid)=>add('spanContract',[rule,description],Number(valid));
 for(const [name,rule] of Object.entries(source.runtime.spans)){
   const contract=catalog[name];
   schema(rule,contract,true);
   schema({...rule,unreviewed:true},contract,false);
   for(const [field,value] of Object.entries(rule)){
     const missing={...rule};delete missing[field];
     schema(missing,contract,false);
     const invalid=Object.hasOwn(contract.parameters,field)?{}:
       typeof value==='boolean'?!value:typeof value==='number'?value+1:
       Array.isArray(value)?value.toReversed():value+'!';
     schema({...rule,[field]:invalid},contract,false);
   }
 }
 // These are valid changes of parameters. Numeric and cross-field limits
 // are evaluated by the corresponding generator after the shape check.
 for(const [name,patch] of [['caseFold',{maxBytes:273}],['operator',{literal:'/review'}],
    ['privateAuthority',{public:['sample']}],['portableModule',{extensions:[]}]]){
   schema({...source.runtime.spans[name],...patch},catalog[name],true);
 }
 for(let i=0;i<128;i++)add('spanCharacter',[null,String.fromCharCode(i)],i);
 for(const ch of [null,'','ab',0,1,{},['x'],'¡','雪','😀'])add('spanCharacter',[null,ch],'INVALID_SPAN_BYTE');
 const bits=Object.fromEntries(Array.from({length:8},(_,i)=>['c'+i,1<<i]));
 for(let n=1;n<256;n++){
   const names=Object.keys(bits).filter(k=>n&bits[k]).reverse();
   add('classMask',[null,bits,names],n);
 }
 for(const [classes,reason] of [[[],'EMPTY_IDENTIFIER_CLASSES'],[['c0','c3','c0'],'DUPLICATE_BYTE_CLASS'],
   [['unknown'],'EXPECTED_UNSIGNED_INTEGER'],[Array(9).fill('c1'),'DUPLICATE_BYTE_CLASS']])add('classMask',[null,bits,classes],reason);
 for(const [name,{intervals}]of Object.entries(catalog)){
   if(!intervals)continue;
   const base=source.runtime.spans[name];
   add('spanLimits',[base,intervals],1);
   for(const {field,minimum,maximum} of intervals){
     const change=value=>({...base,[field]:value,...name==='ownerHandle'&&field==='capacity'&&{maximum:1}});
     for(const n of [minimum,maximum])add('spanLimits',[change(n),intervals],1);
     for(const n of [minimum-1,maximum+1,2**32+minimum,minimum+.25,String(minimum)])add('spanLimits',[change(n),intervals],0);
   }
 }
 add('spanLimits',[{capacity:1,maximum:2},catalog.ownerHandle.intervals],0);
 for(const text of ['','drop','i32.const',';; 雪']){
   for(const name of ['spanLine','serviceLine'])add(name,[['prior'],text],['prior',text,'\n']);
   for(const number of [0,1,-1,2147483647,-2147483648]){
     for(const name of ['spanOperand','serviceOperand','vectorOperand'])add(name,[[],text,number],[text,String(number),'\n']);
   }
   add('textField',[{preserve:1,field:'old'},'field',text],{preserve:1,field:text});
   add('contentId',[text],digest(text));
   add('assetBody',[{bodyText:text}],text);
   add('assetBody',[{bodyText:'ignored',bodyBase64:Buffer.from(text).toString('base64')}],new Uint8Array(Buffer.from(text)));
   add('stamp',[{z:1,a:text,id:'stale'},'id'],{tag:digest(JSON.stringify({a:text,z:1})),document:{z:1,a:text,id:digest(JSON.stringify({a:text,z:1}))}});
 }
 for(const n of [-2147483648,-1,0,1,2147483647]){
   add('decimal',[['prior'],n],['prior',String(n)]);
   add('numberField',[{preserve:1},'limit',n],{preserve:1,limit:n});
 }
 for(const vars of [[],['f32','i32']]){
   for(const n of [0,7])add('temporary',[vars,n],{index:n+vars.length,locals:[...vars,'i32']});
   add('vectorLocals',[{keep:true,locals:vars}],{keep:true,locals:['i32','i32','i32','i32','v128']});
 }
 for(const row of [0,'x',false,[],{a:1}])add('serviceOutput',[{runtime:{services:{'compiler.x':{output:row}}}},'compiler.x'],row);
 const routes=['home','browser','profile','explorer','settings','onboarding','compiler','testnet','scm','account','studio'];
 for(const input of [...routes,undefined,null,1,false,{},[],'','__proto__','prototype','constructor','hasOwnProperty','browser ','Home','ok']){
   add('route',[input],Number(routes.includes(input)));
   add('validKey',[input],Number(typeof input==='string'&&input.length>0&&!['__proto__','prototype','constructor'].includes(input)));
   add('member',[routes,input],Number(routes.includes(input)));
 }
 for(const n of [0,12,2147483647,-1,2147483648,1.5,null,true,{},[],'2']){
   add('unsigned',[null,n],Number.isInteger(n)&&n>=0&&n<=2147483647?n:'EXPECTED_UNSIGNED_INTEGER');
   add('array',[null,{items:n},'items'],Array.isArray(n)?n:'ARRAY_REQUIRED');
 }
 for(const input of [null,{},[],0,true,'','ascii','Δ日本語','雪\0🧊']){
   for(const [name,failure]of [['workspaceText','MISSING_TEXT'],['assemblyText','SOURCE_TEXT_REQUIRED']]){
     add(name,[null,input],typeof input==='string'?input:failure);
   }
   add('asset',[null,{},'/asset','text/plain',input],typeof input==='string'&&input?{'/asset':{bodyText:input,contentType:'text/plain'}}:'INVALID_OR_DUPLICATE_TARGET');
   add('document',[null,{},'/data',input],input&&input.constructor===Object?{'/data':{bodyText:JSON.stringify(input),contentType:'application/json'}}:'MODEL_MISSING');
 }
 for(const [name,body] of [['asset','text'],['document',{z:'ok',a:2}]]){
   const payload=name==='asset'?['text/plain',body]:[body];
   add(name,[null,{},'/proposals.json',...payload],'PRIVATE_DIRECTORY_IN_BUILD');
   add(name,[null,{'/data':{}},'/data',...payload],'INVALID_OR_DUPLICATE_TARGET');
   add(name,[null,{},'/data',...payload],{'/data':name==='asset'?{bodyText:body,contentType:'text/plain'}:{bodyText:JSON.stringify(body),contentType:'application/json'}});
 }
 for(const label of ['item','x.index','bound','__proto__','prototype','constructor','','中文']){
   add('bindRow',[{bound:[0,1]},label,5,118],['item','x.index','中文'].includes(label)?{bound:[0,1],[label]:[5,118]}:'DUPLICATE_ROW_BINDING');
 }
 for(const action of ['get','put','dismiss']){
   add('privateRequest',[action,'α'],{name:'prism_workspace_draft',arguments:{action,draftId:'α',visibility:'private'}});
   add('segment',[{data:[[10,'base']]},131072,action],{data:[[10,'base'],[131072,action]]});
 }
 for(const rows of [[],['a'],['b','a','b'],['a','a','a'],['b','b','b'],['a','b','c','a']]){
   const pos=rows.indexOf('b');
   add('position',[null,rows,'b'],pos<0?null:pos);
   for(const start of [0,1,rows.length]){
     const cursor=[start,rows.length],slice=rows.slice(start);
     const find=predicate=>{const i=slice.findIndex(predicate);return [i<0?null:start+i,i<0?Math.max(start,rows.length):start+i+1]};
     const [found,next]=find(x=>x==='b');
     add('branchIndex',[null,cursor,rows,{to:'b'}],[found,next]);
     add('selected',[cursor,'b',rows],[Number(found!==null),next]);
     const [invalid,after]=find(x=>x!=='a');
     add('unknownField',[cursor,['a'],rows],[Number(invalid!==null),after]);
     add('uniformWitness',[cursor,rows.map(witnessPath=>({witnessPath})),'a'],[Number(invalid===null),after]);
   }
 }
 {
   const caps={inPrismRuntimeComplete:false,graphicalAuthoringOnly:false},ready={...caps,inPrismRuntimeComplete:true};
   const body={derive:'projection'},mixed={...body,fragments:[]};
   const coverage=(flags,table,fns,handlers,expected)=>add('coverage',[null,flags,table,fns,handlers],expected);
   const unsupported='UNSUPPORTED_RUNTIME_CLAIM';
   coverage(caps,{},[body,mixed,{body:[]},{derive:''},{derive:1}],{old:'code'},{modeledFunctions:1,importedOrMixed:4,inheritedHandlers:1,...caps});
   coverage(ready,{},[body],{},{modeledFunctions:1,importedOrMixed:0,inheritedHandlers:0,...ready});
   coverage(caps,ready,[body],{},'DUPLICATE_RUNTIME_CLAIM');
   coverage({}, {},[body],{},'RUNTIME_CLAIM_REQUIRED');
   coverage(ready,{},[],{},'ARRAY_REQUIRED');
   coverage(ready,{},[body],[],'INVALID_HANDLER_INVENTORY');
   coverage(ready,{},[body],{event:'handler'},unsupported);
   for(const f of [mixed,{derive:''},{...body,body:[]},{derive:3}])coverage(ready,{},[f],{},unsupported);
   const table={ranks:[{},{}],admissionKernelVersion:'7.9.0'},cases=[{z:'Δ',a:1},{x:2}],closureGates=['A'];
   for(const rows of [cases,cases.toReversed(),[]])add('testnetPolicy',[null,rows,table,'table',{closureGates}],{
     definitions:digest(JSON.stringify(rows.map(row=>digest(canonical(row))))),cases:rows.length,ruleTableKappa:'table',ranks:2,closureGates,kernelVersion:'7.9.0'});
   add('testnetPolicy',[null,{},table,'table',{}],'ARRAY_REQUIRED');
   add('testnetPolicy',[null,cases,{},'table',{}],'ARRAY_REQUIRED');
 }
 {
   const root={x:[{flag:true,name:'λ',size:1},false,7,'ok'],other:[]};
   const edit=(path,value,want)=>add('scalarTarget',[null,root,path,value],want);
   edit(['x',0,'flag'],false,{target:root.x[0],key:'flag',value:false});
   edit(['x',0,'name'],'ok',{target:root.x[0],key:'name',value:'ok'});
   edit(['x',2],4,{target:root.x,key:'2',value:4});
   for(const path of [[],['x',4],['x','1'],['other',0],['x',1,'leaf'],['missing'],['constructor'],['x',0,'prototype'],['__proto__'],Array(49).fill(0)])
     edit(path,1,'INVALID_PROJECTION_PATH');
   for(const path of [['x'],['x',0],['x',1],['x',3]])edit(path,5,'PROJECTION_SCALAR_TYPE');
   for(const position of [-1,1.5,4294967296])edit(['x',position],true,'EXPECTED_UNSIGNED_INTEGER');
   let deep=true;
   for(let i=0;i<48;i++)deep=[deep];
   add('scalarTarget',[null,deep,Array(48).fill(0),false],{target:[true],key:'0',value:false});
   const batch=(n,m,want)=>{
     const old=Array(n).fill({op:'setTitle',value:'old'}),edits=m===null?null:Array(m).fill({op:'setTitle',value:'new'});
     add('editBatch',[null,old,edits],want||[...old,...edits||[]]);
   };
   batch(0,1);batch(96,32);batch(128,null);batch(0,0,'EDIT_LIMIT');batch(129,1,'HISTORY_LIMIT');batch(97,32,'EDIT_LIMIT');batch(0,33,'EDIT_LIMIT');
 }
 return expected;
}
