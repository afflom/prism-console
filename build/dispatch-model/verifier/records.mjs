import {signingPolicy,ownedImage} from './compact-image.mjs';
import {inspectInventory} from './compact-inventory.mjs';
import {inspectOwnership} from './account-ownership.mjs';
import {edgeProtocol} from './protocol.mjs';
import {expectedRecords} from './upload-records.mjs';
import {linkedPins} from './linked.mjs';
import {pins} from './plan.mjs';
import {inspectGeneration} from './generation.mjs';
import {assertPlanCatalog} from './expressions.mjs';
import {examples as contextExamples} from './contexts.mjs';
import {guestExports} from './guest.mjs';
import {inputExamples} from './inputs.mjs';
import {lexicalExamples} from './lexemes.mjs';
import {pathExamples,sequenceExamples} from './path-layout.mjs';
import {rangeExamples} from './ranges.mjs';
import {cacheExamples} from './worker.mjs';
import {driverExamples} from './driver-ports.mjs';
import {layoutExamples} from './layouts.mjs';
import {inspectPlans} from './plans.mjs';
import {inspectOperands} from './operands.mjs';
import {inspectDomains,invalidRules} from './domains.mjs';
import {inspectEntry} from './entry.mjs';
import {inspectDispatcher} from './dispatcher.mjs';
import {inspectExchange} from './exchange.mjs';
import {inspectResponses} from './response-routes.mjs';
import {inspectAudit} from './audit.mjs';
import {inspectIngress} from './ingress.mjs';
import {inspectNamespace} from './namespace.mjs';
import {inspectLedger} from './ledger.mjs';
import {inspectGateway} from './gateway.mjs';
import {inspectArtifact} from './release-artifact.mjs';
import {inspectRestore} from './restore.mjs';
import {inspectRead} from './workspace-read.mjs';
import {inspectWorkspace} from './workspace.mjs';
import {inspectRelay} from './relay.mjs';
import {inspectStage} from './stage.mjs';
import {inspectGraph} from './graph.mjs';
import {inspectPayload} from './payload.mjs';
import {inspectClientUrls} from './client-url.mjs';
import {inspectSeals,readDraft} from './draft-seal.mjs';
import {inspectDispatch} from './dispatch.mjs';
import {responses} from './response.mjs';
import {servedOrigin} from './modeled-origin.mjs';
import {deltaExamples} from './delta.mjs';
import {stagedBytes,unsignedLength} from './uorc.mjs';
import {parse as parseModule} from 'acorn';
import {crc32,inflateSync} from 'node:zlib';
// Run reconstructed projections with a verifier-owned handle table. Only the
// export section of the independently assembled inspection module is extended.
import {createHash,createPublicKey,verify,generateKeyPairSync,sign} from 'node:crypto';
import assert from 'node:assert/strict';
import {parseWat} from './wat.mjs';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
export function openInspector(wat,slots,baseImports){
 const outputs=Object.entries(slots).map(([name,index])=>'(export "inspect.'+name+'" (func '+index+'))');
 const bytes=parseWat(wat.trimEnd().slice(0,-1)+'\n'+outputs.join('\n')+')');
 const table=[null],store=v=>v==null?0:table.push(v)-1,get=i=>table[i];
 const string=i=>String(get(i)??'');
 const type=i=>{
   const v=get(i);
   return v==null?0:typeof v==='boolean'?1:typeof v==='number'?2:typeof v==='string'?3:Array.isArray(v)?4:v instanceof Uint8Array?6:5;
 };
 let memory;
 const decode=(p,n)=>Buffer.from(memory.buffer,p,n);
 const host={...baseImports,now_sec:()=>1700000000,
   json_del:(h,k)=>{delete get(h)[get(k)];return h},
   str_to_mem:(h,address,limit)=>{
     const bytes=Buffer.from(string(h));
     decode(address,limit).set(bytes.subarray(0,limit));
     return bytes.length;
   },
   bytes_to_mem:(h,address,limit)=>{
     if(type(h)!==6)return 0;
     const bytes=get(h).subarray(0,limit);
     decode(address,bytes.length).set(bytes);return bytes.length;
   },
   json_new_obj:()=>store({}),json_new_arr:()=>store([]),
   json_get:(h,k)=>store(get(h)?.[get(k)]),json_set:(h,k,v)=>{get(h)[get(k)]=get(v);return h},
   json_get_path:(h,k)=>store(string(k).split(".").reduce((x,part)=>x&&Object.hasOwn(x,part)?x[part]:undefined,get(h))),
   json_keys:h=>store(Object.keys(get(h)??{})),json_clone:h=>store(structuredClone(get(h))),
   json_push:(h,v)=>{get(h).push(get(v));return h},json_at:(h,i)=>store(get(h)?.[i]),
   json_type:type,json_to_i32:h=>Number(get(h))|0,json_from_bool:b=>store(Boolean(b)),json_from_i32:store,
   json_parse:h=>{try{return store(JSON.parse(string(h)))}catch{return 0}},
   json_stringify:(h,c)=>store(c?canonical(get(h)):JSON.stringify(get(h))),
   mem_to_str:(p,n)=>store(decode(p,n).toString()),mem_to_bytes:(p,n)=>store(Buffer.from(decode(p,n))),
   str_starts_with:(a,b)=>Number(string(a).startsWith(string(b))),str_contains:(a,b)=>Number(string(a).includes(string(b))),
   str_concat:(a,b)=>store(type(a)===6||type(b)===6?Buffer.concat([a,b].map(h=>type(h)===6?get(h):Buffer.from(string(h)))):string(a)+string(b)),
   str_slice:(h,s,e)=>store((type(h)===6?get(h):string(h)).slice(s,e)),str_split_get:(h,sep,i)=>store(string(h).split(string(sep)).at(i)),
   val_eq:(a,b)=>Number(get(a)===get(b)),val_len:h=>get(h)?.length??0,
   b64_encode:(h,url)=>store(Buffer.from(get(h)).toString(url?'base64url':'base64')),
   b64_decode:(h,url,text)=>{const data=Buffer.from(string(h),url?'base64url':'base64');return store(text?data.toString():data)},
   blake3_hex:h=>store(Buffer.from(blake3(Buffer.from(get(h)))).toString('hex'))
 };
 const exports=new WebAssembly.Instance(new WebAssembly.Module(bytes),{uor_host:host}).exports;
 memory=exports.memory;
 return {exports,memory,store,get,decode};
}
export function inspectRecords(wat,slots,baseImports,source,documents=false,parts=false,records=false,machineAuthoring=false,exactSelection=false,recordingInput=false,testnetImage=false,compactImage=false,studioImage=false){
 const {exports,memory,store,get,decode}=openInspector(wat,slots,baseImports);
 let cases=0;
 const origin=servedOrigin(source);
 cases+=inspectPlans(memory,store,get,name=>exports['inspect.'+name],source);
 cases+=inspectOperands(memory,store,get,name=>exports['inspect.'+name]);
 cases+=inspectDomains(store,get,name=>exports['inspect.'+name],source);
 cases+=inspectGeneration(store,get,name=>exports['inspect.'+name],['audit','plan','linked','values'].includes(documents)?source.runtime.projectionContracts:undefined);
 cases+=inspectEntry(memory,store,get,name=>exports['inspect.'+name],recordingInput);
 cases+=inspectDispatcher(memory,store,get,name=>exports['inspect.'+name]);
 cases+=inspectExchange(memory,store,get,name=>exports['inspect.'+name]);
 cases+=inspectResponses(memory,store,get,name=>exports['inspect.'+name]);
 cases+=inspectAudit(memory,store,get,name=>exports['inspect.'+name],{deferred:testnetImage});
 cases+=inspectIngress(memory,store,get,name=>exports['inspect.'+name],origin);
 cases+=inspectNamespace(memory,store,get,name=>exports['inspect.'+name]);
 cases+=inspectLedger(memory,store,get,name=>exports['inspect.'+name],testnetImage?{ruleTable:source.models['/artifacts/uorc-rule-table-v1.json'],batched:compactImage}:{});
 if(compactImage)cases+=inspectInventory(memory,store,get,name=>exports['inspect.'+name]);
  if(studioImage)cases+=inspectOwnership(memory,store,get,name=>exports['inspect.'+name],handle=>createHash('sha256').update(source.graph.identityKeys.accountHandle.domain+handle).digest('hex'),studioImage===ownedImage);
 cases+=inspectGateway(memory,store,get,name=>exports['inspect.'+name]);
 cases+=inspectArtifact(memory,store,get,name=>exports['inspect.'+name]);
 cases+=inspectRestore(memory,store,get,name=>exports['inspect.'+name]);
 cases+=inspectRead(memory,store,get,name=>exports['inspect.'+name],source);
 cases+=inspectWorkspace(memory,store,get,name=>exports['inspect.'+name]);
 cases+=inspectRelay(memory,store,get,name=>exports['inspect.'+name]);
 cases+=inspectStage(memory,store,get,name=>exports['inspect.'+name]);
 cases+=inspectPayload(memory,store,name=>exports['inspect.'+name]);
 cases+=inspectClientUrls(memory,store,name=>exports['inspect.'+name],source.runtime.diagnostics.clientId);
 cases+=inspectSeals((key,doc)=>get(exports['inspect.draft.seal'](store(key),store(doc))));
 cases+=inspectDispatch(source,{invoke:(name,args)=>get(exports['inspect.'+name](...args.map(store))),memory,store,get});
 cases+=responses({invoke:input=>get(exports['inspect.edge.response'](store(input))),memory,store,get,origin}).length;
 {
   const fields=source.models['/mcp-manifest.json'].graphqlSchema.mandatoryFacets;
   const create=(document,title='Test',uri='uor://prism/prisms/test')=>{
     const result=get(exports['inspect.facets.defaults'](store(document),store(title),store(uri)));
     assert.equal(document.facets,result);
     assert.ok(fields.every(k=>Object.hasOwn(result,k)));
     return result;
   };
   const base=create({});
   assert.deepEqual(Object.keys(base).sort(),fields.toSorted());
   assert.equal(base.humanStakeholder.goal,'Serve humans cleanly via Test');
   assert.equal(base.api.uri,'uor://prism/prisms/test');
   assert.deepEqual(Object.keys(base.standardsProfile).sort(),['catalogArtifact','referencedStandards','standards']);
   assert.deepEqual(base.standardsProfile.standards,base.standardsProfile.referencedStandards);
   const known=source.models['/artifacts/standards-catalog.json'].standards.map(r=>r.id);
   assert.equal(base.standardsProfile.standards.length,5);
   assert.ok(base.standardsProfile.standards.every(id=>known.includes(id)));
   cases++;
   for(const key of fields){
     const facet={preserve:key};
     const document={facets:{[key]:facet,extra:9},unrelated:1};
     const expected={...base,[key]:facet,extra:9};
     assert.deepEqual(create(document),expected,'facet default '+cases++);
     assert.deepEqual(document,{facets:expected,unrelated:1});
     assert.deepEqual(create(document),expected);
   }
   base.uml.states.push('Private');
   assert.deepEqual(create({facets:[]}).uml.states,['Idle','Active']);
   cases++;
 }
 const check=(name,args,expected,mode='value')=>{
   const values=structuredClone(args);
   const abi=values.map((v,i)=>name==='emission.stage'&&i>=3||name==='admission.rejectedReply'&&i===1||name==='rpc.authenticationRequired'&&i===1||name==='text.nonnegative'||name==='signature.verifyRequest'&&[2,4].includes(i)||name==='field.assignDefault'&&[1,4].includes(i)?Number(v):store(v));
   const textIndex=name.startsWith('graphql.input')?1:['rpc.privacyDenied','rpc.authenticationRequired'].includes(name)?0:-1;
   if(textIndex>=0){
     const span=Buffer.from(values[textIndex]);
     decode(800000,span.length).set(span);
     abi.splice(textIndex,1,800000,span.length);
   }
   const result=exports['inspect.'+name](...abi);
   assert.deepEqual(mode==='supply'?[result,values[0]]:mode==='raw'?result:mode==='assigned'?values[0]:get(result),expected,name+' observation '+cases);
   cases++;
 };
 {
   for(const {name,args,want}of deltaExamples())check(name,args,want);
   for(const n of [0,1,126,127,128,129,255,1023,16383,16384,38000,40000])check('codec.frameLength',[n],unsignedLength(n));
   for(const n of [-1,40001,'1'])check('codec.frameLength',[n],null);
   for(const data of [Buffer.alloc(0),Buffer.from([0,128,255]),Buffer.from('Δ')])
     check('codec.frameChecksum',[data],Buffer.from(blake3(data)));
   for(const [length,width,start,total] of [[0,1024,0,0],[127,1024,0,0],[128,1024,0,0],[2049,1024,3,7],[16384,38000,0,0],[38000,38000,0,1]]){
     const values=['/Δ/part.bin','application/octet-stream',Buffer.alloc(length,233),width,start,total];
     check('emission.stage',values,stagedBytes(...values));
   }
   for(const [raw,width,index,count] of [[Buffer.alloc(1025),1024,2,3],[Buffer.of(1),1024,-1,3],[Buffer.alloc(0),0,0,0],['text',38000,0,1],[Buffer.alloc(1),1024,2147483647,1]])
     check('emission.stage',['/a','application/octet-stream',raw,width,index,count],{encoded:false,refused:true,code:'INVALID_CHUNK_INPUT'});
 }
 {
   const migrate=(s,want)=>check('mcp.compatibility',[s],want);
   for(const version of ['1.34.0','1.40.3','1.42.0','1.46.0','1.47.0','1.48.0','1.49.0','1.49.1','1.50.0','1.51.0']){
     const doc=v=>JSON.stringify({version:v,one:{specVersion:v},two:{admissionSpecVersion:v},other:version,description:'λ'});
     migrate(doc(version),doc(source.version));
   }
   for(const body of [null,'','{"version":"3.9.0"}','{"version": "1.49.0"}','"version":"1.51.0"'.padEnd(97792,'x')])migrate(body,body);
   const old='|wasi.p2|';
   const expanded=old+'ietf.oauth-cimd|ietf.rfc8707|json-schema.draft-07|ietf.rfc7636|in-toto.v1|ietf.rfc7517|w3c.wasm-core-1.0|';
   migrate(old,expanded);
   migrate(expanded,expanded);
   migrate('|ietf.rfc7517|','|ietf.rfc7517|w3c.wasm-core-1.0|');
   migrate('{"version":"1.34.0","specVersion":"1.49.1","admissionSpecVersion":"1.51.0"}',
     JSON.stringify({version:source.version,specVersion:source.version,admissionSpecVersion:source.version}));
 }
 {
   const entry={type:'PrismApplication',uri:'uor://prism/application',kappa:'blake3:'+Buffer.from(blake3(Buffer.from('closure'))).toString('hex'),route:'/demo'};
   const diagnostic=(code,message)=>({code,message,prism:'admission'});
   const kappa='SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN';
   const target=diagnostic(kappa,'PrismApp missing closed uri/kappa/route target');
   const invalid=diagnostic(kappa,'Synthetic or invalid blake3 digest detected');
   const pattern=diagnostic('BRITTLE_ADMISSION_PATTERN_FORBIDDEN','Forbidden regex rule key in model');
   const layer=diagnostic('CROSS_LAYER_STRATIFICATION_LEAK_FORBIDDEN','Layer-0 uor://uor leakage detected');
   const inspect=(node,catalog,...expected)=>{
     const before={original:true},out=[before];
     exports['inspect.admission.jsonClosure'](store(node),Number(catalog),store(out));
     assert.deepEqual(out,[before,...expected],'JSON closure '+cases++);
   };
   inspect([entry,{'@type':'Other',type:'PrismApp'},null,1,false],true);
   inspect({type:'PrismApp'},false);
   inspect({'@type':'PrismApp'},true,target);
   for(const key of ['uri','route','kappa']){
     const copy={...entry};delete copy[key];inspect({children:[copy]},true,target);
   }
   for(const segment of ['apps','desktop','catalog','launcher'])inspect({nested:['link uor://uor/'+segment+'/test']},false,layer);
   inspect('blake3:'+('0'.repeat(64)),true,invalid);
   inspect('blake3:uor://uor/apps/bad',true,invalid);
   inspect({customRegExRule:[]},false,pattern);
   inspect({type:'PrismApp',Regex:[{v:'blake3:short'},'uor://uor/apps/demo']},true,target,pattern,invalid,layer);
 }
 const raw=(name,args,expected)=>check(name,args,expected,'raw');
 {
   const reply=(mode,key)=>get(exports['inspect.edge.discovery'](store(mode),store({ok:true,bodyText:'{}'}),store(key)));
   const model=source.models['/artifacts/oauth-protocol-model.json'];
   const fields=['authorizationServerMetadata','openidConfiguration','protectedResourceMetadata','selfClientMetadata','jwks'];
   for(const [i,field] of fields.entries()){
     const result=reply(27,i+1);
     assert.equal(result.status,200);
     assert.equal(result.headers['content-type'],i===4?'application/jwk-set+json':'application/json');
     assert.deepEqual(JSON.parse(result.body),model[field]);cases++;
   }
   const fail=reply(26,'uor://uor/prisms/demo/standards');
   assert.equal(fail.status,200);
   assert.deepEqual(JSON.parse(fail.body),{jsonrpc:'2.0',id:1,error:{code:-32002,message:'Prism standards catalog not found'}});cases++;
   const fixture={prism:'demo',uri:'uor://prism/prisms/demo',version:'1',implementationLevel:'sample',facets:[],referencedStandards:[],ownedArtifacts:[]};
   const uri='uor://uor/prisms/demo/standards';
   const input={ok:true,bodyText:JSON.stringify({prisms:[{...fixture,internal:'hidden'}]})};
   new DataView(memory.buffer).setInt32(1462484,store('profile'),true);
   const good=get(exports['inspect.edge.discovery'](store(26),store(input),store(uri)));
   assert.equal(good.status,200);
   const value=JSON.parse(good.body);
   assert.equal(value.id,'profile');assert.equal(value.result.contents[0].uri,uri);
   assert.deepEqual(JSON.parse(value.result.contents[0].text),{type:'uor.prism-standards-profile.v1',catalogUri:'uor://uor/standards/catalog',witnessUri:'uor://uor/standards/conformance-witness',...fixture});cases++;
   new DataView(memory.buffer).setInt32(1462484,0,true);
   assert.equal(reply(25,1),null);cases++;
 }
 {
   const view=new DataView(memory.buffer),context=(n,item)=>view.setInt32(n,store(item),true);
   const ws={admissionController:{},adrs:{key:{id:'key'}},patterns:{first:{id:'first'}}};
   const ref='uor://uor/context/agent-operating-context';
   const seal=object=>'blake3:'+Buffer.from(blake3(Buffer.from(canonical(object)))).toString('hex');
   const resolve=exports['inspect.resource.resolve'];
   const publicDocs=source.models['/artifacts/console-ui-model.json'].builtInPrisms;
   assert.equal(publicDocs.length,9);
   for(const row of publicDocs){
     const out={type:'prism.contract.v1'};
     for(const field of ['prism','version','title','uri','operator','standards','intentContract'])out[field]=row[field];
     if(row.uri==='uor://prism/prisms/user')out.identity=source.runtime.resources.identity;
     check('resource.resolve',[ws,row.uri],{...out,kappa:seal(out)});
   }
   check('resource.resolve',[ws,'#uor/adrs/key'],{id:'key'});
   check('resource.resolve',[ws,'uor://uor/unknown'],null);
   const target='uor://user/mail';
   raw('resource.resolve',[{resources:{[target]:{uri:target,visibility:'private',owner:'uor://user'}}},target],-1);
   const agent='uor://user/agents/example';
   const messages=[{id:1,to:agent},{id:2,to:'*'},{id:3,to:'uor://other'}];
   const inbox={kind:'AgentInbox',uri:agent+'/inbox',messages:messages.slice(0,2)};
   for(const reader of [null,{uri:agent+'2'},{uri:agent,authenticated:false}]){
     context(691348,reader);raw('resource.resolve',[{agentInbox:messages},inbox.uri],-1);
   }
   context(691348,{uri:agent,authenticated:true});
   check('resource.resolve',[{agentInbox:messages},inbox.uri],{...inbox,kappa:seal(inbox)});
   {
    const flags=new DataView(memory.buffer);
    const owner='uor://user',peer='uor://reader';
    const inboxCheck=(ok,uri=inbox.uri)=>{
      const args=[{agentInbox:messages},uri];
      if(ok)check('resource.resolve',args,{...inbox,kappa:seal(inbox)});
      else raw('resource.resolve',args,-1);
    };
    context(691348,{uri:owner,authenticated:true});
    context(1462352,owner);
    flags.setUint8(1462409,0);
    inboxCheck(false);
    flags.setUint8(1462409,1);
    inboxCheck(true);
    for(const suffix of ['/storage','/storage/key','/subscriptions'])inboxCheck(false,agent+suffix);
    context(1462352,peer);
    inboxCheck(false);
    context(691348,{uri:peer,authenticated:true});
    inboxCheck(false);
    flags.setUint8(1462409,0);
    const cap={iss:owner,sub:peer,scopes:['read'],resources:[inbox.uri]};
    context(1462496,cap);
    flags.setUint8(1462288,0);
    inboxCheck(false);
    flags.setUint8(1462288,1);
    inboxCheck(true);
    for(const patch of [{iss:peer},{scopes:['write']},{resources:[agent+'/storage']}]) {
       context(1462496,{...cap,...patch});
       inboxCheck(false);
    }
    context(1462496,{...cap,resources:[agent+'/*']});
    for(const suffix of ['/storage','/storage/key','/subscriptions'])inboxCheck(false,agent+suffix);
    flags.setUint8(1462288,0);
    context(1462496,null);context(1462352,null);
   }
   context(691348,null);
   const expected=['anonymous','uor://cert','uor://federated','uor://owner','uor://owner','uor://owner'];
   for(const [i,principal] of expected.entries()){
     if(i===1)context(691348,{uri:'uor://cert'});
     if(i===2){view.setUint8(1462236,1);context(1462352,'uor://federated')}
     if(i===3){view.setUint8(1462216,1);context(1462212,'uor://owner')}
     if(i===5)context(691344,{full:true});
     const {kappa,...document}=get(resolve(store(ws),store(ref+(i===4?'?full=1':''))));
     assert.equal(document.layers.agentProfile,principal);
     assert.equal(kappa,seal(document));
     assert.deepEqual(document.adrs,i>=4?ws.adrs:undefined);
     assert.deepEqual(document.patterns,i>=4?ws.patterns:undefined);
     const graph=structuredClone(source.graph);
     graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(source.runtime.services);
     assert.deepEqual(document.workspaceGraph,graph);
     cases++;
   }
   for(const off of [691348,1462352,1462212,691344])context(off,null);
   for(const off of [1462236,1462216])view.setUint8(off,0);
 }
 {
   const view=new DataView(memory.buffer);
   for(const [before,after] of [[null,'1.1.0'],['v1.5.0','1.6.0'],['1.2.3','1.3.0'],['2.11.99','2.12.0'],['v0.01.2','0.1.0']])
     check('release.nextMinor',[before],after);
   const first={id:'x',path:'/first',mcpResourceUri:'uor://demo/x',canonicalUri:'urn:x',downloadUrl:'https://example.test/x'};
   view.setInt32(691292,store({artifacts:[first,{path:'/first',id:'y'}]}),true);
   for(const strict of [0,1])for(const reference of ['x',first.path,first.canonicalUri,first.mcpResourceUri,first.downloadUrl,'/x','/artifacts/x','none']){
     const actual=get(exports['inspect.artifact.lookup'](store(reference),strict));
     assert.deepEqual(actual,reference==='none'||(strict&&['/x','/artifacts/x'].includes(reference))?null:first,'artifact.lookup observation '+cases);
     cases++;
   }
   view.setInt32(691292,0,true);
   const principal={uri:'uor://user',role:'contributor',isMaintainer:false,isDelegatedAgent:true,delegatorUri:'uor://owner'};
   const site={roleBindings:[{subject:'uor://other'}, {subject:'uor://user',permission:'member'}]};
   view.setInt32(691348,0,true);
   check('identity.session',[site],{authenticated:false,role:'anonymous',isMaintainer:false,isDelegatedAgent:false,authorizedResources:[]});
   view.setInt32(691348,store(principal),true);
   check('identity.session',[site],{authenticated:true,...principal,authorizedResources:[],roleBindings:site.roleBindings.slice(1)});
   const issued={uri:'uor://issued',role:'maintainer',isMaintainer:true,publicKeyRaw:'A'.repeat(43)};
   view.setInt32(691348,store(issued),true);
   check('identity.session',[site],{authenticated:true,...issued,authorizedResources:[],roleBindings:[]});
   view.setInt32(691348,0,true);
   for(const n of [0,3,4,20,21,27,28,255]){
     view.setUint8(691325,n);
     raw('graphql.requiresContext',['my_workspace'],+(n>=28||n>=4&&n<=20));
     raw('graphql.requiresContext',['{ workspace }'],1);
   }
   view.setUint8(691325,0);
   const precise='Record the current version.',policy={admissionController:{lexleanKeywords:'|assert|',ste100ForbiddenWords:'|never|'}};
   for(const [text,config,invalid]of [['Short',null,1],['A MAYBE sentence',null,1],[precise,null,0],['Token ETC. here',null,1],['Never retry now',policy,1]])
     raw('syntax.rejectStatement',[text,config],invalid);
   for(const [lexleanClaim,rules,valid]of [['lemma x',null,1],['lemma',null,0],['lemma   ',null,0],['assert x',null,0],['assert x',policy,1],['lemma x',policy,0]]){
     raw('syntax.claim',[{ste100Statement:precise,lexleanClaim},rules],valid);
   }
 }
 {
   const base='uor://review-test',parent='a'.repeat(64),digest='b'.repeat(64);
   const view=new DataView(memory.buffer),address=830000;
   const names=['document','payloadBase64','paeBase64'];
   const frame=(name,args,expected)=>{
     decode(address,12).fill(0);
     exports['inspect.'+name](address,...args);
     const actual=Object.fromEntries(names.map((key,i)=>[key,get(view.getInt32(address+i*4,true))]));
     assert.deepEqual(actual,expected,name+' observation '+cases);
     cases++;
   };
   view.setInt32(691336,store({workspace:{uri:base}}),true);
   view.setInt32(691284,store(parent),true);
   for(const [index,kind]of ['release-approval','channel-promotion'].entries()){
     const predicateType='https://uor.foundation/predicates/'+kind+'/v1';
     check('statement.type',[kind],predicateType);
     const related=base+(index?'/promotion/':'/approval/')+'test';
     for(const predicate of [{id:1,fields:['in order','Δ','🍵']},{summary:'é',nested:{revision:3}},{items:[]}]){
       const document={_type:'https://in-toto.io/Statement/v1',
          subject:[{name:base,digest:{sha256:parent}},{name:related,digest:{sha256:digest}}],predicateType,predicate};
       const bytes=Buffer.from(JSON.stringify(document)),media='application/vnd.in-toto+json';
       const expected={document,payloadBase64:bytes.toString('base64'),
         paeBase64:Buffer.concat([Buffer.from('DSSEv1 '+Buffer.byteLength(media)+' '+media+' '+bytes.length+' '),bytes]).toString('base64')};
       check('statement.envelope',[base,parent,related,digest,kind,predicate],expected);
       frame('statement.prepare',[...[base,parent,related,digest].map(store),index?11629:13670,store(predicate)],expected);
       frame('statement.review',[index,store({uuid:'test'}),store(predicate),store(digest)],expected);
     }
   }
   view.setInt32(691336,0,true);view.setInt32(691284,0,true);
 }
 {
   const match=(value,expected)=>raw('syntax.hasRegex',[value],+expected);
   match([],false);match({'test':{a:'str_regex_test'}},true);match('new RegExp(',true);
   match([{value:'regex'},'regular expression'],false);match({'a':[{rEgExKey:null}]},true);
   match({key:{safe:'new regexp'}},false);
   const select=(node,selection,result)=>check('graphql.select',[node,selection],result);
   const example={id:0,tag:false,items:[{a:1,b:2},{a:3},null],__typename:'Test'};
   select(example,{id:true,tag:true,items:{a:true}},{id:0,tag:false,items:[{a:1},{a:3},null]});
   select(example,{__typename:true,missing:true},{});
   select(example,{},example);
   select([1,2,null],{id:true},[1,2,null]);
   select(example,JSON.parse('{"__proto__":true,"prototype":true,"constructor":true}'),{});
   select(example,{items:{b:true}},{items:[{b:2},{},null]});
   const migrate=(rows,upcasters,result)=>check('graph.upcast',[rows,{admissionController:{upcasters}}],result);
   const mapping=[{from:'a',to:'b'},{from:'a',to:'other'},{from:'b',to:'c'}];
   migrate(null,mapping,null);migrate([],mapping,[]);
   migrate([{uri:'a',nested:{uri:'a'}}],mapping,[{uri:'b',nested:{uri:'a'}}]);
   migrate([{uri:'x',payload:{uri:'b'}}],mapping,[{uri:'x',payload:{uri:'c'}}]);
   migrate([{uri:'a',payload:{uri:'a'}}],mapping,[{uri:'b',payload:{uri:'b'}}]);
   migrate([{uri:'a'}],[],[{uri:'a'}]);
 }
{
 const ranked={ranks:[{rank:5,forbiddenIdentifiers:['obsolete']},{rank:11,forbiddenMarkers:['file://']},{rank:26,forbiddenMarkers:['skipBuild']}]};
 const sample=(s,address=810000)=>{
   const encoded=Buffer.from(s);
   decode(address,encoded.length).set(encoded);
   return [address,encoded.length];
 };
 for(const [rank,field,text,found]of [[5,'forbiddenIdentifiers','obsolete',1],[5,'forbiddenMarkers','obsolete',0],
   [11,'forbiddenMarkers','file://x',1],[26,'forbiddenMarkers','skipBuild',1],[27,'forbiddenMarkers','skipBuild',0]]){
   assert.equal(exports['inspect.admission.rankMarker'](store(ranked),rank,...sample(field),store(text)),found,
     'admission.rankMarker observation '+cases++);
 }
 const privacy='UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN',mock='MOCK_OR_TOY_VERIFICATION_FORBIDDEN';
 const race='submitReleaseSignature preparePromotionStatement';
 const addr=800000;
 const requirements=['opm','uml','prism','pattern','mcp','role'].map(name=>'data-uor-'+name);
 const orphan='UNVERIFIED_ORPHAN_SURFACE_FORBIDDEN';
 function markup(input,expected){
   decode(addr,16).fill(0);
   exports['inspect.admission.markup'](addr,...sample(input),store({ranks:[{rank:14,forbiddenDockIds:['reserved-control']}]}));
   const p=decode(addr,4).readUInt32LE(),n=decode(addr+4,4).readUInt32LE();
   assert.ok(!p||n<=128&&p+n<=memory.buffer.byteLength,'admission.markup observation address');
   assert.equal(p?decode(p,n).toString():null,expected,'admission.markup observation '+cases++);
 }
 for(const tag of ['a','button']){
   const attrs=requirements.map(name=>name+'="value"');
   markup('<'+tag+' '+attrs.join(' ')+'>Δ</'+tag+'>',null);
   for(const [i,key] of requirements.entries()){
     const required=attrs.filter((_,j)=>j!==i).join(' ');
     for(const alternative of ['','data-extra-'+key+'=yes','title="a > '+key+'=yes"',key]){
        markup('<'+tag+' '+required+' '+alternative+'>example</'+tag+'>',orphan);
     }
   }
 }
 markup('<script>const sample="<button>";</script><style><a></style>',null);
 markup('<nav id="prism-favorites-dock">reserved-control</nav>','REDUNDANT_CHROME_NAVIGATION_FORBIDDEN');
 markup('<div id="prism-viewport-browser"></div>','ENGINEERING_STUB_SURFACE_FORBIDDEN');
 markup('uor://private-example/','UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN');
 markup('<p style="height:5px">A</p>','UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN');
 for(const [script,expected]of [
  ['providers.push(','BROKEN_PROTOCOL_MORPHISM_FORBIDDEN'],["stage.innerHTML = '<strong>'",'ENGINEERING_STUB_SURFACE_FORBIDDEN'],
  ['obsolete new RegExp','DRIFTED_SCHEMA_FORM_FORBIDDEN'],["put('ed25519-keypair'",'CUSTODY_OVERWRITE_FORBIDDEN'],
  ['RegExp(','BRITTLE_ADMISSION_PATTERN_FORBIDDEN'],['file://example','OUT_OF_BAND_LOCAL_SCRIPT_FORBIDDEN'],
  [race,'UNCONFIRMED_WRITE_RACE_FORBIDDEN'],[race+' waitForRekor',null],['skipBuild','UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN'],
  ['samePrincipalInvariant: true',mock],['compiledInsidePrism: true',mock],['{o: "redacted"}',privacy],
  ['uor://uor.foundation/app',null],['uor://uor.foundation2',privacy],['Δ'.repeat(50000)+'UoR://someone',privacy],
  ['uor://uor/path uor://prism uor://example-user',null],['',null]
 ]){
   decode(addr,16).fill(0);
   exports['inspect.admission.script'](addr,...sample(script),store(ranked));
   const pointer=decode(addr,4).readUInt32LE(),length=decode(addr+4,4).readUInt32LE();
   assert.ok(!pointer||length<=128&&pointer+length<=memory.buffer.byteLength,'admission.script observation address');
   assert.equal(pointer?decode(pointer,length).toString():null,expected,'admission.script observation '+cases++);
 }
}
 {
   const iss=source.runtime.issuer?.discovery.issuer??origin,sub='uor://user',pub='abc';
   const proof={issuer:iss,client_id:'private-app',scope:'openid',now:1001,issued:942,key:pub,nonce:'n',keyDigest:'h',accessId:'j'};
   const directory={issuedCertificates:[{certificate:{issuer:'uor://uor.foundation',revoked:false,publicKey:{raw:pub},subject:sub}}]};
   check('oidc.issueClaims',[proof,directory],{
     id:{iss,sub,iat:1001,exp:1301,aud:'private-app',auth_time:942,nonce:'n'},
     access:{iss,sub,iat:1001,exp:1301,aud:iss+'/oauth/identity/userinfo',client_id:'private-app',scope:'openid',jti:'j',cnfKey:'h'}
   });
   for(const diff of [{now:1002},{issued:1002},{key:'wrong'},{scope:'openid uor:admin'},{issuer:'other'}])
     check('oidc.issueClaims',[{...proof,...diff},directory],null);
 }
 {
   const key='syntax.alphanumeric',pattern='syntax.pattern';
   for(const [s,ok] of [['',0],['C0',1],['a_',0],['z'.repeat(512),1],['a'.repeat(513),0]])raw(key,[s],ok);
   for(const [s,ok] of [['pat.',0],['pat.alpha-01',1],['pat.A',0],['pat.a_b',0],['pat.'+'a'.repeat(509),0]])raw(pattern,[s],ok);
   for(const [s,ok] of [['REGEX',1],['reGeXample',1],['rege',0],['example',0]])raw('syntax.regexKey',[s],ok);
   const request=(suffix,body)=>({op:'fetch',method:'POST',url:'https://rekor.sigstore.dev/api/v1/'+suffix,headers:{'content-type':'application/json'},body:JSON.stringify(body)});
   for(const size of [0,1,10,11,21]){
     const ids=Array.from({length:size},(_,i)=>'entry-'+i);
     const expected=[];
     for(let i=0;i<size;i+=10)expected.push(request('log/entries/retrieve',{entryUUIDs:ids.slice(i,i+10)}));
     check('ledger.retrieveEntries',[ids],expected);
   }
   for(const [rows,want]of [[[],[{id:'x',b:1}]],[[{id:'x',a:2},{id:'x'}],[{id:'x',a:2,b:1},{id:'x'}]],[[{id:'y'}],[{id:'y'},{id:'x',b:1}]]]){
     exports['inspect.workspace.upsert'](store(rows),49,store({id:'x',b:1}));
     assert.deepEqual(rows,want,'workspace.upsert observation '+cases++);
   }
   for(const [purpose,next]of [[1,0],[5,4],[5,7]]){
     const query=exports['inspect.account.lookup'](store('id'),purpose,next);
     assert.deepEqual(get(query),{op:'batch',ops:[request('index/retrieve',{hash:'sha256:id'})]},'account.lookup observation '+cases++);
     assert.deepEqual([1462228,1462248,1462436].map(offset=>decode(offset,4).readInt32LE()),[purpose,next,61]);
   }
   const code=()=>{
     const p=decode(800000,4).readUInt32LE(),length=decode(800004,4).readUInt32LE();
     return p?decode(p,length).toString():null;
   };
   const now=1700000000;
   const profile={iss:'https://accounts.google.com',aud:'client',sub:'user',exp:String(now+1),nonce:'challenge',email:'mail',email_verified:true};
   for(const [change,reason]of [[{},null],[{exp:now},'id_token is expired'],[{exp:'1700000-001'},'id_token is expired'],
       [{iss:'unexpected'},'id_token issuer is not Google'],[{sub:'other'},'id_token subject does not match the linked identity'],
       [{nonce:'other'},'id_token nonce is not bound to this Prism subject and key'],[{email_verified:false},'id_token email is unverified or differs from the linked identity']]){
     exports['inspect.oidc.checkLink'](800000,...[{...profile,...change},['client'],'user','mail','challenge'].map(store));
     assert.equal(code(),reason,'oidc.checkLink observation '+cases++);
   }
 }
 const doc='<!-- Source Model Kappa: blake3:'+'e4d57f90'.repeat(8)+' --><script src="/manager-app.js"></script>';
 const markup=doc+'∆'.repeat(34000);
 const rules=source.models['/artifacts/uorc-rule-table-v1.json']??{};
 for(const [text,ok]of [[markup,true],[markup+'<button>Unbound</button>',false],[markup+'<p style="display:none">',false],
  [doc.replace('manager-app.js','x'),false],[doc.replaceAll('e4d57f90','00000000'),false],['',false]])
   check('standards.document',[text,rules],ok);
 for(const [path,complete,text,value]of [
   ['/index.html',true,'','loaderMissing'],['/index.html',false,'','accepted'],
   ['/manager-app.js',true,'','managerMissing'],['/manager-app.js',false,'self.addEventListener("fetch",fn)','workerInManager'],
   ['/sw.js',true,'','fetchMissing'],['/sw.js',false,'document.body','domInWorker'],['/sw.js',true,"self.addEventListener('fetch',fn)",'accepted']])
   check('artifact.role',[{path,complete},text],value);
 const issuer='uor://uor.foundation',repo='uor://uor/containers';
 check('access.resource',[{prism:'console-ui'}],repo+'/prisms/console-ui');
 check('access.resource',[{op:'upsert_policy',payload:{prefix:issuer},resourceUri:'elsewhere'}],issuer);
 check('access.resource',[{uri:issuer,payload:{resourceUri:'elsewhere'}}],issuer);
 check('access.resource',[{payload:{organization:issuer}}],issuer);
 check('access.resource',[{}],repo);
 for(const [resource,scope,allowed] of [[issuer,issuer,1],[repo,issuer,0],[issuer+'/console',issuer+'/*',1],
   [issuer+'.example',issuer+'/*',0],[repo,'uor://*',1],[null,'uor://*',0]])raw('access.covers',[resource,scope],allowed);
 check('pattern.shortName',['uor://uor/patterns/anti/imperative-logic'],'anti.imperative-logic');
 check('pattern.shortName',['uor://uor/patterns/validated/access'],'pat.access');
 for(const [p,want] of [['pat.validate',1],['pat.valid',0],['anti.validate',0]])
   raw('pattern.registered',[p,{admissionController:{corePatterns:'|validate|'}}],want);
 const record={uuid:'fixture',predicate:{releaseKappa:'hash',candidateRevision:'revision',targetVersion:source.version,unrelated:'private'}};
 check('release.approval',[record],{type:'uor.release.approval.v1',candidateUuid:'fixture',releaseKappa:'hash',candidateRevision:'revision',targetVersion:source.version,decision:'approved'});
 check('release.promotion',[record,source.parentRevision],{type:'uor.channel.promotion.v1',channel:'stable',candidateUuid:'fixture',
  releaseKappa:'hash',targetVersion:source.version,predecessorRevision:source.parentRevision,targetRevision:'revision'});
 for(const [i,item] of ['uorc-chunk','edge-kernel','edge-kernel-head'].entries())
   for(const prefix of ['','staged-'])raw('release.artifactKind',['https://uor.foundation/predicates/'+prefix+item+'/v1'],i);
 raw('release.artifactKind',['unknown'],-1);
 for(const text of [true,false])check('signature.verifyRequest',['pub','sig',text,'msg',text],
  {op:'ed25519_verify',publicKeyRaw:'pub',signatureBase64:'sig',...text?{urlSafeSig:true,text:'msg'}:{dataBase64:'msg'}});
 check('field.assignDefault',[{},6982,{},{},7438],{steward:''},'assigned');
 check('field.assignDefault',[{},6982,{},{steward:issuer},7438],{steward:issuer},'assigned');
 for(const x of [false,0,null,[],true,1,4294967296,'x'])raw('value.truthy',[x],Number(!!x&&!Array.isArray(x)));
 raw('value.equivalent',[4456000000,161032704],0);
 raw('value.equivalent',[{y:2,x:1},{x:1,y:2}],1);
 raw('value.byteLength',['Δ 🌐'],7);
 for(const n of [31,32,33])raw('identity.keyShape',[Buffer.alloc(n,255).toString('base64url')],Number(n===32));
 const claims=x=>'header.'+Buffer.from(JSON.stringify(x)).toString('base64url')+'.body';
 check('oauth.assertionHint',[claims({iss:'issuer',sub:'account'})],'account');
 check('oauth.assertionHint',[claims({iss:'issuer',sub:''})],'issuer');
 check('oauth.clientHint',[claims({client_id:'client',sub:'wrong'})],'client');
 check('oauth.clientHint',['missing'],null);
 const reply={role:'maintainer',reconciled:true,patchAuthorized:true,activeRevision:source.parentRevision,deltaVerdict:{kernelSha256:'hash'}};
 const verdict={admissible:true,ruleTableRankCount:42,simdVerified:true,ruleTableDynamic:true,expectedRevision:source.parentRevision,
  headRevision:source.parentRevision,kernelSha256:'hash',admissionKernelVersion:'7.9.0',contradictions:[]};
 for(const patch of [{},{kernelSha256:'wrong'},{expectedRevision:'stale'},{simdVerified:false},{admissible:false},{contradictions:['failed']}]){
   const v={...verdict,...patch},accepted=Object.keys(patch).length===0;
   check('agent.reconcile',[{},{state:{phase:'evaluated',previous:reply},reply:{data:{evaluateGraphDelta:v}}}],
    {result:{...reply,patchAuthorized:accepted,reconciled:accepted,deltaVerdict:{...v,admissible:accepted}}});
 }
 const directory={activeDelegations:[
   {predicate:{agentPublicKeyRaw:'agent',role:'reader',authorizedResources:['ignored']}},
   {predicate:{agentPublicKeyRaw:'agent',role:'operator',authorizedResources:[issuer]}}
 ]};
 check('delegation.operatorResources',[directory,'agent'],[issuer]);
 check('delegation.operatorResources',[directory,'unknown'],null);
 new DataView(memory.buffer).setInt32(691356,store(directory),true);
 raw('delegation.active',['agent'],1);
 raw('delegation.active',['unknown'],0);
 raw('access.anyScope',[[repo,issuer+'/*'],issuer+'/catalog'],1);
 raw('access.anyScope',[[issuer],issuer+'-other'],0);
 const selected={artifactUuid:'second',rawBytes:416};
 const proposal={predicate:{stagedArtifacts:[{artifactUuid:'first'},selected]}};
 check('release.stagedArtifact',[proposal,'second'],selected);
 check('release.stagedArtifact',[proposal,'missing'],null);
 for(const number of [-1,0,2147483647])check('text.nonnegative',[number],String(Math.max(0,number)));
 const done={id:'a',state:'Confirmed',causalWitness:{logIndex:1}};
 const empty={...done,causalWitness:{}};
 for(const [rows,expected] of [[[done],1],[[empty],0],[[empty,done],0],[[{...done,state:'Dispatched'}],0],[[{...empty,causalWitness:{artifactUuid:'commit'}}],1]])
   raw('flow.confirmed',[rows,'a'],expected);
 const state={flowId:'check',steps:[done],label:'Δ'};
 const digest='blake3:'+Buffer.from(blake3(Buffer.from(canonical(state)))).toString('hex');
 const media='application/json',operation='advanceFlowRun';
 const tag=createHash('sha256').update(['uor-emission-v1',digest,media,digest,operation].join(':')).digest('hex');
 const receipt={type:'uor.emission-receipt.v1',origin:'graphql-api',emittedVia:'https://prism.uor.foundation/mcp#execute_graphql',
    admissionKernelVersion:'7.9.0',specVersion:source.version,graphqlOp:operation,mediaType:media,
    sourceModelKappa:digest,outputBlake3:digest,target:'uor://uor/runtime/flow-control',emissionTagSha256:tag};
 {
   const controller='blake3:'+Buffer.from(blake3(Buffer.from('uor://uor/prisms/admission-controller@7.9.0'))).toString('hex');
   const seal=createHash('sha256').update(['uor-admitted-stage-v1','/out',digest,'t',tag,controller].join(':')).digest('hex');
   for(const [r,proof,ok] of [[receipt,seal,true],[receipt,'invalid',false],[null,seal,false],[{...receipt,emissionTagSha256:'wrong'},seal,false]]){
     exports['inspect.admission.checkStageSeal'](800000,...['/out',digest,'t',r,proof].map(store));
     const p=decode(800000,4).readUInt32LE(),size=decode(800004,4).readUInt32LE();
     assert.equal(p?decode(p,size).toString():null,ok?null:'OUT_OF_BAND_STAGING_FORBIDDEN','admission.checkStageSeal observation '+cases++);
   }
 }
 check('flow.checkpoint',[{...state,checkpointKappa:'stale',emissionReceipt:{id:'old'},cloudEvent:{stale:true}},operation],
   {...state,checkpointKappa:digest,emissionReceipt:receipt},'assigned');
 // Exercise directory resolution directly in the reconstructed module.
 {
   const key='issued-key',account='uor://owner',principal=account+'/agents/a';
   const address='name@example.invalid',provider='https://accounts.google.com';
   const valid={issuer,revoked:false,subject:principal,publicKey:{raw:key},attestedClaims:[{issuer:provider,subject:address}]};
   const doc=c=>({issuedCertificates:[{certificate:c}]});
   for(const [record,allowed] of [[valid,1],[{...valid,issuer:'uor://unknown'},0],[{...valid,revoked:true},0],[{...valid,revoked:null},0]]){
     const index=doc(record);
     raw('authority.controlsSubject',[index,account,key],allowed);
     raw('authority.ownsKey',[index,principal,key],allowed);
     check('authority.keySubject',[index,key],allowed?principal:null);
     check('authority.googleCertificate',[index,address.toUpperCase()],allowed?valid:null);
   }
   raw('authority.ownsKey',[doc(valid),account,key],0);
   check('authority.subjectConflict',[doc({...valid,revoked:true}),principal.toUpperCase(),null],key);
   check('authority.subjectConflict',[doc(valid),principal,key],null);
   check('authority.googleCertificate',[doc({...valid,attestedClaims:[{issuer:'other',subject:address}]}),address],null);
   check('oidc.googleClients',[{externalIdentityProviders:[{issuer:'other',clientIds:['unrelated']},{issuer:provider,clientIds:['expected']}]}],['expected']);
   raw('identity.sameName',['Z'.repeat(512),'z'.repeat(512)],1);
   raw('identity.sameName',['Z'.repeat(513),'z'.repeat(513)],0);
   raw('identity.sameName',['a'.repeat(300)+'x','A'.repeat(300)+'z'],0);
 }
 const summaries=source.models['/mcp-snapshot.json'].prismSummaries;
 const index=Object.fromEntries(summaries.map(s=>[s.prism,s]));
 check('inventory.populate',[{prisms:{}}],[1,{prisms:index}],'supply');
 for(const data of [{prisms:{one:{complete:false}}},{prisms:null},{}])
    check('inventory.populate',[data],[0,data],'supply');
 const rawInput={uri:'uor://owner/prisms/test',facets:{}};
 check('workspace.prismInput',[{prismModel:rawInput,prism:'other'},'uor://elsewhere'],rawInput);
 check('workspace.prismInput',[{prism:'probe'},'uor://owner'],{prism:'probe',title:'probe',version:'0.1.0',
    uri:'uor://owner/prisms/probe',operator:'uor://owner/prisms/probe/operator'});
 const abiMemory=new DataView(memory.buffer);
 abiMemory.setInt32(691340,store({workspace:{uri:issuer},proposalIpns:'outside',pureKappaGenesis:{genesisHeader:{proposalIpns:'inside'}}}),true);
 check('workspace.proposalLedger',[],{op:'fetch_ipns',ipns:'inside',path:'/proposals.json'});
 check('workspace.ledgerDigest',[],{op:'sha256',text:issuer+'#pure-kappa-ledger-v1'});
 assert.equal(abiMemory.getUint8(691324),4);
 abiMemory.setInt32(691340,0,true);
 check('workspace.proposalLedger',[],null);
 for(const [valid,resources,expected] of [[false,[issuer],0],[true,[issuer],1],[true,[''],0],[true,[repo],0],[true,issuer,0]]){
   abiMemory.setUint8(1462288,Number(valid));
   abiMemory.setInt32(1462496,store({resources,scopes:['read']}),true);
   raw('capability.allowsUri',[issuer+'/surface'],expected);
 }
 check('oidc.keySet',[],source.models['/artifacts/oauth-protocol-model.json'].jwks);
 abiMemory.setInt32(1462484,store('req-5'),true);
 abiMemory.setInt32(1462436,91,true);
 check('rpc.privacyDenied',['denied Δ'],{op:'respond',status:403,headers:{
   'content-type':'application/json','access-control-allow-origin':'*','access-control-expose-headers':'Mcp-Session-Id, MCP-Protocol-Version, WWW-Authenticate, X-UOR-Admission-Kernel',
   'cache-control':'no-store',pragma:'no-cache','x-uor-admission-kernel':source.models['/artifacts/edge-kernel-manifest.json'].admissionKernelVersion
 },body:JSON.stringify({jsonrpc:'2.0',id:'req-5',error:{code:-32003,message:'denied Δ'}})});
 assert.equal(abiMemory.getInt32(1462436,true),0);
 const directoryView={builtInPrisms:[{prism:'flow',route:'#flow',uri:repo+'/flow'},{prism:'prism-shell',route:'#home',uri:repo+'/shell'}]};
 for(const [key,n] of [['console',1],['#home',1],['',0],['unmatched',exactSelection?-1:0]])
   check('console.selectPrism',[directoryView,key],directoryView.builtInPrisms[n]??null);
 if(exactSelection){
   for(const [key,n] of [[repo+'/flow',0],[repo+'/flo',-1],['flow',0],['shell',1],['prism-shell',1],['prism-absent',-1],['new-console',-1]])
     check('console.selectPrism',[directoryView,key],directoryView.builtInPrisms[n]??null);
 }
 for(const [name,empty] of [['graphql.inputValue',false],['graphql.inputText',null]]){
   check(name,['','alias',{input:{alias:'nested'}}],'nested');
   check(name,['','alias',{input:{alias:false}}],empty);
 }
 check('account.visibleSections',[['assistants','profile','ignored','profile']],['profile','assistants']);
 check('account.visibleSections',[{}],[]);
 const assetFile=x=>'/artifacts/'+x+'.json';
 const common=[...['oauth-protocol-model','admission-observer-model','uorc-rule-table-v1'].map(assetFile),'/mcp-manifest.json'];
 const mediaFiles=['runtime-capabilities','prism-media-projections'].map(assetFile);
 const requests=paths=>paths.map(path=>({op:'fetch_cid',path}));
 check('standards.inputs',[],{op:'batch',ops:requests([assetFile('standards-catalog'),...common,'/index.html','/brand-theme.css','/sw.js',
   assetFile('edge-kernel-manifest'),...mediaFiles,...['emission-policy','flow-control-model','standards-conformance-witness','console-ui-model','prism-app-bundle-manifest'].map(assetFile),'/manager-app.js'])});
 check('protocol.replayInputs',[],{op:'batch',ops:[...requests([...common,...mediaFiles]),{op:'fetch',method:'GET',url:'https://chatgpt.com/oauth/W62aSDE-VDno/client.json'}]});
 check('flow.verdict',[{},[]],{verified:false,admissionKernelVersion:source.models['/artifacts/edge-kernel-manifest.json'].admissionKernelVersion,
    contradictions:[{code:'FLOW_VERIFICATION_INPUT_REQUIRED',message:'Supply a flow model, sealed flow run or nonempty step list',prism:'flow-control'}]});
 check('flow.verdict',[{steps:[{id:'first'}]},[{code:'previous'}]],{verified:false,contradictions:[{code:'previous'}],
    admissionKernelVersion:source.models['/artifacts/edge-kernel-manifest.json'].admissionKernelVersion});
 const sample='a'.repeat(1023)+'🧭',utf8=Buffer.from(sample);
 const b3bytes=bytes=>'blake3:'+Buffer.from(blake3(bytes)).toString('hex');
 const chunks=[utf8.subarray(0,1024),utf8.subarray(1024)].map((part,index)=>{
   const d=b3bytes(part);
   return {index,offset:index*1024,bytes:part.length,blake3:d,tagSha256:createHash('sha256').update('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uorc-chunk-v1:'+d).digest('hex')};
 });
 check('compiler.chunks',[{contentText:sample,path:'/sample',maxChunkBytes:1024},'chunk_plan'],{
   compiled:true,specVersion:source.version,admissionKernelVersion:source.models['/artifacts/edge-kernel-manifest.json'].admissionKernelVersion,
   action:'chunk_plan',path:'/sample',blake3:b3bytes(utf8),totalBytes:utf8.length,maxChunkBytes:1024,chunkCount:2,chunks});
 const objectPath='/fixture',sampleBytes=Uint8Array.of(0x41,0xf0,0x9f,0xa7,0xad,0xff);
 check('artifact.request',[objectPath,{path:objectPath}],{op:'fetch_cid',path:objectPath});
 for(const [offset,limit,contentBase64,content] of [[0,1,'QQ==','A'],[1,4,'8J+nrQ==','🧭'],[2,2,'n6c='],[5,1,'/w=='],[6,1,'','']]){
   check('artifact.range',[sampleBytes,{path:objectPath,offset,limit}],{ok:true,path:objectPath,totalBytes:sampleBytes.length,
     offset,returnedBytes:Buffer.from(contentBase64,'base64').length,contentBase64,...content===undefined?{}:{content},blake3:b3bytes(sampleBytes)});
 }
 check('artifact.range',[sampleBytes,{offset:-1}],{error:'INVALID_ARTIFACT_RANGE',status:400});
 {
   const uri='uor://alice',scope='uor://lab',resource=scope+'/view';
   const binding=role=>({subject:uri,resourceUri:scope,role});
   const actor={uri,role:'operator',isDelegatedAgent:true,authorizedResources:[scope+'/*']};
   const bound=(...roles)=>({roleBindings:roles.map(binding)});
   for(const [index,reader,expected]of [
     [{},{uri,role:'viewer'},1],[{},{...actor,role:'viewer'},1],
     [{},{uri,role:'unknown'},0],[{},{...actor,role:'unknown'},0],
     [bound('contributor'),{...actor,role:'viewer'},2],[bound('operator'),{...actor,role:'viewer'},3],
     [{},{...actor,role:'member'},2],[{},{...actor,role:'viewer',authorizedResources:['uor://lab2/*']},0],
     [{},null,0],[{},{uri},2],[{},actor,3],[{},{...actor,authorizedResources:['uor://lab2']},0],
     [{},{...actor,isMaintainer:true},4],[{},{uri,isDelegatedAgent:true},0],
     [bound('operator','viewer'),{uri},3],[bound('viewer','maintainer','viewer'),actor,4],
     [bound('maintainer'),{uri:'uor://someone'},2],[bound('viewer'),{uri,isDelegatedAgent:true},1]
   ])raw('access.effectiveRank',[index,reader,resource],expected);
   for(const [reader,owner,visibility,expected]of [
    [null,uri,'private',0],[null,uri,'public',1],[actor,uri,'private',1],
    [{uri:'uor://other',isDelegatedAgent:true},uri,'private',0]]){
     abiMemory.setInt32(691348,store(reader),true);
     raw('access.readable',[{},{visibility,owner},resource],expected);
   }
   abiMemory.setInt32(691348,0,true);
   for(const [identity,value]of [[null,0],[{isMaintainer:true},1],[{isMaintainer:'false'},0],[{isOperator:true,operatorScopes:[]},0]])
     raw('access.canApprove',[{},identity,{predicate:{}}],value);
   const a={uuid:'abc',predicate:{releaseKappa:'partial'}},b={uuid:'xyz',predicate:{releaseKappa:'other'}};
   for(const [args,record]of [[{candidateUuid:'xyz'},b],[{proposal:'abc'},a],[{releaseKappa:'other'},b],[{p:'partial'},a],[{},null]])
     check('release.lookup',[{candidates:[a,b]},args],record);
   const req={headers:{authorization:'opaque',accept:'application/json'}};
   abiMemory.setUint8(1462216,1);
   check('transport.publicRequest',[req],{headers:{accept:'application/json'}});
   abiMemory.setUint8(1462216,0);
   check('transport.publicRequest',[req],req);
   abiMemory.setInt32(1462232,store({dk:'fallback'}),true);
   for(const [header,draftKey,dk,expected]of [['first','second','third','first'],['','second','third','second'],
    [null,'','third','third'],[[],[],null,'fallback']])
     check('draft.readKey',[{headers:{'x-uor-draft-key':header}},{draftKey},{dk}],expected);
   abiMemory.setInt32(1462232,0,true);
   const rawKey=Buffer.alloc(32,113).toString('base64url');
   const claim=Buffer.from(JSON.stringify({publicKeyRaw:rawKey})).toString('base64url');
   check('identity.requestKeyHint',[{headers:{authorization:'Bearer uor1.'+claim+'.fixture'}}],rawKey);
   check('identity.requestKeyHint',[{headers:{authorization:'unrelated'}}],null);
   abiMemory.setInt32(1462512,store('confirmed'),true);
   check('identity.requestKeyHint',[{}],'confirmed');
   abiMemory.setInt32(1462512,0,true);
   for(const invalid of [false,true]){
     check('rpc.authenticationRequired',['Required',invalid],{op:'respond',status:401,headers:{
       'content-type':'application/json','access-control-allow-origin':'*',
       'access-control-expose-headers':'Mcp-Session-Id, MCP-Protocol-Version, WWW-Authenticate, X-UOR-Admission-Kernel',
       'cache-control':'no-store',pragma:'no-cache',
       'www-authenticate':'Bearer '+(invalid?'error="invalid_token", ':'')+'resource_metadata="'+origin+'/.well-known/oauth-protected-resource/mcp"',
       'x-uor-admission-kernel':source.models['/artifacts/edge-kernel-manifest.json'].admissionKernelVersion
     },body:JSON.stringify({jsonrpc:'2.0',id:'req-5',error:{code:-32001,message:'Required'}})});
   }
 }
 {
   const context=(address,value)=>abiMemory.setInt32(address,store(value),true);
   const rpc=source.runtime.services['mcp.gateway'];
   assert.ok(rpc);
   context(691304,null);context(691360,31);
   const reply=structuredContent=>({
     op:'respond',status:200,headers:{'content-type':'application/json','cache-control':'no-store',
       'access-control-allow-origin':'*','x-uor-zero-state':'true','x-uor-zero-secrets':'true',
       'x-uor-zero-app-logic':'true','x-uor-pure-simd-wasm':'true','x-uor-edge-kernel':'prism-edge-kernel.wasm'},
     body:JSON.stringify({jsonrpc:'2.0',id:31,result:{_meta:{},structuredContent,content:[{type:'text',text:JSON.stringify(structuredContent)}]}})
   });
   const sample={verified:false};
   for(const field of [null,'query','constructor','prototype','__proto__']){
     context(691280,field);
     check('mcp.result',[sample],reply(!field?sample:{data:field==='query'?{query:sample}:{}}));
   }
   context(691280,null);
   for(const [header,variable,token]of [
     ['Bearer uor1.header.x','uor1.fallback.x','uor1.header.x'],
     ['Bearer other','uor1.arg.y','uor1.arg.y'],[null,'invalid',null],['uor1.other.x',null,null]
   ]){
     context(691328,{headers:{authorization:header}});
     context(691332,{params:{arguments:{variables:{agentToken:variable}}}});
     check('identity.accountToken',[],token);
   }
   const record={contradictions:['missing'],missingFacetsGraph:{count:1},kernelSha256:'abc'};
   for(const [field,offset]of [['admissible',1920],['admitted',1982]])
     check('admission.rejectedReply',[record,offset],reply({[field]:false,contradictions:record.contradictions,
       missingFacetsGraph:record.missingFacetsGraph,simdVerified:true,kernelSha256:'abc'}));
   const predicate={releaseKappa:'k',candidateRevision:'r',targetVersion:'1.52.0'};
   for(const version of [null,'1.52.1']){
     context(691376,{cand:{predicate},stmt:{predicate:{targetVersion:version}}});
     check('release.promotedReply',['uuid',33,'pending'],reply({promoted:true,channel:'stable',promotionUuid:'uuid',
       rekorLogIndex:33,releaseKappa:'k',targetRevision:'r',targetVersion:version??'1.52.0',ipnsRelayStatus:'pending'}));
   }
   for(const [uri,expected]of [['',0],['bad',1],['uor://uor',0],['uor://uor/prisms/demo',0],['uor://uor/unknown',1]])
     raw('admission.invalidUri',[uri,'prisms|adrs'],expected);
   const statement={uuid:'abc',predicate};
   const approval={predicate:{releaseKappa:'k',candidateUuid:'abc'},isMaintainer:true};
   for(const [approvals,expected]of [
      [[],0],[[approval],1],[[{...approval,isMaintainer:false}],0],
      [[{...approval,predicate:{...approval.predicate,candidateUuid:'other'}}],0],
      [[{...approval,predicate:{...approval.predicate,releaseKappa:'prior'}}],0]]){
     context(691356,{approvals});
     raw('release.hasApproval',[{},statement],expected);
   }
   context(691356,{approvals:[{predicate:{},isMaintainer:true}]});
   raw('release.hasApproval',[{},{predicate:{}}],0);
   const token='e30.'+Buffer.from(JSON.stringify({iss:'accounts.google.com',sub:'account'})).toString('base64url')+'.fixture';
   for(const [links,issuer,sub,result] of [
     [[token],'accounts.google.com','account',token],[[{}, {idToken:token}],'https://accounts.google.com','account',token],
     [[token],'accounts.google.com','unrelated',null],[[token],'https://other.test','account',null],
     [[],null,null,null],[[token],'accounts.google.com','',null]
   ])check('oidc.matchingLink',[links,issuer,sub],result);
 }
 {
   const mem=new DataView(memory.buffer);
   const set=(addr,v)=>mem.setInt32(addr,store(v),true);
   const invoke=(name,...args)=>exports['inspect.'+name](...args);
   for(const [tag,expected] of [[0,2952],[1,4436],[2,4443],[3,2952]]){
     assert.equal(invoke('artifact.kind',tag),expected);cases++;
   }
   for(const [list,key,expected] of [[[],'x',-1],[['x'],'x',0],[['a','x','x'],'x',1],[[''],'',-1],[{},'a',-1]])
     raw('collection.position',[list,key],expected);
   for(const change of [0,1]){
     const state={existing:true},candidate={uuid:'abc',predicate:{targetVersion:'1.52.0',releaseKappa:'tag'}};
     set(691376,state);
     const out=get(invoke('release.attest',change,store(candidate),0,13));
     assert.equal(out.op,'sha256');assert.equal(out.text,canonical(state.pred));assert.equal(state.existing,true);
     assert.equal(state.isPromo,!!change);assert.equal(state.cand,candidate);assert.equal(mem.getUint8(691324),13);
     assert.equal(state.pred.candidateUuid,'abc');assert.equal(state.pred.type,change?'uor.channel.promotion.v1':'uor.release.approval.v1');cases++;
   }
   for(const direct of [false,true])for(const graph of [false,true])for(const failure of [false,true]){
     set(1462320,direct?{}:null);set(1462388,'field');mem.setUint8(1462348,Number(graph));
     mem.setInt32(1462436,12,true);set(1462484,7);
     const input=failure?{error:'failed'}:{value:4};
     const result=get(invoke(failure?'gateway.error':'gateway.success',store(input)));
     assert.equal(result.status,200);assert.equal(mem.getInt32(1462436,true),0);
     assert.equal(mem.getInt32(1462320,true),0);assert.equal(mem.getInt32(1462388,true),0);
     assert.equal(mem.getUint8(1462348),0);
     const json=JSON.parse(result.body),value=direct?json:json.result.structuredContent;
     if(!direct){assert.equal(json.id,7);assert.equal(json.result.isError===true,failure)}
     const errors=[{message:'failed',extensions:input}];
     const expected=failure?(direct?{errors}:graph?{...input,errors}:input):direct||graph?{data:graph?{field:input}:input}:input;
     assert.deepEqual(value,expected);cases++;
   }
   for(const reset of [0,1])for(const op of ['cache_get','cache_put']){
     mem.setUint8(1462360,reset);mem.setUint8(1462393,0);
     const should=reset&&op==='cache_get';
     check('cache.invalidateRead',[{op,key:'asset'}],{op:should?'cache_del':op,key:'asset'});
     assert.equal(mem.getUint8(1462393),Number(should));
   }
   for(const resource of [0,1]){
     const ref={mcpResourceUri:'uor://test/item',contentType:'text/plain'};
     set(691300,ref);set(691280,'selected');set(691360,7);set(691348,null);mem.setUint8(691312,resource);
     const data=JSON.parse(get(invoke('artifact.deliver',store('text'))).body);
     if(resource)assert.deepEqual(data.result.contents,[{uri:ref.mcpResourceUri,mimeType:ref.contentType,text:'text'}]);
     else assert.deepEqual(data.result.structuredContent.data.selected,{...ref,verified:true,content:'text'});
     cases++;
   }
 }
 {
   const uri='uor://project',scopes=[uri,uri+'/*'],workspace={workspace:{uri},version:'1.52.3'};
   const operator={uri:'uor://test',role:'operator',authorizedResources:scopes};
   const normal={op:'add',resourceUri:uri},policy={op:'upsert_policy',resourcePrefix:uri};
   const escalation='OPERATOR_ESCALATION_FORBIDDEN',scope='RESOURCE_SCOPE_UNAUTHORIZED: ';
   const release=(operations,targetVersion='1.52.4',stagedArtifacts=[])=>({predicate:{operations,targetVersion,stagedArtifacts}});
   const role=name=>({op:'upsert_role_binding',payload:{role:name,resourceUri:uri}});
   const rows=[
    [release([normal]),null],[release([policy]),escalation],
    [release([role('maintainer')]),escalation],[release([role('operator')]),escalation],
    [release([role('contributor')]),null],[release([{op:'add',resourceUri:'uor://other'}]),scope+'uor://other'],
    [release([normal],'1.53.0'),'OPERATOR_PATCH_VERSION_ONLY'],[release([normal],'1.52.3'),'OPERATOR_PATCH_VERSION_ONLY'],
    [release([normal],'1.52.4',[{kind:'chunk'}]),null],
    [release([normal],'1.52.4',[{kind:'kernel-head'}]),escalation],
    [release([normal],'1.52.4',[{kind:'kernel'}]),escalation]
   ];
   for(const [statement,result] of rows){
     check('access.operatorPatch',[workspace,scopes,statement],result);
     check('access.reviewDecision',[workspace,operator,statement],result);
   }
   check('access.reviewDecision',[workspace,{uri:'uor://maintainer',isMaintainer:true},release([policy])],null);
   check('access.reviewDecision',[workspace,{uri:'uor://test',role:'operator',authorizedResources:[]},release([normal])],scope+uri);
   check('access.reviewDecision',[workspace,{role:'contributor'},release([normal])],'Authority required');
   check('access.forbiddenOperation',[workspace,{uri:'uor://maintainer',isMaintainer:true},[policy]],null);
   check('access.forbiddenOperation',[workspace,{},[normal]],scope+uri);
   for(const [name,text,expected] of [
    ['syntax.lowerDigest','abcdef01'.repeat(8),1],['syntax.lowerDigest','A'.repeat(64),0],
    ['syntax.decision','adr-1234-a',1],['syntax.decision','adr-1234-A',0],
    ['asset.isScriptOrStyle','item.MjS',1],['asset.isScriptOrStyle','item.js.map',0]
   ])raw(name,[text],expected);
 }
 for(const invalid of [{},{uri:''},{uri:42},{uri:'https://other'},{uri:'uor://test',authenticated:false},
    {uri:'uor://test',authenticated:'true'},{uri:'uor://test',authenticated:null},{uri:'uor://test',role:'anonymous'}]){
   const actor={...invalid,isMaintainer:true};
   raw('access.effectiveRank',[{},actor,'uor://other'],0);
   check('access.reviewDecision',[{},actor,{}],'Authority required');
 }
 for(const flag of ['false',1,{}])check('access.reviewDecision',[{},{uri:'uor://test',isMaintainer:flag},{}],'Authority required');
 for(const flags of [{authenticated:false},{authenticated:1},{role:'anonymous'}]){
   const view=new DataView(memory.buffer);
   view.setInt32(691348,store({uri:'uor://test',...flags}),true);
   raw('access.readable',[{},{owner:'uor://test',visibility:'private'},'uor://test/view'],0);
   view.setInt32(691348,0,true);
 }
 {
   const view=new DataView(memory.buffer);
   const field=(query,vars,key)=>{
     const bytes=Buffer.from(key);
     decode(800000,bytes.length).set(bytes);
     return get(exports['inspect.graphql.resolveText'](store(query),store(vars),800000,bytes.length));
   };
   const q='query { field(id:$key) }';
   for(const [query,vars,expected]of [[q,{key:'lookup'},'lookup'],[q,{id:'primary',key:'lookup'},'primary'],
     [q,{},null],['(id:"named")',{},'named'],['(id:"")',{},null]]){
     assert.equal(field(query,vars,'id'),expected);cases++;
   }
   for(const [vars,expected] of [[{},'named'],[{prism:'first',artifact:'second'},'first'],[{id:'id',uri:'uri'},'id']])
     check('graphql.primaryIdentifier',['(id:"named")',vars],expected);
   for(const [condition,match]of [['same',true],['other',false],['',false],[null,false]]){
     view.setInt32(691344,store({ifNoneMatch:condition}),true);view.setInt32(691352,0,true);
     check('resource.ifNoneMatch',[{kappa:'same'},'uor://test'],match?{unchanged:true,uri:'uor://test',kappa:'same'}:null);
   }
 }
 {
   const registers=new DataView(memory.buffer);
   const set=(address,value)=>registers.setInt32(address,store(value),true);
   const sha=text=>createHash('sha256').update(text).digest('hex');
   for(const text of ['', 'hello', '🍉', '\0abc','x'.repeat(98304),'é'.repeat(49152),'é'.repeat(49153),'x'.repeat(98305)])
     check('text.digest',[text],Buffer.byteLength(text)<=98304?sha(text):null);
   for(const oauth of [true,false]){
     registers.setUint8(1462332,+oauth);
     set(1462352,'uor://publisher');set(1462240,'id@example.invalid');set(1462232,{client_id:'urn:demo',scope:'read'});
     check('identity.publisher',[],{authenticated:true,uri:'uor://publisher',role:'maintainer',isMaintainer:true,isDelegatedAgent:false,
       ...(oauth?{authMethod:'oauth2-cimd-pkce',clientId:'urn:demo',scope:'read'}:
          {authMethod:'oidc-federated',oidcIssuer:'https://accounts.google.com',oidcEmail:'id@example.invalid'}),authorizedResources:['uor://*']});
     set(1462212,'uor://agent');set(1462512,'demo');
     for(const role of [null,'operator','maintainer'])for(const delegated of [true,false]){
       registers.setUint8(1462244,+delegated);set(1462220,delegated?'uor://owner':null);set(1462176,role);
       check('identity.enrolled',[],{authenticated:true,uri:'uor://agent',role:role??'member',isMaintainer:role==='maintainer',
         isDelegatedAgent:delegated,...(delegated?{owner:'uor://owner'}:{}),publicKeyRaw:'demo',
         authMethod:oauth?'oauth2-cimd-pkce':'uor1-ed25519-sovereign',authorizedResources:delegated?['uor://owner/*']:[]});
     }
   }
   const personal={prismModel:{uri:'uor://account/part'}};
   check('namespace.defaults',[personal],{...personal,targetNamespace:'uor://account',targetLayer:'personal',defaultVisibility:'private'},'assigned');
   check('namespace.defaults',[{}],{targetNamespace:'uor://uor/containers',targetLayer:'system',defaultVisibility:'public'},'assigned');
   const b64=x=>Buffer.from(x).toString('base64');
   const key=Buffer.from(Array.from({length:32},(_,i)=>255-i)),keyid=key.toString('base64url');
   const pem=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:keyid},format:'jwk'}).export({type:'spki',format:'pem'});
   const signature=b64(Buffer.alloc(64,0x5a));
   for(const body of ['{}','{"title":"☁"}','x'.repeat(98304)]){
     const payload=b64(body);
     const digest={algorithm:'sha256',value:sha(body)};
     const envelope={payloadType:'application/vnd.in-toto+json',payload:b64(payload),signatures:[{keyid,sig:b64(signature),publicKey:b64(pem)}]};
     const entry={apiVersion:'0.0.2',kind:'intoto',spec:{content:{envelope,hash:digest,payloadHash:digest}}};
     check('ledger.intoto',[payload,signature,keyid],entry);
     set(1462160,{payloadBase64:payload,signatureBase64:signature});set(1462164,keyid);set(1462436,0);
     check('account.publish',[],{op:'batch',ops:[{op:'fetch',method:'POST',url:'https://rekor.sigstore.dev/api/v1/log/entries',headers:{'content-type':'application/json'},body:JSON.stringify(entry)}]});
     assert.equal(registers.getUint32(1462436,true),60);
   }
   const typeName='application/vnd.in-toto+json';
   const fixture={version:'1.52.0',title:'Release ☁'};
   const document=JSON.stringify(fixture),payload=b64(document);
   const pubCertificate={publicKey:{raw:keyid},role:'maintainer',revoked:false,subject:'uor://tester',issuer:'uor://uor.foundation'};
   const publicKey=b64(pem);
   const envelope={payloadType:typeName,payload:b64(payload),signatures:[{keyid,sig:b64(signature),publicKey}]};
   const toEntry=env=>({body:b64(JSON.stringify({spec:{content:{envelope:env}}})),attestation:{data:payload}});
   const input=toEntry(envelope);
   const observation={pubRaw:keyid,innerSigB64:signature,stmt:fixture,
     paeB64:b64('DSSEv1 '+Buffer.byteLength(typeName)+' '+typeName+' '+Buffer.byteLength(document)+' '+document)};
   const current={certificate:pubCertificate};
   const read=(item,list,count,expected)=>{
     const result=exports['inspect.ledger.statement'](store(item),store(list),count);
     assert.deepEqual(get(result),expected,'ledger.statement observation '+cases);cases++;
   };
   const approved={...observation,cert:current,isMaintainer:true};
   read(input,[current],1,approved);
   read(input,[current],0,{...observation,cert:null,isMaintainer:false});
   read(input,[{certificate:{...pubCertificate,publicKey:{raw:'other'}}}],1,{...observation,cert:null,isMaintainer:false});
   for(const mutation of [{subject:'other'},{role:'operator'},{revoked:true},{revoked:null},{issuer:'uor://other'}]){
     const cert={certificate:{...pubCertificate,...mutation}};
     read(input,[cert],1,{...observation,cert,isMaintainer:false});
   }
   for(const invalid of [{}, {attestation:{data:payload}},toEntry({...envelope,signatures:[]}),
      toEntry({...envelope,signatures:[{sig:signature,publicKey:b64(pem.replace('MCow','AAAA'))}]})])read(invalid,[current],1,null);
   const replyPairs=[{ok:false,bodyText:JSON.stringify([{ignore:input}])},{ok:true,bodyText:JSON.stringify([{a:input},null,{b:input}])}];
   for(const indexed of [false,true]){
     const data=get(exports['inspect.ledger.observations'](store(replyPairs),store([current]),1,+indexed));
     assert.deepEqual(data,indexed?{a:approved,b:approved}:['a','b'].map(uuid=>({...approved,uuid,val:input})),'ledger.observations observation '+cases);
     cases++;
   }
   const fromKeys=[{ok:true,bodyText:JSON.stringify(['constructor','prototype','__proto__','','safe'].map(key=>({[key]:input})))}];
   assert.deepEqual(get(exports['inspect.ledger.observations'](store(fromKeys),store([current]),1,1)),{safe:approved});cases++;
   const signed={payloadType:typeName,payloadBase64:payload,signatureBase64:signature,publicKeyRaw:keyid};
   const state={preserve:1};set(691376,state);
   check('release.envelopeHashes',[signed],{op:'batch',ops:[{op:'sha256',text:JSON.stringify(envelope)},{op:'sha256',base64:payload}]});
   assert.deepEqual(state,{preserve:1,rekorEnvObj:envelope,awaitingRekorHashes:true});
   assert.equal(registers.getUint8(691324),12);
   for(const promotion of [0,1]){
     const closure={preserve:2};set(691376,closure);
     const stagedArtifacts=[{kind:'kernel-head',artifactUuid:'first'},{kind:'chunk',artifactUuid:'pinned'},{kind:'kernel-head',artifactUuid:'latest'}];
     const effect=get(exports['inspect.release.closure'](store({stagedArtifacts}),store(signed),promotion));
     assert.deepEqual(effect,{op:'fetch',method:'GET',url:'https://rekor.sigstore.dev/api/v1/log/entries/latest'},'release.closure observation '+cases);
     assert.deepEqual(closure,{preserve:2,env:signed,khUuid:'latest',isPromoClosure:!!promotion,pinnedMap:{pinned:true}});
     assert.equal(registers.getUint8(691324),27);cases++;
   }
   for(const via of [0,1])for(const cached of [0,1]){
     set(691340,{proposalIpns:'test-address'});registers.setInt32(691372,cached,true);
     const chunks=[{tagSha256:'sample'}],source={chunks,substrate:'uorc-chunks'};
     const operations=[{op:'fetch',method:'POST',url:'https://rekor.sigstore.dev/api/v1/index/retrieve',headers:{'content-type':'application/json'},body:'{"hash":"sha256:sample"}'}];
     if(!cached)operations.push({op:'fetch_ipns',ipns:'test-address',path:'/proposals.json'});
     assert.deepEqual(get(exports['inspect.artifact.resolve'](store(source),via)),{op:'batch',ops:operations},'artifact.resolve observation '+cases);
     assert.equal(registers.getUint8(691324),18);
     assert.equal(registers.getUint8(691312),via);
     assert.deepEqual(get(registers.getInt32(691308,true)),chunks);cases++;
   }
   for(const [body,k] of [['',keyid],['x'.repeat(98305),keyid],['☁',null],['ok',b64(key.subarray(0,31))],['ok',b64(Buffer.alloc(33))]])
     check('ledger.intoto',[b64(body),signature,k],null);
   for(const indices of [[1],[2,1],[1,1],[2,9,5,9],[0,2147483648,4294967297],[0,Number.MAX_SAFE_INTEGER,2]]){
     const proposals=indices.map((logIndex,i)=>({candidateUuid:'p'+i,logIndex,status:'ready_to_sign',targetVersion:'1.52.0'}));
     const max=Math.max(...indices);
     const expected=proposals.map(row=>row.logIndex===max?row:{...row,status:'superseded',supersededBy:'p'+indices.indexOf(max)});
     for(const extra of [[],[{candidateUuid:'outside',logIndex:max+1,status:'ready_to_sign',targetVersion:'1.53.0'},{...proposals[0],logIndex:max+1,status:'signed'}]]){
       check('release.supersede',[[...proposals,...extra]],[+indices.some(i=>i<max),[...expected,...extra]],'supply');
     }
   }
 }
 {
   const base={handle:'user'},agent={agentPublicKeyRaw:'test-key',agentAlias:'helper',revoked:false};
   const start={accountCreated:true,profileConfigured:false,identitiesLinked:false,verifiedIdentitiesCount:0,contactIdentitiesCount:0,assistantsConnected:false,
     activeAgentsCount:0,skippedSteps:[],verifiedSteps:1,completedSteps:1,totalSteps:4,state:'IdentityBound'};
   check('account.progress',[base],start);
   const agents=[null,{}, {agentAlias:'helper'}, {...agent,revoked:true},{...agent,revoked:null},{...agent,agentAlias:''},{...agent,agentPublicKeyRaw:''}];
   for(const invalid of agents)check('account.progress',[{...base,agents:[invalid]}],start);
   const links=[{},null,{verified:true},{issuer:'https://issuer.example',verified:true},{subject:'s',verified:true},{issuer:'https://issuer.example',subject:'',verified:true}];
   for(const invalid of links)check('account.progress',[{...base,linkedIdentities:[invalid]}],start);
   const skippedSteps=['profile','identities','assistants'];
   check('account.progress',[{...base,onboardingSkips:skippedSteps}],{...start,skippedSteps,state:'WorkspaceReady',completedSteps:4});
   const contact={verified:false,email:'reader@example.invalid'};
   const linked={verified:true,subject:'demo',issuer:'https://issuer.example'};
   const complete={...base,profile:{displayName:'Pat'},linkedIdentities:[contact,linked],agents:[agent]};
   const completed={...start,state:'WorkspaceReady',verifiedSteps:4,completedSteps:4,activeAgentsCount:1,assistantsConnected:true,
     profileConfigured:true,identitiesLinked:true,verifiedIdentitiesCount:1,contactIdentitiesCount:1};
   check('account.progress',[complete],completed);
   check('account.profile',[complete,'user'],{'@context':['https://www.w3.org/ns/activitystreams','https://schema.org'],kind:'UserProfile',
     type:'Person',uri:'uor://user/profile',subject:'uor://user',handle:'user',name:'Pat',displayName:'Pat',summary:'',bio:'',visibility:'everyone',
     organizations:[],contacts:[],onboardingProgress:completed});
   const actor='uor://user',result={userAgents:{agents:[],owner:actor,count:0}};
   check('account.agents',[{userAgents:{}},{agents},actor],[0,result],'supply');
   const entry={agentAlias:'helper',agentPublicKeyRaw:'test-key',role:'contributor',delegatorUri:actor,source:'user-account'};
   const populated={userAgents:{agents:[entry],owner:actor,count:1}};
   const duplicates={agents:[agent,agent,{...agent,agentAlias:'other'},{...agent,agentPublicKeyRaw:'other'}]};
   check('account.agents',[result,duplicates,actor],[1,populated],'supply');
   check('account.agents',[populated,duplicates,actor],[0,populated],'supply');
   const encoded=t=>Buffer.from(t).toString('base64');
   const predicate=handle=>({type:'uor.user-account.v1',handle});
   const item=(id,logIndex,nested=false)=>{
     const doc=encoded(JSON.stringify({predicateType:'https://uor.foundation/predicates/user-account/v1',predicate:predicate(id)}));
     const body=encoded(JSON.stringify({spec:{content:{envelope:{payload:encoded(doc)}}}}));
     return {[id]:nested?{body,logIndex}:{attestation:{data:doc},logIndex}};
   };
   for(const [records,winner,index]of [[[],null,-1],[[item('a',3)],'a',3],[[item('a',4),item('b',1)],'a',4],
     [[item('a',4),item('b',4,true)],'b',4],[[item('a',2),null,item('c',4294967300,true)],'c',4294967300]]){
     const address=800000,frame=new DataView(memory.buffer,address,16);
     exports['inspect.account.latest'](address,store(records));
     assert.deepEqual(get(frame.getUint32(0,true)),winner?predicate(winner):null);
     assert.equal(get(frame.getUint32(4,true)),winner);assert.equal(frame.getBigInt64(8,true),BigInt(index));cases++;
   }
 }
 {
   const view=new DataView(memory.buffer);
   const address=offset=>get(view.getUint32(offset,true));
   view.setInt32(691288,store('|script|run|'),true);
   for(const [node,reason] of [[{},null],['simple text',null],[{nested:[{script:'ignored'}]},'Imperative field script forbidden'],
      [[{run:1},{script:2}],'Imperative field run forbidden'],[{x:'function() {}'},'IMPERATIVE_CODE_MUTATION_FORBIDDEN'],
      ['x'.repeat(262145),'IMPERATIVE_CODE_MUTATION_FORBIDDEN']])check('syntax.imperative',[node],reason);
   for(const code of [undefined,'','a'.repeat(65),'é'.repeat(33),'REJECT_TEST']){
     const match={targetPath:'/test',ruleExpr:{op:'first_admit',branches:[]},violationId:code};
     const ranks=[{...match,targetPath:'/other'},match,{...match,ruleExpr:{op:'compose',steps:[]}}];
     const issues=[];exports['inspect.admission.artifactRules'](store('/test'),store({}),store({ranks}),store(issues));
     assert.deepEqual(issues,[{code:code==='REJECT_TEST'?code:'RULE_TABLE_AST_VIOLATION',prism:'admission',message:'Pure-Kappa Algebra v2 ruleExpr AST rejected staged artifact'}]);cases++;
   }
   const request={method:'POST',origin:'https://example.test',pathname:'/mcp',headers:{}};
   const dirty=store({stale:true});
   for(const [method,pathname,bodyText,headers,status,step,operation]of [
     ['OPTIONS','/','',{},204,0,0],['POST','/mcp','bad',{},400,0,0],
     ['POST','/mcp','{"id":99,"method":"ping"}',{},200,0,0],
     ['POST','/mcp','{"method":"notifications/initialized"}',{},202,0,0],
     ['GET','/mcp','',{},405,0,0],['GET','/mcp','',{accept:'text/event-stream','mcp-session-id':'chosen'},undefined,2,30],
     ['GET','/mcp-snapshot.json','',{},undefined,2,1],['GET','/','',{},undefined,16,0],
     ['GET','/.well-known/oauth-protected-resource/mcp','',{},undefined,1,0]]){
     for(let off=691280;off<=691380;off+=4)if(off!==691288)view.setUint32(off,dirty,true);
     const reply=get(exports['inspect.request.route'](store({...request,method,pathname,bodyText,headers})));
     assert.equal(reply.status,status,'request.route observation '+cases);
     assert.equal(view.getUint8(691324),step);assert.equal(view.getUint8(691325),operation);
     for(const off of [691280,691284,691292,691296,691300,691308,691316,691336,691340,691344,691348,691352,691356,691364,691368,691372,691376,691380])assert.equal(view.getInt32(off,true),0);
     assert.equal(view.getUint8(691312),0);assert.equal(address(691288),'|script|run|');
     assert.equal(address(691304),operation===30?'chosen':null);
     assert.equal(address(691360),status===200?99:null);
     if(step===1)assert.deepEqual(address(691320),{resource:request.origin+'/mcp'});
     if(step===16)assert.equal(reply.path,'/index.html');
     if(status===200)assert.deepEqual(JSON.parse(reply.body),{jsonrpc:'2.0',id:99,result:{}});
     cases++;
   }
 }
 // Compare the guest instruction stream to independent i32 arithmetic. Test
 // the empty-stack refusal separately from the post-order tree construction.
 {
   const x={op:'x'},y={op:'y'};
   const probes={add:[3,106],sub:[-5,107],mul:[-4,108],and:[4,113],or:[-1,114],xor:[-5,115],
     eq:[0,70],ne:[1,71],lt_s:[1,72],gt_s:[0,74],rem_u:[3,33,2,32,2,69,4,127,65,1,5,32,2,11,112]};
   for(const [op,[value,...opcodes]] of Object.entries(probes)){
     const expr={op,a:x,b:y};
     check('program.normalize',[{ops:['x','y',op]}],expr);
     check('program.reduce',[expr,-1,4,0],{value,body:Buffer.from([32,0,32,1,...opcodes])});
   }
   for(const ops of [[],['x','add'],['y','x'],['x','y','bogus']])check('program.normalize',[{ops}],null);
   const base=source.models['/artifacts/console-ui-model.json'].builtInPrisms.find(x=>x.prism==='prism-compiler');
   for(const divisor of [0,4]){
     const prismModel={...base,kappaProgram:{ops:['x','y','rem_u']}};
     const app=get(exports['inspect.app.compile'](store(prismModel)));
     assert.equal(app?.compiled,true,'app.compile observation '+cases);
     const bytes=Buffer.from(app.wasmBase64,'base64');
     assert.equal(app.sha256,createHash('sha256').update(bytes).digest('hex'));
     assert.equal(app.blake3,'blake3:'+Buffer.from(blake3(bytes)).toString('hex'));
     const mod=new WebAssembly.Module(bytes);
     assert.deepEqual(WebAssembly.Module.imports(mod),[]);
     const api=new WebAssembly.Instance(mod).exports;
     assert.deepEqual(Object.keys(api),app.exports);
     const expected=divisor?3:0;
     assert.equal(api.kappa_eval(-1,divisor),expected);cases++;
     const run=get(exports['inspect.app.execute'](store(prismModel),store(app),store({x:-1,y:divisor})));
     assert.equal(run?.executionResult?.kappaEval,expected,'app.execute observation '+cases);
     assert.equal(run.wasmSha256,app.sha256);assert.deepEqual(run.emissionReceipt,app.emissionReceipt);cases++;
   }
 }
 // The reference pixels and samples are calculated separately from the
 // compiler. Read the zlib stream and CRCs using the verifier's own decoder.
 {
   for(const text of ['','<tag>雪&"\'','"'.repeat(9000),'☃'.repeat(43691)]){
     const entities={'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'};
     check('text.escapeMarkup',[text],Buffer.byteLength(text)>131072?'[text too long]':text.replace(/[<>&"']/g,c=>entities[c]));
   }
   for(const name of ['blake3:'+'fe'.repeat(32),'uor://雪','']){
     const seed=createHash('sha256').update(name).digest();
     check('media.seed',[name],seed);
     const bytes=get(exports['inspect.media.raster'](store(name)));
     assert.ok(Buffer.isBuffer(bytes)&&bytes.length===268,'media.raster observation '+cases);
     assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
     let at=8;
     for(const tag of ['IHDR','IDAT','IEND']){
       const size=bytes.readUInt32BE(at),end=at+size+8;
       assert.equal(bytes.toString('ascii',at+4,at+8),tag);
       assert.equal(crc32(bytes.subarray(at+4,end)),bytes.readUInt32BE(end));
       if(tag==='IDAT'){
         const actual=inflateSync(bytes.subarray(at+8,end),{maxOutputLength:512}),expected=[];
         for(let r=0;r<8;r++){
           expected.push(0);
           for(let c=0;c<8;c++){
             const value=seed[(8*r+c)%32];
             expected.push(seed[0]+24*r+value%32,seed[1]+24*c+32*((r+c)%2),seed[2]+14*(r+c)+value%64);
           }
         }
         assert.deepEqual(actual,Buffer.from(expected));
       }
       at=end+4;
     }
     assert.equal(at,bytes.length);cases++;
     const samples=Array.from({length:256},(_,t)=>{
       const phase=(t*(3+seed[0]%8))%32;
       return 64+8*Math.min(phase,31-phase);
     });
     const header=Buffer.from('524946462401000057415645666d74201000000001000100401f0000401f0000010008006461746100010000','hex');
     check('media.wave',[name],Buffer.concat([header,Buffer.from(samples)]));
     const track=[];
     for(const token of seed.subarray(0,4)){
       const pitch=[60,62,64,67,69,72,74,76][token%8];
       track.push(0,144,pitch,88,48,128,pitch,0);
     }
     check('media.notes',[name],Buffer.concat([Buffer.from('4d546864000000060000000100604d54726b00000024','hex'),Buffer.from([...track,0,255,47,0])]));
   }
 }
 // Inspect the role and static data of each generated app module. Derive
 // the expected fields from the model instead of parsing the renderer template.
 {
   const ui=source.models['/artifacts/console-ui-model.json'];
   const render=(app,kind)=>get(exports['inspect.media.render'](store(app),store(kind)));
   const mime='text/javascript; charset=utf-8';
   for(const app of ui.builtInPrisms){
     const response=render(app,mime);
     assert.ok(response?.rendered&&response.conforms,'media.render observation '+cases);
     const body=response.bodyText;
     const digest='blake3:'+Buffer.from(blake3(Buffer.from(body))).toString('hex');
     assert.equal(response.bytes,Buffer.byteLength(body));
     assert.equal(response.blake3,digest);
     assert.equal(response.emissionReceipt.outputBlake3,digest);
     const tree=parseModule(body,{sourceType:'module',ecmaVersion:'latest'});
     assert.deepEqual(tree.body.map(n=>n.type),['ExportNamedDeclaration']);
     const definition=tree.body[0].declaration;
     assert.equal(definition.kind,'const');
     assert.equal(definition.declarations.length,1);
     const [decl]=definition.declarations;
     assert.equal(decl.id.name,'PRISM_MODULE');
     const record={uri:app.uri,prism:app.prism,modelKappa:response.modelKappa};
     assert.equal(decl.init.type,'ObjectExpression');
     assert.deepEqual(decl.init.properties.map(x=>x.key.name),Object.keys(record));
     for(const x of decl.init.properties){
       assert.equal(x.kind,'init');assert.equal(x.computed,false);assert.equal(x.value.type,'Literal');
       assert.equal(x.value.value,record[x.key.name]);
     }
     cases++;
     check('media.description',[app,mime],body);
     const svg=get(exports['inspect.media.graphic'](store(app),store('image/svg+xml')));
     assert.ok(typeof svg==='string'&&svg.startsWith('<svg ')&&svg.endsWith('</svg>')&&svg.includes(response.modelKappa),'media.graphic observation '+cases);
     cases++;
   }
   const input=Buffer.from('sample');
   const body=get(exports['inspect.media.archive'](store(input),store(input),store('Δ'.repeat(2800)),store(input)));
   assert.ok(Buffer.isBuffer(body)&&body.length>5600,'media.archive observation '+cases);
   let cursor=body.readUInt32LE(body.length-6);
   for(const path of ['bagit.txt','manifest-sha256.txt','data/audio/midi','data/audio/wave','data/image/svg+xml','data/image/png']){
     assert.equal(body.readUInt32LE(cursor),0x02014b50);
     const offset=body.readUInt32LE(cursor+42);
     assert.equal(body.readUInt32LE(offset),0x04034b50);
     assert.equal(body.readUInt16LE(cursor+28),path.length);
     assert.equal(body.toString('utf8',cursor+46,cursor+46+path.length),path);
     const n=body.readUInt32LE(cursor+24),start=offset+30+path.length;
     assert.equal(body.readUInt32LE(offset+18),n);
     assert.equal(crc32(body.subarray(start,start+n)),body.readUInt32LE(cursor+16));
     if(path==='data/image/svg+xml')assert.equal(body.toString('utf8',start,start+n),'Δ'.repeat(2800));
     cursor+=46+path.length;
   }
   assert.equal(cursor,body.length-22);
   cases++;
 }
 {
   for(const [query,expected] of [
     ['?q=a+b&term=%E9%9B%AA',{q:'a b',term:'雪'}],['empty=&k=a=b&k=last',{empty:'',k:'last'}],
     ['?literal=%2b%3D%26',{literal:'+=&'}],['bad=%GG%&=absent',{bad:'%GG%'}],
     ['q=keep&'+'n'.repeat(129)+'=v',{}],['q=keep&v='+'%FF'.repeat(8193),{}]
   ])check('request.parameters',[query],expected);
   const sha256=input=>createHash('sha256').update(input).digest('hex');
   const base='bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#';
   {
     const as64=bytes=>Buffer.from(bytes).toString('base64');
     const {publicKey,privateKey}=generateKeyPairSync('ed25519');
     const x=publicKey.export({format:'jwk'}).x;
     const path='/review/Δ.txt',artifactUuid=sha256(path);
     const digest='blake3:'+Buffer.from(blake3(Buffer.from('Δ'))).toString('hex');
     const row={path,kind:'chunk',blake3:digest,artifactUuid,tagSha256:sha256(base+'uorc-chunk-v1:'+digest)};
     const predicate={namespace:'uor://uor/containers',type:'uor.graph.delta-candidate.v1',
       expectedRevision:sha256('base'),candidateRevision:sha256('next'),releaseKappa:digest,
       operations:[{op:'upsert_concern'}],stagedArtifacts:[row]};
     const body=canonical({_type:'https://in-toto.io/Statement/v1',
       predicateType:'https://uor.foundation/predicates/release-candidate/v1',predicate});
     const mime='application/vnd.in-toto+json',payload=as64(body);
     const framed=Buffer.from(['DSSEv1',mime.length,mime,Buffer.byteLength(body),body].join(' '));
     const signature=sign(null,framed,privateKey);
     const envelope={payloadType:mime,payload:as64(payload),signatures:[
       {keyid:x,sig:as64(as64(signature)),publicKey:as64(publicKey.export({format:'pem',type:'spki'}))}]};
     const hash={algorithm:'sha256',value:sha256(body)},candidateUuid=sha256('entry-id');
     const entry={apiVersion:'0.0.2',kind:'intoto',spec:{content:{envelope,hash,payloadHash:hash}}};
     const certificate={subject:'uor://observer',issuer:'uor://uor.foundation',role:'contributor',publicKey:{raw:x},revoked:false};
     const request={candidateUuid},issued={issuedCertificates:[{certificate}]};
     const read=(e=entry,cert=issued,k=candidateUuid)=>({results:[cert,[{[k]:{body:as64(canonical(e)),attestation:{data:payload}}}]]
       .map(v=>({ok:true,status:200,bodyText:canonical(v)}))});
     check('release.readCandidate',[request],{op:'batch',ops:[{op:'fetch_cid',path:'/proposals.json'},
        {op:'fetch',method:'POST',url:'https://rekor.sigstore.dev/api/v1/log/entries/retrieve',
         headers:{'content-type':'application/json'},body:canonical({entryUUIDs:[candidateUuid]})}]});
     check('release.readCandidate',[{candidateUuid:candidateUuid.slice(1)}],{op:'batch',ops:[]});
     const proof=get(exports['inspect.release.candidateProof'](store(read()),store(request)));
     const effect={op:'ed25519_verify',publicKeyRaw:x,signatureBase64:as64(signature),dataBase64:as64(framed)};
     assert.deepEqual(proof,{ledger:[row],effect});
     assert.ok(verify(null,Buffer.from(proof.effect.dataBase64,'base64'),publicKey,Buffer.from(proof.effect.signatureBase64,'base64')));
     cases++;
     check('release.proofEffect',[proof],effect);
     const other=structuredClone(entry),wrong=read(),failed=read();
     other.spec.content.envelope.payload=as64('altered');
     wrong.results[1].status=204;
     failed.results[0].ok=false;
     for(const r of [wrong,failed,read(other),read(entry,issued,artifactUuid),read(entry,{issuedCertificates:[{certificate:{...certificate,revoked:true}}]})])
       check('release.candidateProof',[r,request],null);
     for(const ok of [true,false,'true',1]){
       const response=get(exports['inspect.release.artifactVerdict'](store({ok}),store(proof),store(request)));
       const result=JSON.parse(response.body).result.structuredContent;
       assert.deepEqual([result.candidateBound,result.allClosed,result.verified],Array(3).fill(ok===true));
       cases++;
     }
     for(const [ledger,caller,pass] of [[[row],null,true],[[row],[{artifactUuid}],true],[[row],[{artifactUuid,path:'/other'}],false],
       [[row,row],null,false],[[{...row,path:'/kernel/uor-kernel-bundle.json'}],null,false],[[{...row,tagSha256:artifactUuid}],null,false]]){
       const result=get(exports['inspect.release.checkArtifacts'](store(ledger),store(caller),store(candidateUuid)));
       assert.equal(result.verified,pass);
       assert.equal(result.allClosed,pass);
       assert.equal(result.totalArtifacts,ledger.length);
       cases++;
     }
   }
   for(const s of ['module','Prism','雪']){
     const id=sha256(s),digest='blake3:'+Buffer.from(blake3(Buffer.from(s))).toString('hex');
     const tag=sha256(base+'uorc-chunk-v1:'+digest);
     check('emission.blobTag',[id],sha256(base+'uor-edge-kernel-blob-v1:'+id));
     raw('emission.matchChunk',[tag,digest],1);
     raw('emission.matchChunk',[tag.toUpperCase(),digest],0);
     raw('emission.matchChunk',[id,digest],0);
     for(const [text,expected] of [['Source Model Kappa: '+digest,1],['Source Model Kappa: '+digest.slice(0,-1),0],['Source Model Kappa: blake3:'+'0'.repeat(64),0]]){
       const sample=Buffer.from(text);
       decode(800000,sample.length).set(sample);
       assert.equal(exports['inspect.admission.sourceMarker'](800000,sample.length),expected,'admission.sourceMarker observation '+cases);
       cases++;
     }
   }
 }
 {
   const scope='uor:read',edit='uor:mutate',admin='uor:admin',pub='uor:publish';
   const all=[admin,pub,scope,edit].join(' ');
   for(const value of [scope,edit,admin,pub,all,scope+' '+admin])
     check('oauth.validScope',[value],true);
   for(const value of ['uor:read\n',scope+' ',scope+'  '+edit,admin+' '+admin,scope+' '+all,'uor:*','UOR:READ',null])
     check('oauth.validScope',[value],false);
   for(const [permission,query,ok]of [[scope,'{ whoAmI }',true],[scope,'mutation { submitGraphDelta }',false],
    [pub,'mutation { submitGraphDelta }',true],[edit,'mutation { submitGraphDelta }',false],[edit,'mutation {updateUserAccount}',true],
    [pub,'mutation {deployApprovedRelease}',false],[all,'mutation { submitGraphDelta deployApprovedRelease }',true]]){
     check('oauth.permits',[permission,{method:'tools/call',params:{name:'execute_graphql',arguments:{query}}}],ok);
   }
   for(const [permission,name,action,ok] of [[scope,'prism_agent_message','inbox',true],[scope,'prism_agent_message','send',false],
     [scope,'prism_workspace_draft','open_revision',true],[scope,'prism_workspace_draft','patch_graph',false],
     [edit,'prism_workspace_draft','patch_graph',true],[edit,'prism_issue_capability_grant','issue',false],
     [admin,'prism_issue_capability_grant','issue',true],[all,'undefined','get',false]])
     check('oauth.permits',[permission,{method:'tools/call',params:{name,arguments:{action}}}],ok);
 }
 {
   const t=1700000000,client_id='https://consumer.example/metadata',redirect_uri='http://127.0.0.1:3456/callback';
   const resource=origin+'/mcp';
   const metadata={client_id,redirect_uris:[redirect_uri],client_name:'Verifier'};
   const verifier='d._~-'.repeat(14),sha=body=>createHash('sha256').update(body).digest('hex');
   const code_challenge=createHash('sha256').update(verifier).digest('base64url');
   for(const [value,ok] of [['0',1],['12345',1],['1-1',0],['123456',0],[null,0]])
     raw('syntax.oauthPort',[value],ok);
   for(const [value,ok] of [[verifier,1],['Z'.repeat(43),1],['Z'.repeat(128),1],['Z'.repeat(129),0],['Z'.repeat(42),0],[verifier+'%',0]])
     raw('syntax.pkceVerifier',[value],ok);
   const invalid='http://localhost.other.example/redirect';
   for(const [change,uri,decision] of [[{},redirect_uri,'accepted'],[{},redirect_uri+'/','listed'],[{redirect_uris:[invalid]},invalid,'scheme'],
      [{client_secret:''},null,'secret'],[{grant_types:[]},null,'grant_types'],[{client_id:client_id+'/'},null,'client'],[{token_endpoint_auth_method:'private_key_jwt'},null,'method']])
     check('oauth.assessClient',[{...metadata,...change},client_id,uri],decision);
   const registers=new DataView(memory.buffer);
   for(const uri of [redirect_uri,invalid]){
     exports['inspect.oauth.checkClient'](800000,store(metadata),store(client_id),store(uri));
     const start=registers.getUint32(800000,true),length=registers.getUint32(800004,true);
     assert.equal(start===0?'accepted':decode(start,length).toString(),uri===invalid?'invalid_redirect_uri':'accepted');
     cases++;
   }
   const params={client_id,redirect_uri,resource,code_challenge,code_challenge_method:'S256',response_type:'code',state:'x'};
   for(const accept of ['application/json','text/html']){
     registers.setUint32(1462452,store({headers:{accept}}),true);
     const response=get(exports['inspect.oauth.authorize'](store(params),store(metadata)));
     if(accept==='application/json'){
       assert.equal(response.status,200);
       assert.equal(JSON.parse(response.body).verified,true);
     }else{
       assert.equal(response.op,'consent');assert.deepEqual(response.actions.map(row=>row.target),['no','ok']);
       assert.deepEqual(response.claims,{client_id,client_name:'Verifier',redirect_uri,resource,scope:'uor:read',state:'x',code_challenge});
     }
     cases++;
   }
   registers.setUint32(1462452,0,true);
   const {publicKey,privateKey}=generateKeyPairSync('ed25519');
   const publicKeyRaw=publicKey.export({format:'jwk'}).x;
   const claims={client_id,redirect_uri,publicKeyRaw,scope:"uor:read",aud:resource,pkce_s256:code_challenge,iat:t,exp:t+86400,refresh_exp:t+2592000};
   const payload=Buffer.from(canonical(claims)).toString('base64url'),text='uor1.'+payload;
   const signature=sign(null,Buffer.from(text),privateKey).toString('base64url');
   const form={grant_type:'authorization_code',client_id,redirect_uri,code:'uor_code1.'+payload+'.'+signature,code_verifier:verifier};
   registers.setUint8(1462340,0);
   check('oauth.exchange',[form,metadata],{op:'batch',ops:[{op:'sha256',text:verifier},{op:'ed25519_verify',text,publicKeyRaw,signatureBase64:signature,urlSafeSig:true}]});
   assert.equal(registers.getUint32(1462436,true),8);
   for(const [offset,expected]of [[1462336,payload],[1462232,claims],[1462264,signature],[1462296,verifier]])
     assert.deepEqual(get(registers.getUint32(offset,true)),expected);
   for(const change of [{code:form.code+'.'},{code_verifier:'_'}]){
     const denial=get(exports['inspect.oauth.exchange'](store({...form,...change}),store(metadata)));
     assert.equal(denial.status,400);assert.equal(registers.getUint32(1462436,true),0);cases++;
   }
   const a=sha('first-access'),b=sha('first-refresh'),access=sha('new-access'),refresh=sha('new-refresh');
   const row={access:a,refresh:b,expires:t+86400,ends:t+2592000};
   const start={use:'code',access:a,refresh:b,iat:t,exp:row.expires,refresh_exp:row.ends};
   const read={use:'present',presented:a},change={use:'rotate',presented:b,access,refresh};
   const next={...row,access,refresh};
   for(const [request,prior,result]of [[start,null,row],[start,row,null],[{...start,iat:t+1},null,null],
     [{...start,iat:t-90,exp:t-90+86400,refresh_exp:t-90+2592000},null,null],
     [read,row,{active:true}],[read,{...row,expires:t},null],[read,next,null],[change,row,next],
     [change,next,null],[change,{...row,ends:t},null],[{...change,presented:a},row,null],
     [change,{...row,ends:t+2},{...next,expires:t+2,ends:t+2}]])
     check('oauth.session',[request,prior],result);
 }
 {
   const encode=x=>Buffer.from(x).toString('base64');
   const sha=x=>createHash('sha256').update(x).digest('hex');
   const type='application/vnd.in-toto+json',pae=s=>encode('DSSEv1 28 '+type+' '+Buffer.byteLength(s)+' '+s);
   for(const payload of ['','example','☁️','a'.repeat(10),'Δ'.repeat(51),' '.repeat(1024)])check('statement.signingBytes',[payload],pae(payload));
   const pk=Buffer.alloc(32,17).toString('base64url'),subject='uor://user';
   const key=sha('uor-account-pubkey-v1:'+pk),handle=sha('uor-account-handle-v1:user');
   const name=(suffix,sha256)=>({name:subject+suffix,digest:{sha256}});
   const statement=(account,names,onboardingProgress)=>{
     const payload=JSON.stringify({_type:'https://in-toto.io/Statement/v1',subject:names,predicateType:'https://uor.foundation/predicates/user-account/v1',predicate:account});
     check('account.statement',[account],{payloadType:type,payloadBase64:encode(payload),paeBase64:pae(payload),dssePaeBase64:pae(payload),
       subject,handle:'user',account,onboardingProgress});
   };
   const step={accountCreated:true,profileConfigured:false,identitiesLinked:false,verifiedIdentitiesCount:0,contactIdentitiesCount:0,
      assistantsConnected:false,activeAgentsCount:0,skippedSteps:[],verifiedSteps:1,completedSteps:1,totalSteps:4,state:'IdentityBound'};
   const base={subject,handle:'user',publicKeyRaw:pk},names=[name('/key',key),name('',handle)];
   const initial={type:'uor.user-account.v1',...base,role:'member',
     profile:{displayName:'',bio:'',link:'',visibility:'everyone',avatarDataUrl:'',orgs:[],contacts:[]},
     linkedIdentities:[],agents:[],onboardingStep:1,createdAt:1700000000,updatedAt:1700000000};
   check('account.enrollment',['user',pk,'','','',''],initial);
   check('account.enrollment',['user',pk,'Sam','Δ','','private'],{...initial,profile:{...initial.profile,displayName:'Sam',bio:'Δ',visibility:'private'}});
   check('account.enrollment',['user',pk,'','','','other'],{code:'INVALID_VISIBILITY',error:'visibility must be everyone, communities, contacts, or private'});
   check('account.enrollment',['user',pk.slice(1),'','','','private'],{code:'INVALID_ED25519_PUBLIC_KEY',error:'publicKeyRaw must be a 32-byte base64url Ed25519 key'});
   statement(base,names,step);
   statement({...base,agents:[{agentAlias:'pending'}]},names,step);
   const issuer='https://accounts.google.com',link={issuer,subject:'s1',verified:true};
   statement({...base,profile:{displayName:'Guest'},agents:[{agentAlias:'helper',agentPublicKeyRaw:pk,revoked:false}],linkedIdentities:[link]},
      [...names,name('/oidc/s1',sha('uor-oidc-verified:v1:'+issuer+':s1')),name('/agents/helper',key)],
      {...step,profileConfigured:true,assistantsConnected:true,activeAgentsCount:1,identitiesLinked:true,verifiedIdentitiesCount:1,verifiedSteps:4,completedSteps:4,state:'WorkspaceReady'});
   for(const chunk of [[],[{offset:0,bytes:4}]]){
     const args={kernelSha256:sha('kernel'),kernelBlake3:'blake3:'+Buffer.from(blake3('kernel')).toString('hex'),kernelChunks:chunk,blobTagSha256:sha('blob')};
     const result=get(exports['inspect.kernel.statement'](store(args)));
     const controller=source.models['/artifacts/edge-kernel-manifest.json'].admissionKernelVersion;
     const rt='blake3:'+Buffer.from(blake3('uor://uor/prisms/admission-controller@'+controller)).toString('hex');
     assert.equal(result.rtKappa,rt);assert.equal(result.statement.predicate.modelKappa,rt);
     assert.deepEqual(result.statement.predicate.kernelChunks,chunk);
     assert.equal(result.statement.subject[1].digest.sha256,args.blobTagSha256);
     assert.equal(result.admissionSealSha256,sha(['uor-admitted-stage-v1','kernel-head.json',args.kernelBlake3,result.tagSha256,result.emissionReceipt.emissionTagSha256,rt].join(':')));
     assert.equal(result.statement.predicate.admissionSealSha256,result.admissionSealSha256);
     assert.equal(result.payloadBase64,encode(JSON.stringify(result.statement)));
     assert.equal(result.dssePaeBase64,pae(JSON.stringify(result.statement)));cases++;
   }
   const view=new DataView(memory.buffer),write=(p,n)=>view.setInt32(p,n,true),read=p=>view.getInt32(p,true);
   const claims=Buffer.from(JSON.stringify({publicKeyRaw:pk})).toString('base64url'),bearer='Bearer uor1.'+claims+'.AA';
   for(const token of [null,'','Bearer uor1.e30.AA',bearer+'.',bearer+'.extra',bearer+' ',bearer.replace('Bearer','Other')]){
      write(1462436,17);write(1462164,0);
      assert.equal(exports['inspect.account.authenticate'](store(token),3),0);
      assert.equal(read(1462436),17);assert.equal(read(1462164),0);cases++;
   }
   for(const resume of [3,4,5]){
     const result=get(exports['inspect.account.authenticate'](store(bearer),resume));
     assert.deepEqual(result,{op:'batch',ops:[{op:'ed25519_verify',publicKeyRaw:pk,signatureBase64:'AA',text:'uor1.'+claims,urlSafeSig:true},
      {op:'fetch',method:'POST',url:'https://rekor.sigstore.dev/api/v1/index/retrieve',headers:{'content-type':'application/json'},body:JSON.stringify({hash:'sha256:'+key})}]});
     assert.deepEqual([read(1462436),read(1462228),read(1462248),get(read(1462164))],[61,5,resume,pk]);cases++;
   }
   for(const n of [1,2,3]){
     const links=Array.from({length:n},(_,i)=>({...link,subject:'s'+i,email:'addr'+i+'@example.invalid'}));
     const proofs=links.map(row=>'e30.'+Buffer.from(JSON.stringify({iss:issuer,sub:row.subject})).toString('base64url')+'.AA');
     write(1462256,store(proofs.slice().reverse()));write(1462284,store({linkedIdentities:links}));
     const value=get(exports['inspect.account.checkLinks'](store({})));
     assert.deepEqual(value,{op:'batch',ops:[{op:'fetch_cid',path:'/artifacts/oauth-protocol-model.json'},...proofs.map(token=>({op:'fetch',method:'GET',url:'https://oauth2.googleapis.com/tokeninfo?id_token='+token}))]});
     assert.deepEqual(get(read(1462292)),links.map(({subject,email},i)=>({idToken:proofs[i],subject,email})));assert.equal(read(1462436),66);cases++;
   }
 }
 {
   const rows=[{candidateUuid:'X',releaseKappa:'A',status:'new'}, {candidateUuid:'Y',releaseKappa:'B',state:'done'}, {candidateUuid:'Z',releaseKappa:'C',state:'new'}];
   for(const [status,first,after,indices] of [
     [null,-1,null,[0,1,2]],['new',-1,null,[0,2]],['done',2,null,[1]],['missing',1,null,[]],
     [null,0,null,[]],[null,1,null,[0]],[null,2,null,[0,1]],[null,1,'X',[1]],[null,2,'B',[2]],
     [null,3,'C',[]],['new',1,'X',[2]],['new',1,'A',[2]],[null,1,'1',[2]],[null,1,'0',[1]],[null,-1,'-1',[0,1,2]],[null,1,'99',[]]]){
     const result=exports['inspect.graphql.releasePage'](store(rows),store(status),first,store(after));
     assert.deepEqual(get(result),indices.map(i=>rows[i]),'graphql.releasePage observation '+cases++);
   }
 }
 {
   const subject='agent.permit',draft='prism_workspace_draft',patch='prism_reconcile_patch',box='prism_agent_message';
   const run=(name,args,frame,channel)=>check(subject,[{name,arguments:args},frame],channel?{channel}:{error:'WORKSPACE_CALL_DENIED'});
   const plan=(name,input,phase)=>({invoke:{name,arguments:input},state:{phase}});
   const stage=(invoke,step=0,phase='start')=>({plan:invoke,step,state:{phase},writes:0});
   const record='3f'.repeat(40),id='edit-'+'5'.repeat(64),reference=id+'@'+record;
   const input={agentUri:'uor://reader',action:'inbox'};
   const request=stage(plan(box,{...input,action:'list'},'listed'));
   run(box,input,request,'inbox');
   run(box,{...input,agentUri:'uor://elsewhere'},request);
   run(box,input,{...request,step:1});
   const data={operations:[{op:'test'}],summary:'patch'};
   run(patch,data,stage(plan(patch,data,'authorized')),'patch');
   run(patch,{...data,summary:'other'},stage(plan(patch,data,'authorized')));
   const query='query($ops:JSON!,$r:String){evaluateGraphDelta(operations:$ops,expectedRevision:$r)}';
   const evaluate={...stage(plan('execute_graphql',{query,variables:{ops:data.operations,r:'base'}},'evaluated'),1,'authorized'),
     reply:{role:'maintainer',patchAuthorized:true,reconciled:true,activeRevision:'base',deltaVerdict:{admissible:true}}};
   run(patch,data,evaluate,'public');
   run(patch,data,{...evaluate,reply:{...evaluate.reply,role:'contributor'}});
   run(patch,{operations:[]},evaluate);
   if(records&&source.models['/mcp-manifest.json'].tools.find(x=>x.name===draft).inputSchema.properties.action.enum.includes('resume_artifact')){
     const ref={draftId:'release-'+'c'.repeat(64),path:'/manager-app.js',chunkIndex:2,recordUuid:record};
     const resume={...ref,visibility:'private',action:'resume_artifact',contentType:'text/javascript',chunkCount:3,contentBase64:'YQ=='};
     const lookup={action:'get_artifact',...ref};
     const request=stage(plan(draft,lookup,'recovering'));
     run(draft,resume,request,'open');
     for(const attr of [{action:'put_artifact'},{action:'put'},{action:'get'},{recordUuid:'f'.repeat(80)},
         {draftId:'release-'+'a'.repeat(64)},{path:'/index.html'},{chunkIndex:0},{owner:'other'}])
       run(draft,resume,stage(plan(draft,{...lookup,...attr},'recovering')));
     for(const attr of [{step:1},{writes:1},{state:{phase:'recovering'}}])run(draft,resume,{...request,...attr});
     for(const attr of [{approved:true},{visibility:'public'}])run(draft,{...resume,...attr},request);
     run(draft,resume,stage(plan(draft,lookup,'stored')));
   }
   const open={action:'open_revision',reference};
   const read=stage(plan(draft,{action:'get_artifact',path:'/workspace/edit.json',chunkIndex:0,draftId:id,recordUuid:record},'retrieved'));
   read.plan.state.reference=reference;
   run(draft,open,read,'open');
   run(draft,{...open,reference:id+'@'+'f'.repeat(80)},read);
   check('agent.revisionAccess',[open,read],{channel:'open'});
   const foreign=structuredClone(read);foreign.plan.invoke.arguments.recordUuid='f'.repeat(80);
   check('agent.revisionAccess',[open,foreign],{error:'WORKSPACE_CALL_DENIED'});
   const args={action:'preview_revision',edits:[{op:'setTitle',value:'∆'}],expectedSource:'blake3:'+'a'.repeat(64)};
   const compile=stage(plan('prism_compile',{action:'rebuild_workspace',context:{view:'edit',expectedSource:args.expectedSource,edits:args.edits}},'compiled'));
   run(draft,args,compile,'public');
   run(draft,{...args,edits:[]},compile);
   run(draft,{...args,expectedSource:'other'},compile);
   run(draft,args,{...compile,state:{phase:'compiled'}});
   for(const [id,ok] of [[record,1],['a'.repeat(64),1],['2'.repeat(128),1],['f'.repeat(63),0],['2'.repeat(129),0],['A'.repeat(80),0],[record+'x',0]])
     check('syntax.revisionUuid',[id],ok,'raw');
 }
 {
   const expect=['eval',' eval','eval(1)','return;','(return;','foo => bar','<sCrIpT','new Function','new Function(','new function(','function()','while (','for(','if(x)','switch (x)','import $','export *','var {','let x','const _','α eval α'];
   const allow=['','e','EVAL','evalx','éval','a.eval','evaluation here','return ;','if  (','if\t(','if','new Function_','new function','var ','var  x','import"foo"','re-export: ok','<style',' const.','☀'];
   for(const [group,result] of [[expect,1],[allow,0]])for(const text of group){
     const bytes=Buffer.from(text);
     decode(800000,bytes.length).set(bytes);
     const value=exports['inspect.syntax.executable'](800000,bytes.length);
     assert.equal(value,result,'syntax.executable observation '+cases+++' '+JSON.stringify(text));
   }
 }
 {
   const bytes=(value,p=800000)=>{
     const b=Buffer.from(value);
     decode(p,b.length).set(b);
     return [p,b.length];
   };
   const run=(name,...args)=>exports['inspect.compiler.'+name](...args);
   const compare=(name,value,want)=>assert.deepEqual(value,want,'compiler.'+name+' observation '+cases++);
   for(const [key,want]of sequenceExamples())compare('byteSequence',get(run('byteSequence',store(key))),want);
   for(const [key,want] of driverExamples(source))compare('driverModule',get(run('driverModule',store(key))),want);
   // Keep return records, source strings and iterator bounds disjoint.
   const out=880000,bounds=out+32,words=new DataView(memory.buffer);
   const read=(p=out)=>words.getUint32(p,true);
   const write=(p,value)=>words.setUint32(p,value,true);
   const message=(p=out)=>decode(read(p),read(p+4)).toString();
   for(const name of ['emitLiteral','emitSpan']){
     const frame=out+128,data=[],index={},code=[],base=242*65536,limit=base+655360;
     for(const [offset,v] of [[8,store(data)],[12,store(index)],[16,base],[20,limit],[40,store(code)]])write(frame+offset,v);
     const text='α🌍',binary=Buffer.from(text).toString('latin1');
     const line='i32.const '+base+'\ni32.const 6\n'+(name==='emitLiteral'?'call 15\n':'');
     for(let i=1;i<=2;i++){
       write(out,0xffffffff);run(name,out,frame,store(text));
       compare(name,[read(),read(frame+16),data,index,code.join('')],[0,base+6,[[base,binary]],{[':'+text]:[base,binary]},line.repeat(i)]);
     }
     write(frame+16,limit);
     run(name,out,frame,store('x'));
     compare(name,[message(),read(frame+16),data.length,code.join('')],['PROJECTION_LITERAL_LIMIT',limit,1,line.repeat(2)]);
   }
   const result=(name,...args)=>{
     write(out,0xffffffff);write(out+4,0xffffffff);
     run(name,out,...args.map(store));
     return read()?message():read(out+4);
   };
   {
     const check=(id,inputs,want)=>{
       const actual=result(id,...inputs);
       compare(id,typeof actual==='number'?get(actual):actual,want);
     };
     {
       const path='/artifacts/prism-workspace-source.json',lib='/artifacts/prism-runtime-library.json';
       const args={action:'assemble_kernel_bundle',context:{source:path}};
       const message={jsonrpc:'2.0',method:'tools/call',id:0,params:{name:'prism_compile',arguments:args}};
       const invoke=(rpc,req={})=>get(run('workspaceCall',store({method:'POST',pathname:'/mcp',bodyText:JSON.stringify(rpc),...req})));
       compare('workspaceCall',invoke(message),{kind:'compile',args,id:0,effect:{op:'batch',ops:[{op:'fetch_cid',path},{op:'fetch_cid',path:lib},...(recordingInput?[{op:'fetch_cid',path:'/media/layers.mp3'}]:[])]}});
       compare('workspaceCall',invoke({...message,params:{name:'prism_workspace_draft',arguments:{action:'read'}}}),{kind:'draft',args:{action:'read'},id:0});
       compare('workspaceCall',invoke(message,{method:'GET'}),null);
       compare('workspaceCall',invoke(message,{pathname:'/mcp/'}),null);
       compare('workspaceCall',invoke({...message,method:'tools/list'}),null);
       compare('workspaceCall',invoke(message,{bodyText:'{'}),null);
       args.context.source='https://foreign.example';
       compare('workspaceCall',invoke(message),null);
       const detail={uploadCount:1,bundleBlake3:'b',bundleBytes:5,sourceBlake3:'s',releaseReady:false};
       for(const extra of [{bundle:{wasmBase64:'private'}},{uploads:[{bytes:'private'}]},{}]){
         const data={...detail,...extra};
         const r=get(run('workspaceReply',store('mcp'),store(data),0));
         assert.deepEqual(r.headers,{'cache-control':'no-store','content-type':'application/json'});
         assert.equal(r.status,200);
         compare('workspaceReply',JSON.parse(r.body),{id:'mcp',jsonrpc:'2.0',result:{structuredContent:data,content:[{type:'text',text:JSON.stringify(detail)}]}});
       }
       const fault=JSON.parse(get(run('workspaceReply',store(4),store({secret:1}),store('REFUSED'))).body);
       compare('workspaceReply',fault.result,{isError:true,structuredContent:{code:'REFUSED',generated:false},content:[{type:'text',text:'{"code":"REFUSED","generated":false}'}]});
       const root={graph:{identityKeys:source.graph.identityKeys},type:'prism.workspace.source.v2',parentRevision:'p',library:'l',version:'1.52.0'};
       const verify=(args,patch,want)=>check('workspaceCheck',[args,{...root,...patch},'s','l'],want);
       verify({context:{expectedSource:'s',source:path},targetVersion:'1.52.0'},{},{baseSource:'s',parentRevision:'p',libraryBlake3:'l',releaseReady:false});
       invalidRules(source,verify);
       verify({},{models:{'/proposals.json':[]}},'PRIVATE_DIRECTORY_IN_BUILD');
       verify({},{n:[{issuedCertificates:{}}]},'PRIVATE_DIRECTORY_IN_BUILD');
       verify({},{type:'v3'},'WORKSPACE_SOURCE_INVALID');
       verify({context:[]},{},'INVALID_CONTEXT');
       verify({context:{approve:true}},{},'UNSUPPORTED_WORKSPACE_FIELD');
       verify({context:{source:'other'}},{},'UNKNOWN_WORKSPACE_SOURCE');
       verify({},{library:'fake'},'RUNTIME_LIBRARY_MISMATCH');
       verify({context:{expectedSource:'old'}},{},'STALE_WORKSPACE');
       verify({targetVersion:'7'},{},'VERSION_MISMATCH');
     }
     {
       const id='F30c'.repeat(16),foreign='B'.repeat(128);
       const invoke=(name,...args)=>run(name,...args.map(store));
       for(const [uuid,want]of [[id,1],[foreign,1],[id.slice(1),0],[foreign+'1',0],[id+'!',0],['💡'.repeat(16),0]])
         compare('recordId',invoke('recordId',uuid),want);
       const q={action:'get_artifact',chunkIndex:0,path:'/edit.json',draftId:'d',recordUuid:id};
       check('recordRequest',[q],id);
       check('recordRequest',[{}],null);
       check('recordRequest',[{...q,action:'set_artifact'}],'RECORD_REQUIRES_ARTIFACT_LOOKUP');
       check('recordRequest',[{...q,path:['fake']}],'RECORD_REQUIRES_ARTIFACT_LOOKUP');
       check('recordRequest',[{...q,chunkIndex:1.5}],'EXPECTED_UNSIGNED_INTEGER');
       check('recordRequest',[{...q,recordUuid:'invalid'}],'BAD_DRAFT_RECORD');
       const req={method:'POST',url:'https://rekor.sigstore.dev/api/v1/index/retrieve'};
       for(const [ops,want] of [[[req],1],[[req,req],1],[[],0],[[req,{...req,method:'GET'}],0],[[{...req,url:req.url+'?key'}],0]])
          compare('recordBatch',invoke('recordBatch',{op:'batch',ops}),want);
       const original={results:[{status:200,bodyText:JSON.stringify([foreign,id,id])},{status:200,bodyText:JSON.stringify([foreign])},{status:500,bodyText:'["retry"]'},{status:200,bodyText:'{'}],tag:1};
       const before=structuredClone(original);
       compare('recordIndex',get(invoke('recordIndex',original,id)),{results:[{status:200,bodyText:JSON.stringify([id])},{status:200,bodyText:'[]'},...before.results.slice(2)],tag:1});
       assert.deepEqual(original,before);
       compare('recordIndex',get(invoke('recordIndex',{status:403},id)),{status:403});
       for(const [found,rekorUuid,want] of [[true,id,1],[true,foreign,0],[true,undefined,0],[false,foreign,1]]){
         const body=JSON.stringify({result:{structuredContent:{found,rekorUuid}}});
         compare('recordReply',invoke('recordReply',{op:'respond',body},id),want);
       }
     }
     {
       const row={count:2},source={a:[row,'abc']};
       const assignment=get(result('scalarTarget',source,['a',0,'count'],3));
       assert.equal(assignment.target,row);
       assert.equal(assignment.value,3);
       assert.equal(assignment.key,'count');
       assert.equal(row.count,2);
       cases++;
       check('scalarTarget',[source,['a',1],'Δ'],{target:source.a,key:'1',value:'Δ'});
       check('scalarTarget',[source,['a',0,'count'],false],'PROJECTION_SCALAR_TYPE');
       check('scalarTarget',[source,['a',0,'constructor'],1],'INVALID_PROJECTION_PATH');
       check('scalarTarget',[source,['a','0'],1],'INVALID_PROJECTION_PATH');
       check('scalarTarget',[source,['a',-1],1],'EXPECTED_UNSIGNED_INTEGER');
       check('scalarTarget',[source,['a',2],1],'INVALID_PROJECTION_PATH');
       check('scalarTarget',[source,[],1],'INVALID_PROJECTION_PATH');
       check('editBatch',[[{n:1}],[{n:2}]], [{n:1},{n:2}]);
       check('editBatch',[[{n:1}],null],[{n:1}]);
       check('editBatch',[Array(128).fill(1),[2]],'EDIT_LIMIT');
       check('editBatch',[[],Array(33).fill(1)],'EDIT_LIMIT');
       check('editBatch',[Array(129).fill(1),null],'HISTORY_LIMIT');
     }
     {
       const flags={inPrismRuntimeComplete:false,graphicalAuthoringOnly:false},rows=[{derive:'lexicon'},{derive:'projection',body:[]},{body:[]}];
       check('coverage',[flags,{},rows,{}],{modeledFunctions:1,importedOrMixed:2,inheritedHandlers:0,...flags});
       check('coverage',[flags,flags,rows,{}],'DUPLICATE_RUNTIME_CLAIM');
       check('coverage',[{...flags,graphicalAuthoringOnly:true},{},rows,{}],'UNSUPPORTED_RUNTIME_CLAIM');
       check('coverage',[{...flags,graphicalAuthoringOnly:true},{},[rows[0]],{event:'old'}],'UNSUPPORTED_RUNTIME_CLAIM');
       check('coverage',[flags,{},rows,[]],'INVALID_HANDLER_INVENTORY');
       check('coverage',[flags,{},[],{}],'ARRAY_REQUIRED');
       check('coverage',[{}, {},rows,{}],'RUNTIME_CLAIM_REQUIRED');
       const sealValue=obj=>'blake3:'+Buffer.from(blake3(Buffer.from(canonical(obj)))).toString('hex');
       const entries=[{z:1,alpha:['β']},{name:'check'}],table={ranks:[1],admissionKernelVersion:'7.9.0'};
       check('testnetPolicy',[entries,table,'k',{closureGates:['x']}],{definitions:sealValue(entries.map(sealValue)),cases:2,ruleTableKappa:'k',ranks:1,closureGates:['x'],kernelVersion:'7.9.0'});
       check('testnetPolicy',[entries,{},'k',{}],'ARRAY_REQUIRED');
     }
     {
       const {directory,issuer,interop}=source.runtime;
       const own=(...keys)=>Object.fromEntries(keys.filter(key=>source.runtime[key]).map(key=>[key,source.runtime[key]]));
       const template={edgeHost:['1','2','3','4']},policies={directory,issuer,interop,...(compactImage?{draftSigning:signingPolicy(source.runtime)}:{}),
         // The combined image reads three more models here.
         ...own('releaseSelection','edgeCalls','edgeEffectPolicy','edgeDispatch')};
       const extra=source.runtime.workspaceProtocol?edgeProtocol(source.runtime):'';
       if(extra){
         check('edgeHost',[template,policies],'INVALID_WORKSPACE_PROTOCOL');
         policies.workspaceProtocol=structuredClone(source.runtime.workspaceProtocol);
         policies.workspaceProtocol.channels.inbox.auth=false;
         check('edgeHost',[template,policies],'INVALID_WORKSPACE_PROTOCOL');
         policies.workspaceProtocol=source.runtime.workspaceProtocol;
         if(source.runtime.edgeDisplay?.running){
           policies.edgeDisplay={type:'unknown'};
           check('edgeHost',[template,policies],'INVALID_PUBLISHER_VIEW');
           policies.edgeDisplay=source.runtime.edgeDisplay;
         }
       }
       check('edgeHost',[template,policies],['1',JSON.stringify(directory),'2',JSON.stringify(issuer),'3',JSON.stringify(interop),extra+'4']);
       for(const [field,patch,failure]of [['directory',{binding:'OTHER'},'INVALID_DIRECTORY_POLICY'],
         ['issuer',{codeSeconds:91},'INVALID_ISSUER_POLICY'],['issuer',{publisher:'uor://bad'},'INVALID_ISSUER_POLICY'],
         ['interop',{namespace:'uor://bad'},'INVALID_INTEROP_POLICY']])
         check('edgeHost',[template,{...policies,[field]:{...policies[field],...patch}}],failure);
       if(compactImage){
         const signing=policies.draftSigning;
         for(const draftSigning of [undefined,...[{operation:'sign'},{destination:{...signing.destination,url:'https://example.test/'}},{extra:1},{maxBytes:65535},{maxBytes:98305},{maxBytes:'98304'}].map(patch=>({...signing,...patch}))])
           check('edgeHost',[template,{...policies,draftSigning}],'INVALID_DRAFT_SIGNING_POLICY');
       }
       const ui=source.models['/artifacts/console-ui-model.json'];
       const rowPorts=Object.fromEntries(Object.entries(ui.dynamicControls).map(([k,{event,consent,exclusive,steps}])=>[k,{event,consent,exclusive,allowed:steps}]));
       const token={field:'interactionGraph'},options={rowPorts,controller:[token,{field:'ui'}]};
       const controls=ui.dynamicControls;
       const text='function wireEvents() {\n  installInteractions('+JSON.stringify(ui.interactions)+', '+JSON.stringify(ui.interactionFlows)+');\n}\nconst rowControls='+JSON.stringify(controls)+';\n';
       for(const [key,args,want] of inputExamples(documents==='values'))check(key,args,want);
   for(const [key,args,want] of lexicalExamples())check(key,args,want);
   for(const [key,args,want] of pathExamples())check(key,args,want);
   for(const [key,args,want] of rangeExamples())check(key,args,want);
   for(const [key,args,want] of contextExamples())check(key,args,want);
   for(const [args,want] of cacheExamples(source))check('cacheParts',args,want);
       // Supply exactly the controller models present in this source.
       const programs=own('handoffReview','browserProbes','interactionRules','accountSetup','browsing','workspaceEditor','accountControl','signingJourney','journeyReadback');
       const guards=source.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION');
       if(guards?.unless.$all.some(c=>c.$equal?.[0]?.$blake3?.$canonical?.$get?.[0]?.$get?.[1]==='statementChecks')){
         check('controller',[options,{...programs,...ui},'Δ'],'BAD_CONTROLLER_PROJECTION');
         check('controller',[options,{...programs,...ui,statementChecks:{policy:{}}},'Δ'],'BAD_CONTROLLER_PROJECTION');
         programs.statementChecks={policy:source.graph.authoring.releasePolicy};
       }
       check('controller',[options,{...programs,...ui},'Δ'],[text,'Δ']);
       if(programs.journeyReadback){
         const {journeyReadback,...missing}=programs;
         check('controller',[options,{...missing,...ui},'Δ'],'BAD_CONTROLLER_PROJECTION');
         check('controller',[options,{...programs,...ui,journeyReadback:{...journeyReadback,shapes:{}}},'Δ'],'BAD_CONTROLLER_PROJECTION');
       }
       check('controller',[{...options,controller:[token,token]},{...programs,...ui},'Δ'],'BAD_CONTROLLER_PROJECTION');
       check('controller',[{...options,controller:[]},{...programs,...ui},'Δ'],'MISSING_INTERACTION_GRAPH');
       check('controller',[options,{...programs,dynamicControls:{}},'Δ'],'INCOMPLETE_ROW_BINDINGS');
       for(const [patch,message] of [[{consent:!controls.submit.consent},'INVALID_ROW_BINDING'],[{steps:[]},'INCOMPLETE_ROW_EFFECTS'],
         [{steps:controls.submit.steps.map(()=>'unlisted')},'INVALID_ROW_EFFECT']])
         check('controller',[options,{...programs,dynamicControls:{...controls,submit:{...controls.submit,...patch}}},'Δ'],message);
     }
     {
       for(const [args,want] of layoutExamples())check('projectionBindings',args,want);
       const ports={imports:[[],[],[]],functions:[{derive:'projection',service:'compare',kinds:'vv',action:'test'}, {},
         {derive:'projection',service:'lookup',kinds:'vvv',action:'return'}]};
       const names={lookup:{},compare:{}};
       check('projectionBindings',[ports,names],{compare:[3,2,true,false,false],lookup:[5,3,false,false,false]});
       check('projectionBindings',[ports,{...names,extra:{}}],'RUNTIME_SERVICE_COUNT');
       check('projectionBindings',[ports,{lookup:{},ghost:{}}],'INVALID_SERVICE_BINDING');
       check('projectionBindings',[{...ports,functions:[ports.functions[0],ports.functions[0]]},names],'INVALID_SERVICE_BINDING');
       const contracts=source.runtime.services['compiler.spanCatalog'].output.$data;
       const registry=Object.keys(source.runtime.spans).sort();
       const funcs=[{derive:'lexicon',relation:'zz'},...registry.map(name=>({derive:'span',name}))];
       const bind=functions=>[{functions,imports:ports.imports},source.runtime.spans,contracts];
       const linked=Object.fromEntries(['zz',...registry].map((key,index)=>[key,index+3]));
       check('spanBindings',bind(funcs),linked);
       check('spanBindings',bind(funcs.slice(0,-1)),'INCOMPLETE_SPANS');
       check('spanBindings',bind([...funcs,funcs[1]]),'DUPLICATE_SPAN_SYMBOL');
       for(const key of registry){
         const rules=source.runtime.spans;
         check('spanRule',[rules,contracts,key],rules[key]);
         check('spanRule',[{[key]:{unexpected:1}},contracts,key],contracts[key].diagnostic);
       }
       check('spanRule',[{caseFold:{map:'fold',maxBytes:0}},contracts,'caseFold'],'INVALID_SPAN_CAPACITY');
       check('spanRule',[{},contracts,'absent'],'INVALID_SPAN');
       const models=source.models,flowPath='/artifacts/flow-control-model.json',flow=models[flowPath];
       const events=models['/mcp-manifest.json'].tools.find(row=>row.name==='prism_flow_run').inputSchema.properties.event.properties.type.enum;
       const test=(patch,want)=>check('flowBindings',[{...models,[flowPath]:{...flow,...patch}},source.runtime.services],want);
       test({},events);
       test({transitions:[]},'MISSING_FLOW_TRANSITIONS');
       test({transitions:[...flow.transitions,flow.transitions[0]]},'DUPLICATE_FLOW_TRANSITION');
       test({transitions:flow.transitions.slice(0,1)},'UNBOUND_FLOW_EVENT');
       test({terminalStates:['no-such-state']},'INVALID_FLOW_ALPHABET');
       test({transitions:[{...flow.transitions[0],guard:'unknown'}]},'INVALID_FLOW_TRANSITION');
     }
     {
       const catalog=get(run('intrinsicCatalog',store({})));
       const auditProfile=['audit','plan','linked','values'].includes(documents),workspace=auditProfile||documents==='workspace',publication=workspace||documents==='publication';
       assertPlanCatalog(catalog,auditProfile?'audit':documents,['plan','linked','values'].includes(documents),['linked','values'].includes(documents));
       const definitions={
        keys:['json_keys'],present:['json_type','nonzero','json_from_bool'],integer:['json_to_i32','json_from_i32'],length:['val_len','json_from_i32'],
        not:['json_to_i32','isZero','json_from_bool'],json:['json_stringify',false],canonical:['json_stringify',true],blake3:['blake3_hex'],
        sha256:['text.digest'],byteLengthText:['value.utf8','val_len','text.decimal'],url64:['b64_encode',true],
        base64Text:['b64_decode',false,true],base64Bytes:['b64_decode',false,false],base64urlBytes:['b64_decode',true,false],
        base64Json:['b64_decode',false,true,'json_parse'],base64urlJson:['b64_decode',true,true,'json_parse'],
        join:['str_concat'],get:['json_get'],path:['json_get_path'],contains:['str_contains','json_from_bool'],
        equal:['val_eq','json_from_bool'],prefix:['str_starts_with','json_from_bool']
       };
       const expected=Object.fromEntries(Object.entries(definitions).map(([k,[port,...xs]])=>['$'+k,{
         port,options:xs.filter(i=>typeof i==='boolean'),convert:xs.filter(i=>typeof i==='string'),
         form:['get','join'].includes(k)?'fold':['path','equal','prefix','contains'].includes(k)?'binary':'unary'}]));
       const scopes={"$encode64": ["release.prepare", "admission.stage", "draft.seal", "draft.open", "namespace.prepare", "mcp.compiler", "draft.artifact", "emission.stage", "compiler.handoff", "draft.entry", "statement.signingBytes", "account.statement", "kernel.statement", "statement.envelope", "ledger.intoto", "ledger.statement", "release.envelopeHashes", "app.compile", "media.render"], "$parseJson": ["admission.readVerdict", "stage.document", "protocol.replay", "standards.audit", "standards.report", "graphql.accountWrite", "graphql.publish", "draft.artifact", "mcp.dispatch", "mcp.execute", "edge.response", "compiler.recordIndex", "compiler.recordReply", "compiler.workspaceCall", "compiler.editDecision", "edge.resume", "edge.discovery", "graphql.releasePage", "release.nextMinor", "release.candidateProof", "ledger.observations", "identity.anonymous", "request.route"], "$decodeText": ["artifact.range"]};
       scopes.$parseJson.push('compiler.generate');
       scopes.$encode64.push('compiler.publish','compiler.part');
       if(publication)scopes.$encode64.push('compiler.publishMedia');
       for(const [op,port,options] of [['$decodeText','b64_decode',[false,true]],['$encode64','b64_encode',[false]],['$parseJson','json_parse',[]]])
         expected[op]={form:'unary',port,options,convert:[],services:scopes[op]};
       for(const [op,port,prepare]of [['$item','json_at',{1:'json_to_i32'}],['$append','json_push',{0:'json_clone'}],['$without','json_del',{0:'json_clone'}]])
         expected[op]={form:'binary',port,options:[],convert:[],prepare};
       for(const [op,combine] of Object.entries({$greater:'greater',$atLeast:'atLeast',$sum:'addition',$all:'conjunction',$any:'disjunction'})){
         const form=op==='$all'||op==='$any'?'fold':'binary';
         expected[op]={form,combine,each:'json_to_i32',convert:[op==='$sum'?'json_from_i32':'json_from_bool']};
       }
       // The independent printer in services.mjs rebuilds each use from
       // operation semantics. Bind the full declarative plans separately.
       const plans=Object.fromEntries(Object.entries(catalog.operators).filter(([,v])=>['plan','relation','field','adapter'].includes(v.form)));
       assert.deepEqual(plans.$update.services,['workspace.apply','compiler.configure','compiler.lower','compiler.inspect','compiler.publish','compiler.editOne','compiler.machineProgram','compiler.vectorPrograms','compiler.part','compiler.servicePrograms','compiler.compileService','compiler.planeProgram','compiler.planeInstruction','compiler.lexicon','compiler.spanPrograms','compiler.vocabulary','compiler.bytePredicate','compiler.portableTables','compiler.grammar','compiler.emitAction','compiler.words','compiler.actionInstruction','compiler.emitProgram','compiler.programStep','compiler.sample','compiler.mediaProgram','compiler.guestProgram','compiler.guestOperator','compiler.installProjection',...(documents?['compiler.discoveryDocuments','compiler.manifestDocuments','compiler.assetDocuments']:[]),...(publication?['compiler.publishMedia']:[]),...(workspace?['compiler.resolveSubjects']:[])]);
       assert.deepEqual(plans.$blocks.services,['compiler.chunks','emission.stage','compiler.handoff','compiler.part']);
       assert.equal(createHash('sha256').update(canonical(plans)).digest('hex'),documents==='values'?linkedPins.valuesPlans:documents==='linked'?linkedPins.plans:documents==='plan'?pins.plans:auditProfile?'8f698bdf1c629bc34f87b0b409954b82187fe26397c99c92e4c815150415d7c4':workspace?'d537277c2f31f3238be45add0aae9a0a1904a69ad7faf970ccf833803870d03f':publication?'599662fccca9b0b1ac3771ce5b228517cc970810246d8ab685c5f7e6a78ca050':documents?'39332498ab85b3f3d7ae5880dc0e7767d97078f2c62178c839877f736f1a49cf':'51c525d33cbc3618581a1cc00b001e6963cf8461362431189202e036d3b7c6f4');
       Object.assign(expected,structuredClone(plans));
       compare('intrinsicCatalog',catalog.operators,expected);
       const types=[[['i32','i32'],['i32']],[['i32'],['i32']]];
       const specs={json_get:{origin:'host',signature:types[0]},'value.utf8':{origin:'model',signature:types[1]}};
       const kernel={imports:[['json_get',0],['other',0]],functions:[{derive:'projection',service:'value.utf8',type:1}],types};
       check('intrinsicBindings',[kernel,specs],{json_get:0,'value.utf8':2});
       check('intrinsicBindings',[{...kernel,types:types.toReversed()},specs],'INVALID_INTRINSIC_SIGNATURE');
       check('intrinsicBindings',[{...kernel,imports:[['json_get',0],['json_get',0]]},specs],'INVALID_INTRINSIC_BINDING');
       check('intrinsicBindings',[{...kernel,functions:[]},specs],'INVALID_INTRINSIC_BINDING');
       check('intrinsicBindings',[{...kernel,imports:[]},specs],'INVALID_INTRINSIC_BINDING');
       catalog.operators.$get.port='other';
       compare('intrinsicCatalog',get(run('intrinsicCatalog',store({}))).operators,expected);
     }
     {
       const ui=source.models['/artifacts/console-ui-model.json'];
       const flatten=xs=>xs.flatMap(node=>typeof node==='object'?[{node},...flatten(node.children??[])]:[]);
       const observed=get(run('elements',store(ui.document),store(0)));
       const expected=flatten(ui.document);
       assert.equal(observed.length,expected.length);
       assert.ok(expected.every(({node},i)=>observed[i].node===node));
       compare('elements',get(run('elements',store([]),store(41))),[{error:'DOCUMENT_DEPTH'}]);
       compare('elements',get(run('elements',store([{}]),store(40))),[{node:{}}]);
       const nested=(depth,steps)=>depth?[{effect:'branch',yes:[],no:nested(depth-1,steps)}]:steps;
       for(const [rows,want]of [[nested(12,[{effect:'focus'}]),'OK'],[nested(13,[]),'FLOW_LIMIT'],
         [nested(3,[{effect:'invoke',service:'unknown',args:[]}]),'UNKNOWN_FLOW_SERVICE'],
         [nested(4,[{effect:'runJS'}]),'UNKNOWN_FLOW_EFFECT'],[nested(2,[{effect:'invoke',service:'workspace.edit'}]),'ARRAY_REQUIRED']])
         compare('effects',get(run('effects',store(rows),store(0))),want);
       check('interactions',[ui],ui.interactions);
       check('interactions',[{...ui,document:[]}],'UNKNOWN_EVENT_TARGET');
       check('interactions',[{...ui,interactions:[...ui.interactions,ui.interactions[0]]}],'DUPLICATE_INTERACTION');
       check('interactions',[{...ui,interactions:[]}],'BAD_INTERACTION_GRAPH');
       check('interactions',[{...ui,interactionFlows:{...ui.interactionFlows,orphan:{steps:[],onFailure:[]}}}],'UNUSED_FLOW');
     }
     {
       const ui=source.models['/artifacts/console-ui-model.json'];
       const styles=ui.stylesheet,palette=ui.designTokens.color;
       const css=rows=>rows.map(r=>{
         if(r.selector)return r.selector+' {\n'+css(r.items)+'}\n';
         const ref=/^token-([^-]+)-(.+)$/.exec(r.value);
         const value=ref?palette[ref[1]][ref[2]].$value:r.value;
         return r.property+': '+value+(r.important?' !important':'')+';\n';
       }).join('');
       compare('styleParts',get(run('styleParts',store(styles),store(palette),store(0))).join(''),css(styles));
       const title='Δ & <x> "a" '+String.fromCharCode(39),fields={ui:'stamp',title};
       const parts=get(run('documentParts',store([{element:'p',children:['@@title@@']}]),store({}),store(fields),store(0)));
       compare('documentParts',parts.join(''),'<p>Δ &amp; &lt;x&gt; &quot;a&quot; &#39;</p>');
       const fail=(document,code)=>check('viewParts',['document',{document},fields],code);
       fail([{element:'p',attributes:{title:12},children:[]}],'MISSING_TEXT');
       fail([{element:'p',children:[],control:'x'}],'CONTROL_ID_MISMATCH');
       fail([{element:'p',children:[],control:'x',attributes:{id:'x'}}],'MISSING_CONTROL_BINDING');
       fail([{element:'section',children:[],readerOptions:true}],'INVALID_READER_SELECTOR');
       fail([{element:'section',children:[],runtimeOptions:true}],'INVALID_RUNTIME_SELECTOR');
       fail([{element:'section',children:[],machineOptions:true}],'INVALID_MACHINE_SELECTOR');
       const deep=Array.from({length:41}).reduce(a=>[{element:'span',children:a}],[]);
       fail(deep,'DOCUMENT_DEPTH');
       check('viewParts',['stylesheet',{stylesheet:[{property:'color',value:'token-hidden-key'}]},fields],'MISSING_TOKEN');
       check('viewParts',['document',{document:[{element:'script',configuration:true}],configuration:{releaseMeta:{},key:'</script>'}},fields],'UNSAFE_EMBEDDED_CONFIG');
     }
     const docs=source.models,profile='/artifacts/agent-operating-context.json';
     const snap='/mcp-snapshot.json',catalog='/artifacts/standards-catalog.json',manifest='/mcp-manifest.json';
     const summaries=docs[snap].prismSummaries;
     const expected={prismCount:summaries.length,allPrismsInSpec:summaries.every(x=>x.inSpec),
       prisms:Object.fromEntries(summaries.map(x=>[x.prism,x]))};
     check('prismIndex',[source],expected);
     const context={...docs[profile],machineJourneys:docs[manifest].machineJourneys,workspaceGraph:source.graph,
       specVersion:source.version,admissionKernelVersion:docs['/artifacts/edge-kernel-manifest.json'].admissionKernelVersion};
     delete context.kappa;
     check('agentContext',[source],context);
     check('agentContext',[{models:{...docs,[manifest]:{machineJourneys:[]}}}],'INVALID_AGENT_CONTEXT');
     const fields=source.runtime.resources.fields;
     const contracts=docs['/artifacts/console-ui-model.json'].builtInPrisms.map(row=>{
       const doc={type:'prism.contract.v1'};
       for(const field of fields)doc[field]=row[field];
       if(row.uri===source.runtime.resources.identity.contract)doc.identity=source.runtime.resources.identity;
       return {...doc,kappa:'blake3:'+Buffer.from(blake3(Buffer.from(canonical(doc)))).toString('hex')};
     });
     check('resourceContracts',[source],contracts);
     if(documents==='values'){
       const {workspaceGraph,...profileData}=context;
       if(parts){
         const {authoring,...shape}=workspaceGraph;
         for(const [key,part] of [['workspaceShape',shape],['workspaceAuthoring',authoring]]){
           check('modelInput',[source,'resource.resolve',key],{kind:'document',value:JSON.stringify(part)});
           check('modelInput',[source,'app.compile',key],'UNKNOWN_PROJECTION_MODEL');
         }
       }
       for(const [service,name,value] of [['resource.resolve','operatingContext',parts?profileData:context],['resource.resolve','publicContracts',contracts],['app.compile','appExports',guestExports(source.runtime.services)]])
         check('modelInput',[source,service,name],{kind:'document',value:JSON.stringify(value)});
     }
     const withFields=fields=>({models:docs,runtime:{resources:{...source.runtime.resources,fields}}});
     check('resourceContracts',[withFields([...fields,'uri'])],'INVALID_RESOURCE_FIELD');
     check('resourceContracts',[withFields(fields.filter(field=>field!=='uri'))],'MISSING_RESOURCE_FIELD');
     const exported={imports:['a','b'],exports:[['chosen',0,3],['import',0,1],['table',1,2],['invalid',0,4]],functions:[{id:0},{id:1}]};
     check('exportByName',[exported,'chosen'],{id:1});
     for(const absent of ['import','table','invalid','missing'])check('exportByName',[exported,absent],'MISSING_MODEL_EXPORT');
     const facets=docs[manifest].graphqlSchema.mandatoryFacets;
     assert.equal(facets.length,12);
     for(const [bit,facet] of facets.entries()){
       const edited={models:structuredClone({[snap]:docs[snap],[manifest]:docs[manifest],[catalog]:docs[catalog],
         '/simd-lowering-manifest.json':docs['/simd-lowering-manifest.json'],[profile]:docs[profile]}),version:source.version};
       const row=edited.models[snap].prismSummaries[0];
       // A reduced-inventory fork can already disclose an incomplete row.
       // Construct the false claim explicitly on the isolated negative example.
       Object.assign(row,{complete:true,inSpec:true,facetBitmask:4095});
       delete edited.models[catalog].prisms[0].facets[facet];
       check('prismIndex',[edited],'INCONSISTENT_PRISM_SUMMARY');
       Object.assign(row,{complete:false,inSpec:false,facetBitmask:4095^(1<<bit)});
       check('prismIndex',[edited],{...expected,allPrismsInSpec:false,prisms:{...expected.prisms,[row.prism]:row}});
     }
   }
   // Interpret the graph directly without using the kernel's transition export.
   {
     const graph=source.models['/artifacts/console-ui-model.json'].builtInPrisms;
     const registry={},predictions=[];
     const invoke=(name,...args)=>{
       const raw=result(name,...args);
       return typeof raw==='number'?get(raw):raw;
     };
     for(const [slot,{prism,facets:{uml}}] of graph.entries()){
       const events=Array.from(new Set(uml.transitions.map(t=>t.event)));
       registry[prism]={uml,events,offset:slot*256};
       const targets=new Map(uml.transitions.map(t=>[JSON.stringify([t.from,t.event]),t.to]));
       for(const state of uml.states)for(const event of events){
         const nextState=targets.get(JSON.stringify([state,event]));
         const input={prism,state,event},receipt={trace:predictions.length};
         const expected=nextState===undefined?-1:slot*256+uml.states.indexOf(nextState);
         predictions.push({...input,expected,observed:expected,pass:true});
         compare('runMachine',invoke('runMachine',input,registry,receipt),expected<0?
           'TRANSITION_UNAVAILABLE':{trace:predictions.length-1,...input,nextState,executedBy:'workspace_transition'});
       }
     }
     if(!machineAuthoring)assert.equal(predictions.length,81);
     const review={verified:false,suite:'builtInPrisms.uml',total:predictions.length,failed:0,transitionsPassed:true,cases:predictions};
     compare('testMachines',invoke('testMachines',registry,{verified:false}),review);
     const altered=structuredClone(registry);
     const shell=altered['prism-shell'],edge=shell.uml.transitions[0];
     const alternate=shell.uml.states.find(state=>state!==edge.to);
     assert.ok(alternate);
     edge.to=alternate;
     const substituted=predictions.map(row=>row.prism==='prism-shell'&&row.state===edge.from&&row.event===edge.event?
       {...row,expected:shell.offset+shell.uml.states.indexOf(alternate),pass:false}:row);
     assert.equal(substituted.filter(row=>!row.pass).length,1);
     compare('testMachines',invoke('testMachines',altered,{verified:false}),{...review,failed:1,transitionsPassed:false,cases:substituted});
     compare('runMachine',invoke('runMachine',{prism:'prism-shell',event:'bad'},registry,{}),'UNKNOWN_EVENT');
     compare('runMachine',invoke('runMachine',{prism:'missing'},registry,{}),'UNKNOWN_PRISM');
     compare('testMachines',invoke('testMachines',{'bad':{uml:{states:[],transitions:[]},events:[]}},{}),'INVALID_TESTNET_SIZE');
   }
   {
     // Build a reference plan by counting complete Unicode scalars. The
     // compiler takes byte slices and backs up to a valid boundary instead.
     const policy=source.graph.handoff;
     const operations=[{op:'upsert_concern',prism:'console-ui',payload:{id:'probe'}}];
     const context={view:'handoff',operations,summary:'Independent review'};
     const report={checkpoint:{operations:[{op:'setTitle',value:'Review'}],parentRevision:'stable',baseSource:'parent',resultSource:'edited'},parentRevision:'stable',baseSource:'parent',
       sourceBlake3:'edited',bundleBlake3:'candidate',libraryBlake3:'library',checkpointBlake3:'change',reviewSubjectBlake3:'review',
       kernel:{sha256:'kernel',ruleTableKappa:'rules'},releaseReady:false};
     const hash=text=>Buffer.from(blake3(Buffer.from(text))).toString('hex');
     const digest=text=>'blake3:'+hash(text);
     const catalog='/artifacts/standards-catalog.json';
     for(const body of ['abc','💠','Δ'.repeat(1024)]){
       const outputs={[catalog]:digest(body),'/raw':digest(Buffer.from([1,2,3]))};
       compare('outputs',get(run('outputs',store({'/raw':{bodyBase64:'AQID'},[catalog]:{bodyText:body}}))),outputs);
       const model={version:source.version,graph:{handoff:policy}};
       const details={...report,outputs,app:{modelKappa:'ui'},machineComponent:{blake3:'module'}};
       compare('reviewSubject',get(run('reviewSubject',store(model),store(details))),{
         type:'prism.release.subject.v1',parentRevision:'stable',sourceBlake3:'edited',bundleBlake3:'candidate',
         publisher:'uor://uor.foundation',target:'uor://uor/containers',version:source.version,libraryBlake3:'library',
         kernelSha256:'kernel',ruleTableKappa:'rules',modelKappa:'ui',componentBlake3:'module',catalogBlake3:digest(body),
         evidence:policy.evidence,outputsBlake3:digest(canonical(outputs))});
     }
     const idFor=({type,target,publisher})=>({type,target,publisher,...Object.fromEntries(
       ['parentRevision','baseSource','sourceBlake3','bundleBlake3','libraryBlake3','checkpointBlake3','reviewSubjectBlake3'].map(k=>[k,report[k]])),
       operations,summary:context.summary,targetVersion:source.version,kernelSha256:report.kernel.sha256,ruleTableKappa:report.kernel.ruleTableKappa});
     for(const [fields,edited,want] of [[{},1,true],[{},0,'REVISION_REQUIRED'],[{operations:[]},1,'INVALID_HANDOFF_OPERATIONS'],
         [{summary:'x\u007fy'},1,'INVALID_HANDOFF_SUMMARY'],[{summary:'\n'},1,'INVALID_HANDOFF_SUMMARY'],
         [{index:0,includeUploads:false},1,'INVALID_HANDOFF_RANGE'],
         [{operations:[{op:'record_otel_signal',payload:{prism:'testnet'}}]},1,'VERIFIER_OWNED_TELEMETRY']]){
       run('handoffPolicy',out,store({...context,...fields}),edited);
       compare('handoffPolicy',read()?message():get(read(out+4)),want);
     }
     for(const width of [1024,1025,38500]){
       const root={graph:{authoring:source.graph.authoring,handoff:{...policy,chunkBytes:width}},version:source.version};
       const assets={'/manager-app.js':{bodyText:'//'+ 'a'.repeat(width-3)+'🪐'.repeat(3)+'ñ'.repeat(width),contentType:'application/javascript'},
         '/artifacts/console-ui-model.json':{bodyText:JSON.stringify({label:'漢'.repeat(width)}),contentType:'application/json'}};
       for(const {role,path} of policy.files){
         if(role==='generated'){
           assets[path]={bodyText:'Review fixture · '+path,contentType:'text/plain'};
         }
       }
       const binding=idFor(policy),draftId='release-'+hash(canonical(binding)),uploads=[];
       const make=(action,body)=>({name:'prism_workspace_draft',arguments:{action,draftId,visibility:'private',...body}});
       const artifactManifest=policy.files.map(({path,role})=>{
         const {bodyText,contentType}=role==='revision'?{bodyText:canonical(report.checkpoint),contentType:'application/json'}:assets[path];
         const strings=[];let block='',size=0;
         for(const scalar of bodyText){
           const bytes=Buffer.byteLength(scalar);
           if(size+bytes>width){strings.push(block);size=0;block='';}
           block+=scalar;size+=bytes;
         }
         strings.push(block);
         const chunkCount=strings.length;
         const chunks=strings.map((s,chunkIndex)=>{
           uploads.push(make('put_artifact',{path,contentType,chunkIndex,chunkCount,contentBase64:Buffer.from(s).toString('base64')}));
           return {chunkIndex,rawBytes:Buffer.byteLength(s),blake3:digest(s)};
         });
         return {path,contentType,rawBytes:Buffer.byteLength(bodyText),blake3:digest(bodyText),chunkCount,chunks};
       });
       const finish=make('put',{operations,summary:binding.summary,targetVersion:binding.targetVersion,kind:binding.type,
         bundleRebuild:true,releaseKappa:binding.bundleBlake3,candidateRevision:binding.sourceBlake3,expectedRevision:binding.parentRevision,artifactManifest});
       const n=uploads.length;
       for(const [option,selected] of [[{},[]],[{includeUploads:true},uploads],[{index:0},[uploads[0]]],[{index:n-1},[uploads.at(-1)]],[{index:n},null]]){
         const value=result('handoff',root,{...context,...option},report,assets);
         compare('handoff',typeof value==='number'?get(value):value,selected?{...report,binding,finish,uploads:selected,uploadCount:n,...(records?{uploadRecords:expectedRecords(root.graph.authoring.contracts,finish.arguments,selected)}:{})}:'UNKNOWN_PART');
         assert.ok(!Object.hasOwn(report,'uploads'));
       }
     }
   }
   {
     const graph=source.graph,model=source.models;
     const options=graph.contextSchema.properties.edits.items.allOf.find(row=>row.if.properties.op.const==='setReaderLimit').then.oneOf;
     const value=(name,...args)=>{
       const raw=result(name,...args);
       return typeof raw==='number'?get(raw):raw;
     };
     compare('readerLimits',value('readerLimits',source),options);
     const decide=(op,valueArg,fields={})=>value('editDecision',source,{op,value:valueArg,...fields});
     const rule=(fields,owner,key)=>{
       const plan=decide(fields.op,fields.value,fields);
       assert.equal(plan.target,owner,'Edit must reference the original target in the isolated working copy');
       compare('editDecision',[plan.key,plan.value],[key,fields.value]);
     };
     rule({op:'setTitle',value:'New'},source,'title');
     rule({op:'setPartBytes',value:2048},graph.transport,'partBytes');
     rule({op:'setClientName',value:'Console'},model['/artifacts/oauth-protocol-model.json'].selfClientMetadata,'client_name');
     const ui=model['/artifacts/console-ui-model.json'];
     const event=ui.interactions.find(row=>row.target==='home-open-explorer-btn'&&row.operation==='navigate');
     rule({op:'setRoute',control:event.target,value:'settings'},event.parameters,'route');
     const diagram=ui.builtInPrisms.find(row=>row.prism==='prism-compiler').facets.uml;
     const edge=diagram.transitions[0];
     rule({op:'setTransition',prism:'prism-compiler',from:edge.from,event:edge.event,value:diagram.states[0]},edge,'to');
     for(const field of graph.contextSchema.properties.edits.items.properties.field.enum)
       rule({op:'setFlowPolicy',field,value:field==='deadlineBudgetMs'?1000:1},model['/artifacts/flow-control-model.json'].backpressurePolicy,field);
     for(const spec of options){
       const setting=spec.properties.setting.const,[name,key]=setting.split('.');
       rule({op:'setReaderLimit',setting,value:spec.properties.value.minimum},source.runtime.spans[name],key);
     }
     const scalar=decide('setProjection',0,{service:'http.json',path:['status']});
     assert.equal(scalar.target,source.runtime.services['http.json'].output);
     compare('editDecision',[scalar.mode,scalar.key,scalar.value],['scalar',['status'],0]);
     const label=decide('setControlLabel','Text',{control:'comp-run-btn'});
     const button=nodes=>nodes.flatMap(n=>n?.element?[n,...button(n.children??[])]:[]);
     assert.equal(label.target,button(ui.document).find(n=>n.control==='comp-run-btn'));
     compare('editDecision',[label.mode,label.key,label.value],[undefined,'children',['Text']]);
     for(const [fields,code] of [[{op:'setTitle',value:'<script>'},'INVALID_EDIT_TEXT'],
       [{op:'setFlowPolicy',value:1,field:'deadlineBudgetMs'},'INVALID_FLOW_POLICY_VALUE'],
       [{op:'setProjection',service:'constructor',value:true},'UNKNOWN_RUNTIME_SERVICE'],
       [{op:'setPartBytes',value:'2048'},'EXPECTED_UNSIGNED_INTEGER'],
       [{op:'setTransition',prism:'prism-compiler',from:edge.from,event:'other',value:edge.to},'UNKNOWN_TRANSITION']])
       compare('editDecision',value('editDecision',source,fields),code);
     const root={title:'Updated',parentRevision:source.parentRevision},base='pin',chain=[{op:'setTitle',value:root.title}];
     const report=value('checkpoint',root,base,chain,{releaseReady:false});
     const digest=bytes=>'blake3:'+Buffer.from(blake3(Buffer.from(bytes))).toString('hex');
     const checkpoint={type:'prism.workspace.edit.v1',parentRevision:root.parentRevision,baseSource:base,operations:chain,
       resultSource:digest(JSON.stringify(root))};
     compare('checkpoint',report.checkpoint,checkpoint);
     compare('checkpoint',report.checkpointBlake3,digest(canonical(checkpoint)));
     assert.equal(report.releaseReady,false);
     assert.equal(report.save.arguments.contentText,canonical(checkpoint));
     assert.equal(report.save.arguments.visibility,'private');
     assert.equal(report.restore.arguments.draftId,report.save.arguments.draftId);
     const ctx={checkpoint,expectedSource:base,checkpointBlake3:report.checkpointBlake3};
     compare('history',value('history',root,ctx,base),chain);
     compare('history',value('history',{...root,parentRevision:'changed'},ctx,base),'CHECKPOINT_MISMATCH');
     compare('history',value('history',root,{...ctx,checkpoint:{...checkpoint,operations:[]}},base),'CHECKPOINT_MISMATCH');
   }
   for(let byte=0;byte<128;byte++)
     compare('spanCharacter',result('spanCharacter',String.fromCharCode(byte)),byte);
   for(const invalid of ['','\r\n','é','💠',null,0,['0']])
     compare('spanCharacter',result('spanCharacter',invalid),'INVALID_SPAN_BYTE');
   const mapping={lower:8,upper:2,dash:32,decimal:1};
   for(const [items,expected]of [[['lower'],8],[['dash','lower','decimal'],41],[['upper','lower','dash','decimal'],43],
     [['decimal','decimal'],'DUPLICATE_BYTE_CLASS'],[[],'EMPTY_IDENTIFIER_CLASSES'],[['other'],'EXPECTED_UNSIGNED_INTEGER']])
     compare('classMask',result('classMask',mapping,items),expected);
   const ranges=source.runtime.services['compiler.spanCatalog'].output.$data;
   const accepts=(name,entry)=>run('spanLimits',store(entry),store(ranges[name].intervals));
   for(const [name,entry,valid]of [
     ['ownerHandle',{capacity:32,maximum:32},1],['ownerHandle',{capacity:31,maximum:32},0],
     ['ownerHandle',{capacity:512,maximum:33},0],['portableModule',{maxNesting:1,maxLocals:1},1],
     ['portableModule',{maxNesting:4096,maxLocals:32768},1],['portableModule',{maxNesting:4096,maxLocals:32769},0],
     ['pageLimit',{digits:9,capacity:262144},1],['pageLimit',{digits:9,capacity:262145},0],
     ['caseFold',{maxBytes:0},0],['caseFold',{maxBytes:4096},1],['caseFold',{maxBytes:1.5},0],
     ['caseFold',{maxBytes:4294967297},0],['caseFold',{maxBytes:'1'},0]])
     compare('spanLimits',accepts(name,entry),valid);
   const error='EXPECTED_UNSIGNED_INTEGER';
   for(const [value,expected] of [[0,0],[3,3],[2147483647,2147483647],[-2,error],[2147483648,error],[2.5,error],['3',error],[null,error]]){
     run('unsigned',out,store(value));compare('unsigned',read()?message():read(out+4),expected);
   }
   for(const value of [[],['x',{}],null,1,'text',{}]){
     run('array',out,store({entries:value}),...bytes('entries'));
     compare('array',read()?message():get(read(out+4)),Array.isArray(value)?value:'ARRAY_REQUIRED');
   }
   for(const key of ['row','row.name','bound','__proto__','']){
     const names={bound:1},bad=run('bindRow',store(names),store(key),3,118);
     compare('bindRow',[names,bad&&decode(bad,21).toString()],key.startsWith('row')?
       [{bound:1,[key]:[3,118]},0]:[{bound:1},'DUPLICATE_ROW_BINDING']);
   }
   for(const [name,limit,absent,overflow] of [['assemblyText',1048576,'SOURCE_TEXT_REQUIRED','SOURCE_LIMIT'],
       ['workspaceText',8388608,'MISSING_TEXT','WORKSPACE_SIZE_LIMIT']]){
     for(const value of ['中\0界',false,'','α'.repeat(limit/2-1),'a'.repeat(limit)]){
       run(name,out,store(value));
       const actual=read()?[1,message(out+4)]:[0,read(out+8),message(out+4)===value];
       compare(name,actual,typeof value!=='string'?[1,absent]:value.length===limit?[1,overflow]:[0,Buffer.byteLength(value),true]);
     }
   }
   for(const action of ['put','get_artifact']){
     const request=get(run('privateRequest',store(action),store('probe')));
     compare('privateRequest',request,{name:'prism_workspace_draft',arguments:{action,draftId:'probe',visibility:'private'}});
   }
   for(const path of ['/index.html','/proposals.json','/occupied']){
     for(const name of ['asset','document']){
       const assets={'/occupied':{}},isDoc=name==='document';
       run(name,out,store(assets),...isDoc?[...bytes(path),store({x:1})]:[store(path),store('text/html'),store('hello')]);
       const wanted={'/occupied':{}};
       if(path==='/index.html')wanted[path]=isDoc?{contentType:'application/json',bodyText:'{"x":1}'}:{contentType:'text/html',bodyText:'hello'};
       compare(name,[read()?message():null,assets],[path==='/occupied'?'INVALID_OR_DUPLICATE_TARGET':path==='/proposals.json'?'PRIVATE_DIRECTORY_IN_BUILD':null,wanted]);
     }
   }
   const base={data:[]};
   run('segment',store(base),2097152,store('bytes'));
   compare('segment',base,{data:[[2097152,'bytes']]});
   for(const [a,b,index,next] of [[0,4,1,2],[2,4,3,4],[0,1,null,1],[4,4,null,4],[3,1,null,3]]){
     const rows=['x','y','x','y'],entries=store(rows);
     for(const [name,args] of [['branchIndex',[out,bounds,entries,store({to:'y'})]],['selected',[bounds,store('y'),entries]],
       ['unknownField',[bounds,store(['x']),entries]],['uniformWitness',[bounds,store(rows.map(witnessPath=>({witnessPath}))),store('x')]]]){
       write(bounds,a);write(bounds+4,b);
       const result=run(name,...args);
       const actual=name==='branchIndex'?read()?read(out+4):null:result;
       compare(name,[actual,read(bounds),read(bounds+4)],[name==='branchIndex'?index:Number((index!==null)!==(name==='uniformWitness')),next,b]);
     }
   }
   for(const [needle,index] of [['y',1],['x',0],['z',null]]){
     run('position',out,store(['x','y','x','y']),store(needle));
     compare('position',read()?read(out+4):null,index);
   }
   const hash=value=>'blake3:'+Buffer.from(blake3(Buffer.from(value))).toString('hex');
   for(const [label,n] of [['block',0],['Δ',-127],['i32.const',2147483647]]){
     for(const name of ['serviceLine','serviceOperand','spanLine','spanOperand','vectorOperand']){
       const list=['header'],line=name.endsWith('Line'),ending=source.runtime.services['compiler.'+name].output.at(-1);
       assert.ok(['\n','\r\n'].includes(ending));
       run(name,store(list),...bytes(label),...line?[]:[n]);
       compare(name,list,line?['header',label,ending]:['header',label,String(n),ending]);
     }
     const locals=['i64'],index=run('temporary',store(locals),3);
     compare('temporary',[index,locals],[4,['i64','i32']]);
     const value={z:n,a:label},digest=hash(canonical(value));
     const target={...value,prior:'old'};
     const id=get(run('stamp',store(target),...bytes('prior')));
     compare('stamp',[id,target],[digest,{...value,prior:digest}]);
     compare('contentId',get(run('contentId',store(label))),hash(label));
     const sample={runtime:{services:{[label]:{output:value}}}};
     compare('serviceOutput',get(run('serviceOutput',store(sample),...bytes(label))),value);
     const row={keep:5};
     run('textField',store(row),...bytes('label'),...bytes(label,800128));
     compare('textField',row,{keep:5,label});
     run('numberField',store(row),...bytes('level'),n);
     compare('numberField',row,{keep:5,label,level:n});
     compare('assetBody',get(run('assetBody',store({bodyText:label}))),label);
     const payload=Buffer.from([0,255,n&255]);
     compare('assetBody',get(run('assetBody',store({bodyBase64:payload.toString('base64'),bodyText:label}))),payload);
     const parts=['start'];
     run('decimal',store(parts),n);
     compare('decimal',parts,['start',String(n)]);
     const descriptor={parameters:2};
     run('vectorLocals',store(descriptor));
     compare('vectorLocals',descriptor,{parameters:2,locals:['i32','i32','i32','i32','v128']});
   }
 }
 {
   for(const [s,valid,known] of [[null,0,0],[1,0,0],['',0,0],['constructor',0,0],['prototype',0,0],['__proto__',0,0],
      ['Home',1,0],['testnet',1,1],['scm',1,1],['workspace',1,0],['studio',1,1],['é',1,0]]){
     check('compiler.validKey',[s],valid,'raw');
     if(source.runtime.services['compiler.route'].inputs.length===2){
       const nav={surfaces:{testnet:{},scm:{},studio:{},Notebook:{}},aliases:{Notes:'Notebook',Orphan:'missing'}};
       check('compiler.route',[nav,s],known,'raw');
       if(s==='studio')for(const [name,expected] of [['Notebook',1],['Notes',1],['Orphan',0],['home',0]]){
         check('compiler.route',[nav,name],expected,'raw');
       }
     }else check('compiler.route',[s],known,'raw');
     const rows=['testnet','studio',null,1];
     check('compiler.member',[rows,s],Number(rows.includes(s)),'raw');
   }
 }
 {
   const tag='f'.repeat(64),name='uor://example/drafts',type='application/vnd.in-toto+json';
   const sha=b=>createHash('sha256').update(b).digest('hex');
   const decode64=b=>Buffer.from(b,'base64');
   const unnest=b=>decode64(decode64(b).toString());
   const document=predicate=>({_type:'https://in-toto.io/Statement/v1',subject:[{name,digest:{sha256:tag}}],
       predicateType:'https://uor.foundation/predicates/workspace-draft/v1',predicate});
   const finalize=effect=>{
     const {payload,domain,framed}=effect;
     const data=Buffer.from(payload);
     assert.equal(domain,Buffer.from(blake3(Buffer.concat([Buffer.from('uor.ephemeral-draft-anchor.v1:'),data]))).toString('hex'));
     const pae=Buffer.concat([Buffer.from('DSSEv1 '+Buffer.byteLength(type)+' '+type+' '+data.length+' '),data]);
     assert.deepEqual(Buffer.from(framed),pae);
     const {privateKey,publicKey}=generateKeyPairSync('ed25519');
     const key=Buffer.from(publicKey.export({format:'jwk'}).x,'base64url'),signature=sign(null,pae,privateKey);
     const post=get(exports['inspect.draft.entry'](store(payload),store([key,signature])));
     assert.equal(post?.url,'https://rekor.sigstore.dev/api/v1/log/entries','draft.entry observation '+cases++);
     assert.equal(post.method,'POST');
     const row=JSON.parse(post.body).spec.content.envelope.signatures[0];
     assert.deepEqual(unnest(row.sig),signature);
     assert.equal(createPublicKey(decode64(row.publicKey)).export({format:'jwk'}).x,publicKey.export({format:'jwk'}).x);
     return post;
   };
   for(const pair of [null,[],[Buffer.alloc(31),Buffer.alloc(64)],[Buffer.alloc(32),Buffer.alloc(63)],['a'.repeat(32),'b'.repeat(64)]])
     check('draft.entry',['payload',pair],null);
   const available=98176-Buffer.byteLength(JSON.stringify(document({body:''})));
   const samples=[{}, {body:'⛄️'}, {deleted:true}, {body:'a'.repeat(available)}, {body:'a'.repeat(available+1)}];
   for(const predicate of samples){
     const msg=Buffer.from(JSON.stringify(document(predicate)));
     const request=get(exports['inspect.draft.anchor'](store(tag),store(name),store(predicate)));
     assert.equal(request?.op??null,msg.length>98176?null:'draft_anchor','draft.anchor observation '+cases++);
     if(msg.length>98176)continue;
     const body=JSON.parse(finalize(request).body);assert.equal(body.kind,'intoto');
     const {envelope,hash}=body.spec.content;
     assert.equal(body.apiVersion,'0.0.2');
     assert.equal(envelope.payloadType,type);
     assert.deepEqual(hash,{algorithm:'sha256',value:sha(msg)});
     assert.deepEqual(unnest(envelope.payload),msg);
     assert.equal(envelope.signatures.length,1);
     const [{sig,publicKey}]=envelope.signatures;
     const pub=createPublicKey(decode64(publicKey));
     assert.equal(pub.asymmetricKeyType,'ed25519');
     const signing=Buffer.concat([Buffer.from('DSSEv1 '+Buffer.byteLength(type)+' '+type+' '+msg.length+' '),msg]);
     const signature=unnest(sig);
     assert.equal(verify(null,signing,pub,signature),true);
     assert.equal(verify(null,msg,pub,signature),false);
   }
   const view=new DataView(memory.buffer),write=(at,n)=>view.setInt32(at,n,true),read=at=>view.getInt32(at,true);
   const owner='uor://example',cache='workspace';
   for(const [deleting,visibility,key,allow] of [[0,'public',null,true],[0,'private',null,false],[0,undefined,'',false],
      [0,'private','test',true],[1,'public',null,false],[1,'private','test',true]]){
     const doc={draftId:'row',owner,visibility,title:'test'};
     write(1462280,store(key));write(1462356,store(owner));
     write(1462384,0);write(1462364,0);write(1462436,0);
     write(1462320,0);write(1462348,0);
     const result=get(exports['inspect.draft.write'](store(cache),store(doc),deleting));
     assert.equal(result?.op,allow?'batch':'respond','draft.write observation '+cases++);
     assert.equal(read(1462436),allow?43:0);
     if(!allow){
       assert.equal(read(1462384),0);assert.equal(read(1462364),0);
       assert.equal(JSON.parse(result.body).result.structuredContent.error,'DRAFT_E2EE_KEY_REQUIRED');
       continue;
     }
     assert.equal(get(read(1462384)),cache);assert.equal(get(read(1462364)),doc);
     const [effect,update]=result.ops;
     const post=finalize(effect);
     assert.equal(post.method,'POST');
     assert.equal(post.url,'https://rekor.sigstore.dev/api/v1/log/entries');
     const statement=JSON.parse(unnest(JSON.parse(post.body).spec.content.envelope.payload));
     assert.equal(statement.subject[0].name,key?'uor://uor/drafts/sealed':name);
     assert.equal(statement.predicate.sealed,Boolean(key));
     if(key){assert.equal(statement.predicate.title,undefined);readDraft(statement.predicate,key,doc,1700000000);}
     else assert.equal(statement.predicate.title,doc.title);
     assert.equal(update.op,deleting?'cache_del':'cache_set');
   }
 }
 {
   const owner='uor://guest',target=owner+'/apps/draw',peer='uor://reader';
   const pk=Buffer.alloc(32,18).toString('base64url'),sig=Buffer.alloc(64,10).toString('base64url');
   for(const [entry,expected] of [[owner,true],[owner+'/',true],[owner+'/*',true],[target,true],[target+'ing',false],[target.slice(0,-1),false],['',false],[null,false]]){
     check('capability.covers',[[entry],target],expected);
   }
   const sample={iss:owner,sub:peer,resources:[target],scopes:['read'],exp:1700000001,typ:'uor.capability-grant.v1',issuerPublicKeyRaw:pk};
   const view=new DataView(memory.buffer);
   for(const [change,success] of [[{},true],[{resources:[owner+'/*']},true],[{sub:'*',streamUri:owner+'/streams/s'},true],
     [{exp:1700000000},false],[{exp:1700000001.5},false],[{exp:'1700000001'},false],[{scopes:[]},false],[{sub:''},false],
     [{sub:'*'},false],[{issuerPublicKeyRaw:'invalid'},false],[{resources:[target.slice(0,-1)]},false],[{typ:'other'},false]]){
     const claims={...sample,...change},text='uor_cap1.'+Buffer.from(JSON.stringify(claims)).toString('base64url');
     view.setInt32(1462496,0,true);view.setInt32(1462436,0,true);view.setUint8(1462236,0);
     const outcome=get(exports['inspect.capability.verify'](store(text+'.'+sig),store(target)));
     assert.equal(outcome?.op,success?'batch':'respond','capability.verify observation '+cases++);
     assert.equal(view.getInt32(1462436,true),success?24:0);
     assert.deepEqual(get(view.getInt32(1462496,true)),success?claims:null);
     if(success)assert.deepEqual(outcome.ops,[{op:'ed25519_verify',publicKeyRaw:pk,signatureBase64:sig,text,urlSafeSig:true},{op:'fetch_cid',path:'/proposals.json'}]);
     else assert.equal(outcome.status,403);
   }
 }
 {
   const view=new DataView(memory.buffer),read=p=>view.getInt32(p,true),write=(p,n)=>view.setInt32(p,n,true);
   const span=p=>decode(read(p),read(p+4)).toString();
   const at=800000;
   const handleFailure={length:'Handle must be 3..=32 lowercase characters ([a-z][a-z0-9-]*)',start:'Handle must start with a lowercase letter (a-z)',end:'Handle cannot end with a hyphen',
     pair:'Handle cannot contain consecutive hyphens',invalid:'Handle may only contain a-z, 0-9, and -',reserved:'This handle is reserved for system governance'};
   for(const [handle,fault] of [['li','length'],['-hello','start'],['uor','reserved'],['operator','reserved'],['demo-','end'],['a--2','pair'],['abc/','invalid'],['a😀','invalid'],['a2z'],['a-9'],['a'.repeat(32)],['x'.repeat(33),'length']]){
     check('syntax.handleCharacters',[handle],Number(/^[a-z0-9-]{1,32}$/.test(handle)),'raw');
     write(at,-1);
     exports['inspect.account.handle'](at,store(handle));
     assert.deepEqual(read(at)?[span(at),span(at+8)]:null,fault?[fault==='reserved'?'RESERVED_HANDLE':'INVALID_HANDLE_FORMAT',handleFailure[fault]]:null,'account.handle observation '+cases++);
   }
   const issuer='https://accounts.google.com',subject='agent',link={issuer,subject,verified:true};
   const proof='e30.'+Buffer.from(JSON.stringify({iss:issuer,sub:subject})).toString('base64url')+'.sig';
   const issue=text=>text+' (Rank 42 / Gate 22)';
   const prior={...link,verifiedAt:100,email:'retained@example.invalid'};
   for(const [links,previous,proofs,expected] of [
     [[],null,null,[]],[null,null,null,[]],
     [{},null,null,issue('Linked identity entries must be objects')],
     [[null],null,null,issue('Linked identity entries must be objects')],
     [Array(9).fill({}),null,null,issue('At most 8 linked identities are allowed')],
     [[{issuer:'bad'}],null,null,issue('Linked identity issuer must be an https issuer URL')],
     [[{issuer,verified:true}],null,null,issue('A verified identity must carry the provider subject (sub)')],
     [[link],null,null,issue('IDENTITY_PROOF_REQUIRED: a verified identity needs a provider id_token bound to this account; unproved addresses are contact data only')],
     [[{issuer,subject}],null,null,[{issuer,verified:false,kind:'contact',providerName:'OIDC'}]],
     [[link],{linkedIdentities:[prior]},null,[prior]],
     [[link],null,[proof],[{...link,providerName:'OIDC',assurance:'openid.oidc-core-1.0:id_token',verifiedAt:1700000000}]]]){
     write(at,-1);write(at+4,0);
     exports['inspect.account.links'](at,store(links),store(previous),store(proofs));
     assert.deepEqual(read(at)?span(at):get(read(at+4)),expected,'account.links observation '+cases++);
   }
   const delegation={predicate:{agentPublicKeyRaw:'agent'}};
   write(691356,store({activeDelegations:[delegation]}));
   for(const [pubRaw,msgStr,sigB64,ok] of [['agent','message','sig',true],['unknown','message','sig',false],['agent','message','',false],['agent','','sig',false],['','message','sig',false]]){
     write(691376,0);write(691324,0);write(691316,store({pubRaw,msgStr,sigB64}));
     const result=get(exports['inspect.delegation.verify']());
     assert.equal(result.op,ok?'ed25519_verify':'respond','delegation.verify observation '+cases++);
     assert.equal(view.getUint8(691324),ok?3:0);
     assert.deepEqual(get(read(691376)),ok?{verifyPhase:true,isAgentDelegation:true,deleg:delegation,pubRaw}:null);
     if(ok)assert.deepEqual(result,{op:'ed25519_verify',publicKeyRaw:pubRaw,signatureBase64:sigB64,urlSafeSig:true,text:msgStr});
     else assert.equal(result.status,401);
   }
 }
 {
   const view=new DataView(memory.buffer);
   const set=(offset,value)=>view.setInt32(offset,store(value),true),read=offset=>get(view.getInt32(offset,true));
   const parent='reviewed',releaseKappa='k',candidateRevision='child',targetVersion='1.52.0',uuid='proposal';
   const cand={uuid,predicate:{releaseKappa,candidateRevision,targetVersion,expectedRevision:parent,operations:[]}};
   const directory={candidates:[cand],approvals:[{isMaintainer:true,predicate:{candidateUuid:uuid,releaseKappa}}]};
   const reviewer={role:'maintainer',isMaintainer:true,uri:'uor://reviewer',publicKeyRaw:'registered'};
   const ab={certificate:{publicKey:{raw:'registered'}},signature:'test'};
   set(691280,null);set(691360,77);set(691304,null);
   for(const [expected,args,actor,book] of [
     [404,{},reviewer,directory],[400,{candidateUuid:uuid},reviewer,directory],
     [401,{candidateUuid:uuid,ab:{...ab,signature:''}},reviewer,directory],
     [401,{candidateUuid:uuid,ab},{...reviewer,publicKeyRaw:'unregistered'},directory],
     [403,{candidateUuid:uuid,ab},{...reviewer,role:'member',isMaintainer:false},directory],
     [400,{candidateUuid:uuid,ab},reviewer,{candidates:[cand],approvals:[]}],[409,{candidateUuid:uuid,ab},reviewer,directory]
   ]){
     set(691376,null);set(691348,actor);set(691356,book);set(691344,args);set(691336,{revision:'different'});
     view.setUint8(691324,0);
     const response=get(exports['inspect.release.review']());
     assert.equal(response.status,expected,'release.review observation '+cases++);
     assert.equal(JSON.parse(response.body).id,77);
     assert.equal(view.getUint8(691324),0);
     assert.equal(read(691376),null);
   }
   set(691328,{origin:'https://prism.uor.foundation'});set(691336,{revision:parent});
   const confirm=(code,state,args={})=>{
     view.setUint8(691325,code);view.setUint8(691324,0);
     set(691344,args);set(691376,state);
     const value=get(exports['inspect.release.acknowledge'](store('anchor'),store(51)));
     cases++;
     return value;
   };
   const record=(code,state)=>JSON.parse(confirm(code,state).body).result.structuredContent;
   const first=record(10,{stmt:cand,kernelSha256:'sha'});
   assert.deepEqual(first,{admitted:true,status:'ready_to_sign',candidateUuid:'anchor',rekorLogIndex:51,releaseKappa,candidateRevision,targetVersion,
     previewUrl:'https://prism.uor.foundation/?candidate=anchor#scm',simdVerified:true,kernelSha256:'sha'});
   const approval={approved:true,approvalUuid:'anchor',rekorLogIndex:51,candidateUuid:uuid,releaseKappa,readyToPromote:true};
   assert.deepEqual(record(11,{cand}),{...approval,approverUri:reviewer.uri});
   assert.deepEqual(record(16,{cand}),approval);
   const start=confirm(16,{cand,role:'propose-and-approve'});
   assert.equal(view.getUint8(691324),21);
   assert.deepEqual(JSON.parse(start.text),{type:'uor.channel.promotion.v1',candidateUuid:uuid,releaseKappa,targetVersion,channel:'stable',predecessorRevision:parent,targetRevision:candidateRevision});
   assert.equal(read(691376).approvalUuid,'anchor');assert.equal(read(691376).approvalLogIndex,51);assert.equal(read(691376).isPromo,true);
   const promoted=record(16,{cand,isPromo:true});
   assert.equal(promoted.stage,'recorded-on-rekor-awaiting-operator');
   assert.equal(promoted.targetRevision,candidateRevision);
   assert.deepEqual(promoted.rekorApproval,{uuid:'anchor',logIndex:51});
   assert.equal(confirm(12,{cand},{ipnsName:'a/b',ipnsRecordBase64:'Ynll'}).status,400);
   assert.equal(view.getUint8(691324),0);
   const publish=confirm(12,{cand},{ipnsName:'ab12',ipnsRecordBase64:'Ynll'});
   assert.equal(view.getUint8(691324),15);assert.equal(publish.method,'PUT');
   assert.equal(read(691376).anchorUuid,'anchor');assert.equal(read(691376).anchorLogIndex,51);
   for(const op of [0,9,15,18,19,255])assert.equal(confirm(op,{}).status,500);
   for(const [type,kind]of [['uorc-chunk','chunk'],['edge-kernel','kernel'],['edge-kernel-head','kernel-head']]){
     const predicateType='https://uor.foundation/predicates/staged-'+type+'/v1';
     const stmt={predicateType,predicate:{path:'p',blake3:'a',manifest:{kernelArtifact:'b',blake3:'k',sha256:'f'},kernelBlake3:'j',kernelSha256:'s'}};
     const stage=record(17,{stmt});
     assert.equal(stage.kind,kind);assert.equal(stage.label,{chunk:'p',kernel:'b','kernel-head':'kernel-head.json'}[kind]);
     assert.deepEqual(record(20,{stmt,au:'initial'}),{countersigned:true,productionUuid:'anchor',rekorLogIndex:51,artifactUuid:'initial',kind,predicateType});
   }
 }
  {
   const m=new DataView(memory.buffer);
   const write=(a,n)=>m.setInt32(a,n,true),read=a=>m.getInt32(a,true);
   const owner='uor://account',header='Bearer uor1.example';
   const request={method:'POST',path:'/mcp',headers:{'x-uor-draft-key':'new'},bodyText:JSON.stringify({jsonrpc:'2.0',id:4,method:'ping'})};
   for(const back of [0,1])for(const route of ['challenge','foreign','probe','verified','session','graph']){
     if(route==='graph'&&!back)continue;
     const req=structuredClone(request);
     if(route==='probe')req.headers.authorization=header;
     const probe=route==='probe',ok=['verified','session','graph'].includes(route);
     for(const at of [1462280,1462204,1462312,1462420,1462208,1462304])write(at,0);
     for(const at of [1462409,1462368,1462428])m.setUint8(at,0);
     m.setUint8(1462236,Number(route==='session'));
     write(1462356,store(route==='foreign'?'uor://elsewhere':['verified','graph'].includes(route)?owner:null));
     write(1462484,store(0));write(1462436,63);
     if(route==='graph'){write(1462420,1);write(1462208,store('{ whoAmI }'));write(1462304,store({}));}
     if(route==='verified')write(1462280,store('existing'));
     const result=get(exports['inspect.edge.authorize'](store(req),route==='session'?0:store(owner),back));
     assert.equal(m.getUint8(1462409),Number(ok));
     assert.equal(m.getUint8(1462368),Number(probe));
     assert.equal(m.getUint8(1462428),probe?back:0);assert.equal(read(1462420),0);
     assert.equal(get(read(1462312)),probe?owner:null);
     assert.equal(get(read(1462204)),probe?request.bodyText:null);
     assert.equal(get(read(1462280)),ok?(route==='verified'?'existing':'new'):null);
     if(probe)assert.deepEqual(JSON.parse(req.bodyText),{jsonrpc:'2.0',id:0,method:'tools/call',params:{name:'execute_graphql',arguments:{query:'{ whoAmI }'}}});
     else assert.equal(req.bodyText,request.bodyText);
     if(!ok&&!probe)assert.equal(result.status,route==='foreign'?403:401);
     else if(ok&&back&&route!=='graph')assert.equal(result.status,200);
     else assert.equal(result.op,route==='graph'?'fetch_cid_batch':'fetch_cid');
     assert.equal(read(1462436),probe?21:!ok?0:route==='graph'?40:back?0:10);
     cases++;
   }
   // Restore the isolated request state for the remaining projections.
   for(const at of [1462484,1462356,1462280,1462204,1462312,1462420,1462208,1462304,1462436,1462320,1462464])write(at,0);
   for(const at of [1462409,1462368,1462428,1462236])m.setUint8(at,0);
 }
 {
   const view=new DataView(memory.buffer);
   const read=a=>view.getInt32(a,true),write=(a,n)=>view.setInt32(a,n,true);
   const invoke=(mode,input)=>{
     write(1462436,mode);
     return get(exports['inspect.edge.resume'](store(mode),store(input)));
   };
   const uri='uor://uor/prisms/all',bodyText='{"result":"日本"}';
   write(1462484,store(19));write(1462272,store(uri));
   for(const phase of [11,12])for(const ok of [true,false]){
     const [r]=invoke(phase,{ok,bodyText});
     assert.equal(read(1462436),0);assert.equal(r.status,200);
     const value=JSON.parse(r.body);
     assert.equal(value.id,19);
     assert.deepEqual(value.result.contents,[{uri,mimeType:'application/json',text:ok?bodyText:'{}'}]);cases++;
   }
   for(const phase of [6,7]){
     const [r]=invoke(phase,{ok:true,status:200,bodyText:'a'.repeat(65537)});
     assert.equal(r.status,400);assert.equal(JSON.parse(r.body).error,'invalid_client_metadata');cases++;
   }
   for(const ok of [true,false]){
     const pending={id:19,result:{structuredContent:{data:{compiledArtifact:{path:'x'}}},content:[{text:'prior'},{text:'other'}]}};
     write(1462268,store(structuredClone(pending)));
     const [response]=invoke(15,{ok,bodyText});
     if(ok){
       const out=pending.result;
       Object.assign(out.structuredContent.data.compiledArtifact,{content:bodyText,blake3:'blake3:'+Buffer.from(blake3(Buffer.from(bodyText))).toString('hex')});
       out.content[0].text=JSON.stringify(out.structuredContent);
     }
     assert.deepEqual(JSON.parse(response.body),pending);
     assert.equal(read(1462436),0);cases++;
   }
   for(const n of [1,5]){
     write(1462424,n);
     const [r]=invoke(27,{ok:false});
     const k=n===1?'authorizationServerMetadata':'jwks';
     assert.deepEqual(JSON.parse(r.body),source.models['/artifacts/oauth-protocol-model.json'][k]);
     assert.equal(read(1462424),0);cases++;
   }
   write(1462500,store({ledger:[]}));write(1462184,store({stagedArtifacts:[]}));
   const [receipt]=invoke(67,{ok:false});
   assert.equal(receipt.status,200);
   for(const a of [1462500,1462184,1462436])assert.equal(read(a),0);
   cases++;
   const [audit]=invoke(28,{ok:true});
   const summary=JSON.parse(audit.body).result.structuredContent;
   assert.equal(summary.allPassed,false);assert.equal(summary.conformanceLevel,'unverified');
   assert.equal(summary.verifiedCount,0);assert.equal(summary.catalogCount,0);
   assert.equal(summary.contradictions[0].message,'Missing catalog');
   assert.ok(summary.contradictions.some(row=>row.message==='Missing standards-conformance-witness.json'));
   assert.equal(read(1462436),0);cases++;
   write(1462444,0);write(1462464,0);
   const [failed]=invoke(1,{ok:true});
   assert.ok(JSON.parse(failed.body).result.structuredContent.errors[0].message.includes('INVALID_DSSE_PAYLOAD'));
   assert.equal(read(1462436),0);cases++;
   const [missingApp]=invoke(50,{ok:true});
   assert.match(JSON.parse(missingApp.body).result.structuredContent.error,/Requested Prism not found/);
   assert.equal(read(1462436),0);cases++;
   write(1462232,0);
   const [invalid]=invoke(8,{});
   assert.equal(invalid.status,400);assert.equal(JSON.parse(invalid.body).error,'invalid_grant');
   assert.equal(read(1462436),0);cases++;
   const [unbound]=invoke(65,{});
   assert.equal(JSON.parse(unbound.body).result.structuredContent.verified,false);
   assert.equal(read(1462436),0);cases++;
   // The compact image uses 68 to 70. inspectInventory checks them.
   for(const n of compactImage?[71,99]:[68,99]){
     assert.equal(invoke(n,{ok:true}),null);
     assert.equal(read(1462436),n);cases++;
   }
 }
 {
   const checkRule=(expr,subject,want,depth=0)=>{
     const decision=exports['inspect.admission.rule'](store(expr),store(subject),depth);
     assert.equal(decision,Number(want),'admission.rule '+expr.op+' check '+cases);cases++;
   };
   for(const row of source.models['/artifacts/uorc-rule-table-v1.json'].ranks){
     if(row.rank<38||row.rank>42)continue;
     checkRule(row.ruleExpr,row.validVector,true);
     checkRule(row.ruleExpr,row.plantedDefectVector,false);
   }
   const has={op:'has_key',key:'x'};
   for(const [x,ok]of [[{},false],[{x:0},true]]){
     checkRule({op:'compose',path:'test',steps:[has]},{test:x},ok);
     checkRule({op:'first_admit',branches:[has,{op:'neq',value:1,path:'z'}]},{z:1,...x},ok);
     checkRule({op:'tree_fold',step:has},[{x:true},x],ok);
     checkRule({op:'any_in',step:has},[{},x],ok);
     checkRule({op:'not',expr:has},x,!ok);
   }
   for(const n of [0,24,25])checkRule(has,{x:false},n<=24,n);
   const nodes=['a','b','c'],edge={from:'a',to:'b'};
   for(const [last,ok]of [['a',false],['c',true],['d',false]]){
     const transitions=[{from:'b',to:last},edge];
     checkRule({op:'graph_reachable'},{initialState:'a',states:nodes,transitions},ok);
   }
   for(const [req,ok]of [['a',true],['b',false],['other',false]]){
     checkRule({op:'dag_acyclic'},[{id:'b',requires:[req]},{id:'a'}],ok);
   }
   checkRule({op:'unique_by',key:'k'},[{k:{a:0,b:1}},{k:{b:1,a:0}}],false);
   checkRule({op:'unique_by',key:'k'},[{k:'0'},{k:0}],true);
   checkRule({op:'valid_hex64'},createHash('sha256').update('rule').digest('hex'),true);
   checkRule({op:'valid_hex64'},'a'.repeat(64),false);
 }
 {
   // The catalog is the input language of the byte generators. Check every
   // declaration against the editable rules before probing rejection paths.
   const catalog=get(exports['inspect.compiler.spanCatalog'](store({})));
   const rules=source.runtime.spans;
   assert.deepEqual(Object.keys(catalog).sort(),Object.keys(rules).sort());
   assert.equal(Object.keys(catalog).length,79);
   const fresh=get(exports['inspect.compiler.spanCatalog'](0));
   assert.deepEqual(fresh,catalog);assert.notEqual(fresh,catalog);cases++;
   for(const [name,rule] of Object.entries(rules)){
     const shape=catalog[name],{fixed,parameters,diagnostic}=shape;
     assert.deepEqual([...Object.keys(fixed),...Object.keys(parameters)].sort(),Object.keys(rule).sort(),name);
     assert.match(diagnostic,/^INVALID_[A-Z_]+$/);
     for(const [key,value] of Object.entries(fixed))assert.deepEqual(rule[key],value);
     for(const [key,t]of Object.entries(parameters))
       assert.equal(Array.isArray(rule[key])?'array':Number.isInteger(rule[key])?'integer':typeof rule[key]==='string'?'text':'invalid',t);
     const test=(data,expected)=>{
       const accepted=exports['inspect.compiler.spanContract'](store(data),store(shape));
       assert.equal(accepted,Number(expected),name+' contract '+cases++);
     };
     test(Object.fromEntries(Object.entries(rule).reverse()),true);
     test({...rule,additional:'disallowed'},false);
     for(const key of Object.keys(rule)){
       const shifted={...rule,extra:rule[key]};
       delete shifted[key];
       test(shifted,false);
       test({...rule,[key]:null},false);
     }
   }
 }
 cases+=inspectGraph((name,args)=>get(exports['inspect.'+name](...args.map(store))));
 return cases;
}
