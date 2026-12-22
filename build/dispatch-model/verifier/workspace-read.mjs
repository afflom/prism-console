// Independent observations of the read surfaces. No authority or ledger calls.
import assert from 'node:assert/strict';
const owner='uor://sample/agents/reviewer',foreign=owner+'2',uri=owner+'/storage/draft',record={uri,value:'saved'};
const agent={uri:owner,authenticated:true,role:'operator'},other={uri:foreign,authenticated:true,role:'operator'};
const scope='uor://sample',address='genesis',revision='abc',version='1.2.0';
const workspace={namespace:'sample',uri:scope,address,version,revision},prismSummaries=[{prism:'alpha',inSpec:true,facetBitmask:7}];
const open=scope+'/a',closed=scope+'/b',publicItem={uri:open,kind:'file'},secret={uri:closed,visibility:'private',owner:foreign};
const proposal={status:'promoted',candidateRevision:'candidate',releaseKappa:'candidate-release',admission:{eligible:true}};
const site={workspace,revision,version,prismSummaries,prisms:{alpha:{uri:scope+'/prisms/alpha',prism:'alpha'}},resources:{[open]:publicItem,[closed]:secret},
 organizations:[{uri:scope},{...secret}],roleBindings:[{subject:owner,role:'operator'},{subject:foreign,role:'operator'}],policies:[],
 agentStorage:{[uri]:record},agentInbox:[{to:owner,body:'private'},{to:foreign,body:'other'}],agentSubscriptions:{},
 patterns:{v:{patternClass:'validated-pattern'},a:{patternClass:'anti-pattern'},b:{patternClass:'anti-pattern'}},
 listReleaseProposals:[proposal],releaseProposals:[proposal],pureKappaLedger:{candidateCount:1,appliedPromotions:[{promotionUuid:'P',releaseKappa:'R',targetRevision:'r',targetVersion:'v'}]},
 simdLoweringContract:{requiredFacetMask:7,facetBits:{uml:1,opl:2,flow:4}}};
const options={selection:{version:{},revision:{}}};
const base={workspace:site,variables:{},gatewayId:99,admissionState:{adjacencyRows:[0],sha256:'sample'},manifest:{initialize:{serverInfo:{version:'v'}},graphqlSchema:{name:'Console'}}};
const entries=['read','visible','catalog','agent','inventory','fields','query'];
export const services=entries.map(x=>'workspace.'+x);
const expected=(fields,obj)=>Object.fromEntries(fields.map(key=>[key,obj?.[key]]));
export function examples(source){
 const rows=[];
 const add=(method,context,test)=>{
  const args=method==='read'?[]:method==='fields'?[site,options]:[site];
  rows.push({name:'workspace.'+method,args,context:{...base,...context},test});
 };
 const response=(status,select,want)=>out=>{
  assert.equal(out?.status,status);
  const body=status===200&&out.body.startsWith('event:')?out.body:JSON.parse(out.body);
  if(typeof body==='string'){assert.ok(body.includes('notifications/uor/ledger'));assert.ok(body.includes('"sessionId":"test"'));return}
  assert.equal(body.id,99);
  const actual=status===200?body.result.structuredContent:body.error;
  if(select)assert.deepEqual(select(actual,body),want);
 };
 const read=(code,context,select,want,status=200)=>add('read',{operationCode:code,...context},response(status,select,want));
 const same=x=>x,part=(...keys)=>out=>expected(keys,out);
 const counts={rankCount:source.models['/artifacts/uorc-rule-table-v1.json'].ranks.length,machineJourneysCount:source.models['/mcp-manifest.json'].machineJourneys.length,validatedPatternCount:1,antiPatternCount:2};
 const inspect=part(...Object.keys(counts));
 read(22,{},same,{...workspace,activation:{serving:{executable:address}},components:['alpha']});
 read(22,{workspace:null,snapshot:site},x=>x.uri,scope);
 read(23,{},same,{principal:null,head:null,bootstrap:null,bindings:[],subject:'',enrolled:false,claims:[]});
 read(23,{publication:{principal:'issuer',head:'h'},reader:agent},same,{principal:'issuer',head:'h',bootstrap:null,bindings:site.roleBindings.slice(0,1),subject:owner,enrolled:true,claims:[]});
 read(23,{reader:{...agent,authenticated:false}},x=>x.enrolled,false);
 const catalogue=x=>[x.catalog.channels[0].head,x.catalog.releases[0].revision,x.proposals[0].state,x.proposals[0].buildGate.testnetVerified];
 const state=['P','r','published',false];
 read(24,{},catalogue,state);
 read(25,{},same,{containers:prismSummaries});
 const view=x=>[x.resources,x.organizations,...['agentStorage','agentInbox','agentSubscriptions'].map(k=>Object.hasOwn(x,k))];
 const publicView=[{[open]:publicItem},[{uri:scope}],false,false,false];
 read(26,{},x=>view(JSON.parse(x.content)),publicView);
 read(27,{},same,{namespace:'sample',uri:scope,revision,address,components:prismSummaries});
 read(28,{reader:agent},x=>x.uri,owner);
 const authorized=variables=>({reader:agent,variables});
 read(29,authorized({uri}),same,record);
 read(29,authorized({uri,_mcpResRead:true}),(_,body)=>JSON.parse(body.result.contents[0].text),record);
 read(29,{variables:{uri:scope+'/missing'}},x=>x.code,-32004,404);
 read(29,{variables:{uri:scope+'/missing',_mcpResRead:true}},x=>x.code,-32002,404);
 for(const ref of [uri,uri.replace('uor://','#'),owner+'/inbox',owner+'/storage',owner+'/subscriptions',closed]){
   for(const reader of [null,{...other,uri:'uor://different',role:'viewer',authorizedResources:['uor://different/*']}])read(29,{reader,variables:{uri:ref}},x=>x.message,'RESOURCE_ACCESS_DENIED',403);
 }
 read(30,{session:'test'});
 read(32,{},part('compiled','artifactCount','mcpManifestVersion'),{compiled:false,artifactCount:0,mcpManifestVersion:'v'});
 read(32,{artifactIndex:{artifacts:[{path:'/x'}]}},x=>x.compiled,false);
 read(33,{},inspect,counts);
 read(34,{},x=>x.message,'OPERATOR_ROLE_REQUIRED_PATCH',403);
 read(34,{reader:agent},part('allPrismsInSpec','operatorUri','activeRevision'),{allPrismsInSpec:true,operatorUri:owner,activeRevision:revision});
 read(35,authorized({key:'draft'}),same,record);
 read(35,authorized({}),x=>x.entries,{draft:record});
 read(35,authorized({action:'put',key:'draft',value:'changed'}),x=>x.operation.payload,{uri,key:'draft',agentUri:owner,value:'changed'});
 read(35,authorized({action:'delete',key:'draft'}),x=>x.operation.op,'delete_agent_storage');
 read(35,authorized({key:'missing'}),x=>x.code,-32004,404);
 read(35,authorized({action:'get'}),x=>x.code,-32602,400);
 read(35,authorized({key:foreign+'/storage/draft'}),x=>x.code,-32003,403);
 read(36,authorized({action:'inbox'}),x=>x.messages,site.agentInbox.slice(0,1));
 read(36,authorized({to:foreign,body:'hello'}),x=>x.message,{from:owner,to:foreign,body:'hello'});
 for(const operationCode of [35,36]){
  read(operationCode,{},null,null,401);
  read(operationCode,authorized({agentUri:foreign}),x=>x.code,-32003,403);
 }
 read(37,{},x=>x.status,'ready');
 read(37,{variables:{prism:'no-entry'}},x=>x.status,'unregistered');
 read(4,{variables:{operations:[],expectedRevision:revision}},x=>x.data.evaluateGraphDelta.admissible,false);
 const query=(q,variables={},reader=null)=>({query:'query { '+q+' }',variables,reader});
 for(const [fields,want,args] of [
   ['version revision',{version,revision}],['workspace { revision }',{workspace:{revision}}],
   ['listResources { uri }',{listResources:[{uri:open}]}],['getPrism { prism }',{getPrism:{prism:'alpha'}},{prism:'alpha'}],
   ['listReleaseProposals { status }',{listReleaseProposals:[{status:'promoted'}]}],['__schema',{__schema:{name:'Console'}}],
   ['agentStorage agentInbox agentSubscriptions',{}],['unknown',{}],['resolveResource { uri }',{resolveResource:{uri:open}},{uri:open}]
 ])read(0,query(fields,args),x=>x.data,want);
 read(0,query('runContainer { viewHtml }',{namespace:'<input>'}),x=>x.data.runContainer.viewHtml,'<!doctype html><body><h3>uor://&lt;input&gt;</h3><p>abc</p></body>');
 read(0,query('version {'),x=>x.message,'Parse error',400);
 read(0,query('resolveResource',{uri},other),x=>x.code,-32003,403);
 read(0,query('resolveUriFragment',{fragment:uri.replace('uor://','#')},other),x=>x.code,-32003,403);
 add('visible',{},x=>assert.deepEqual(view(x),publicView));
 add('catalog',{},x=>assert.deepEqual(catalogue(x),state));
 add('inventory',{},x=>assert.deepEqual(inspect(x),counts));
 add('agent',{...authorized({key:'draft'}),operationCode:35},response(200,same,record));
 add('fields',query('revision version'),x=>assert.deepEqual(x,{revision,version}));
 add('query',query('version'),response(200,x=>x.data,{version}));
 return rows;
}
export function inspectRead(memory,store,get,lookup,source){
 const segment=new Uint8Array(memory.buffer,691268,124),prior=segment.slice(),d=new DataView(memory.buffer);
 let n=0;
 try{
  for(const {context,args,name,test} of examples(source)){
    segment.fill(0);
    for(const [key,address] of Object.entries({workspace:691336,snapshot:691340,query:691352,variables:691344,reader:691348,admissionState:691380,gatewayId:691360,manifest:691368,publication:691364,session:691304,artifactIndex:691292}))d.setInt32(address,store(structuredClone(context[key])),true);
    d.setUint8(691325,context.operationCode||0);
    const inputs=structuredClone(args),output=get(lookup(name)(...inputs.map(x=>store(x))));
    try{test(output);assert.deepEqual(inputs,args);assert.deepEqual(get(d.getInt32(691336,true)),context.workspace)}
    catch(e){assert.fail(name+' observation '+n+' '+e.message)}
    n++;
  }
 }finally{segment.set(prior)}
 return n;
}
