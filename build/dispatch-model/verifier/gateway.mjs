import assert from 'node:assert/strict';
export const services=['gateway.request','gateway.welcome','gateway.discovery','gateway.graph'];
const uri='uor://uor/containers',revision='123456789012345',version='1.52.0',workspace={uri,address:'g'};
const snapshot={workspace,revision,admissionController:{specVersion:version},prismSummaries:[],prisms:{alpha:{},beta:{}},patterns:{plan:{},play:{}},
 adrs:Object.fromEntries(Array.from({length:22},(_,i)=>['decision-'+i,{}]))};
const manifest={initialize:{serverInfo:{name:'Test'},_meta:{keep:true}},machineJourneys:['MJ-test'],graphqlSchema:{name:'Test'},
 tools:[{name:'public'},{name:'read',minRoleRank:1},{name:'write',minRoleRank:2},{name:'approve',minRoleRank:3},{name:'publish',minRoleRank:4}],
 prompts:[{name:'prepare',description:'Review changes',messages:[{role:'user'}]}],resourceTemplates:[{name:'bundle'}],resources:[{uri:'uor://a'}]};
const index={artifacts:[{id:'a',mcpResourceUri:'uor://a'},{id:'b',mcpResourceUri:'uor://b',description:'blob',contentType:'text/plain'},{id:'dup',mcpResourceUri:'uor://b'}]};
const base={gatewayId:99,snapshot,manifest,artifactIndex:index,admissionState:{sha256:'test'},operationCode:0,session:null,responseName:null};
const routes={get_workspace:22,get_namespace_identity:23,list_release_proposals:24,list_containers:25,get_specification:26,resolve_namespace:27,who_am_i:28,resolve_resource:29,
 prism_mutate:31,prism_compile:32,prism_verify_testnet:33,prism_reconcile_patch:34,prism_agent_storage:35,prism_agent_message:36,prism_run_app:37};
const writes={prepareGraphDeltaStatement:5,submitGraphDelta:10,prepareReleaseApprovalStatement:6,submitReleaseSignature:11,submitPrismIdReleaseSignature:16,preparePromotionStatement:7,
 deployApprovedRelease:12,prepareAgentDelegationStatement:8,registerAgentDelegation:13,prepareAgentRevocationStatement:9,revokeAgentDelegation:14,
 stageReleaseArtifact:17,prepareArtifactStageStatement:18,countersignReleaseArtifact:20,prepareArtifactCountersignStatement:19,releaseSigningPayloads:15};
export function examples(){
 const rows=[];
 const add=(name,args,ctx,test)=>rows.push({name,args,context:{...base,...ctx},test});
 const send=(method,params,test,context={})=>add('gateway.request',[],{rpcRequest:{method,params},...context},test);
 const answer=(status,want)=>(reply,observed)=>{
   assert.equal(reply?.status,status);
   const body=JSON.parse(reply.body);
   assert.equal(body.id,99);
   if(status===200){
    if(typeof want==='function')want(body.result,observed,reply);
    else assert.deepEqual(body.result,want);
   }else assert.equal(body.error.code,want);
 };
 const result=want=>answer(200,want);
 const welcome=session=>result((r,o,reply)=>{
   assert.equal(r.serverInfo.version,version);assert.equal(r._meta.keep,true);
   assert.deepEqual(r._meta['uor/machineJourneys'],manifest.machineJourneys);
   assert.equal(r._meta['uor/simdKernelSha256'],'test');
   assert.equal(o.session,session);assert.equal(reply.headers['mcp-session-id'],session);
 });
 send('ping',{},result({}));
 send('initialize',{},welcome('uor-gmi-123456789012'));
 send('initialize',{},welcome('test'),{httpRequest:{headers:{'mcp-session-id':'test'}}});
 for(const [role,n]of [[null,1],['viewer',2],['contributor',3],['operator',4],['maintainer',5],['unknown',1]])
    send('tools/list',{},result({tools:manifest.tools.slice(0,n).map(({name})=>({name}))}),{reader:role?{uri:'uor://example',role}:null});
 send('resources/list',{},result({resources:[{uri:'uor://a'},{uri:'uor://b',name:'b',description:'blob',mimeType:'text/plain'}]}));
 send('resources/templates/list',{},result({resourceTemplates:manifest.resourceTemplates}));
 send('resources/subscribe',{uri},result({uri,subscribed:true,sessionId:'s'}),{session:'s'});
 send('resources/unsubscribe',{uri},result({uri,unsubscribed:true}));
 for(const method of ['resources/subscribe','resources/unsubscribe','resources/read'])send(method,{},answer(400,-32602));
 send('resources/read',{uri:'file'},answer(404,-32002));
 send('resources/read',{uri},result(x=>assert.equal(JSON.parse(x.contents[0].text).workspace.uri,uri)),{directory:{}});
 send('resources/read',{uri:'uor://sample/agents/other/storage'},answer(403,-32003),{directory:{}});
 send('logging/setLevel',{},result({level:'info'}));send('logging/setLevel',{level:'debug'},result({level:'debug'}));
 send('prompts/list',{},result({prompts:manifest.prompts}));
 send('prompts/get',{name:'prepare'},result({description:'Review changes',messages:[{role:'user'}]}));
 send('prompts/get',{name:'other'},answer(404,-32004));
 for(const [name,value,values,total] of [['adr','',Object.keys(snapshot.adrs).slice(0,20),22],['pattern','pl',['plan','play'],2],['prism','ta',['beta'],1],['prism','zzz',[],0]])
   send('completion/complete',{argument:{name,value}},result({completion:{values,total,hasMore:total>20}}));
 send('unknown',{},answer(404,-32601));send('tools/call',{name:'unknown'},answer(404,-32601));
 const begin=(code,field=null)=>(reply,o)=>{
   assert.equal(reply.op,'sha256');assert.equal(reply.text,uri+'#pure-kappa-ledger-v1');
   assert.deepEqual([o.code,o.continuation,o.field],[code,4,field]);
 };
 for(const [name,code]of Object.entries(routes)){
   const expected=code===23?result(r=>assert.equal(r.structuredContent.enrolled,false)):code===25?result(r=>assert.deepEqual(r.structuredContent.containers,[])):begin(code);
   send('tools/call',{name,arguments:{}},expected);
 }
 send('resources/read',{uri},begin(29));
 send('ping',{},begin(30),{operationCode:30});
 const graph=(query,test)=>send('tools/call',{name:'execute_graphql',arguments:{query,variables:{}}},test);
 for(const [field,code]of Object.entries(writes))graph('mutation { '+field+' }',begin(code,field));
 graph('mutation { publishIpnsRecord }',answer(401,-32001));
 graph('query { workspace }',begin(2));graph('query { evaluateGraphDelta }',begin(4));
 graph('query { compiledArtifact }',answer(404,-32004));graph('query { bootResource }',answer(404,-32004));
 const metadata=result(r=>assert.deepEqual(r.structuredContent.data,{consoleSchema:{name:'Test'}}));
 graph('query { consoleSchema }',metadata);
 add('gateway.welcome',[manifest.initialize],{},welcome('uor-gmi-123456789012'));
 add('gateway.discovery',['ping',{}],{},result({}));
 add('gateway.graph',['query { consoleSchema }',{}],{},metadata);
 return rows;
}
export function inspectGateway(memory,store,get,lookup){
 const segment=new Uint8Array(memory.buffer,691268,124),prior=segment.slice(),d=new DataView(memory.buffer);
 let n=0;
 try{
  for(const {context,args,name,test} of examples()){
    segment.fill(0);
    for(const [k,addr]of Object.entries({workspace:691336,snapshot:691340,query:691352,variables:691344,reader:691348,admissionState:691380,gatewayId:691360,manifest:691368,publication:691364,session:691304,artifactIndex:691292,directory:691356,httpRequest:691328,rpcRequest:691332}))d.setInt32(addr,store(structuredClone(context[k])),true);
    d.setUint8(691325,context.operationCode);
    const inputs=structuredClone(args),output=get(lookup(name)(...inputs.map(x=>store(x))));
    const read=off=>get(d.getInt32(off,true));
    try{
      test(output,{field:read(691280),session:read(691304),code:d.getUint8(691325),continuation:d.getUint8(691324)});
      assert.deepEqual(inputs,args);assert.deepEqual(read(691340),context.snapshot);assert.deepEqual(read(691368),context.manifest);
    }catch(e){assert.fail(name+' observation '+n+' '+e.message.slice(0,220))}
    n++;
  }
 }finally{segment.set(prior)}
 return n;
}
