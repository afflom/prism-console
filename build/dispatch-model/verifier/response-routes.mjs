import assert from 'node:assert/strict';
const addresses={incoming:1462452,requestId:1462484,operations:1462448,appArgs:1462456,pendingUri:1462272,mediaOperation:1462380,mediaReceipt:1462384,accept:1462416,flowRecord:1462400,delta:1462300,staged:1462488,ruleTable:1462440,controlPlane:1462404};
export function initialize(memory,store,state){
 const d=new DataView(memory.buffer);
 for(const [key,address]of Object.entries(addresses)) d.setInt32(address,store(structuredClone(state[key])),true);
 d.setUint8(1462408,+!!state.mediaPending);
 d.setInt32(1462396,state.mask??0,true);
 d.setInt32(1462436,state.phase,true);
}
export function readResponse(memory,get){
 const d=new DataView(memory.buffer),read=a=>d.getInt32(a,true);
 return {mode:read(1462436),route:read(1462468),strict:d.getUint8(1462316),mask:read(1462396),media:d.getUint8(1462408),receipt:get(read(1462384)),operation:get(read(1462380)),rules:get(read(1462440)),ops:get(read(1462492)),artifacts:get(read(1462224))};
}
const groups={rules:[16,18,42,63,64],catalog:[17,30,36],causal:[19],artifact:[20],snapshot:[22],context:[31],media:[32],preview:[33],surface:[37],flow:[38],documents:[39],runtime:[49,50],plane:[51]};
export const services=Object.keys(groups).map(k=>'response.'+k);
const parsed=r=>JSON.parse(r.body),value=r=>parsed(r).result.structuredContent;
const doc=x=>({ok:true,bodyText:JSON.stringify(x)}),batch=(...values)=>({results:values.map(doc)});
const prism={prism:'prism-shell',uri:'uor://example/shell',route:'#home'},ui={builtInPrisms:[prism]};
const media={accept:'application/uor-holo+json',pendingUri:'prism-shell'};
const operations=[{op:'upsert_concern',prism:'console-ui',payload:{id:'trial'}}],staged=[{path:'/fixture'}];
export function examples(){
 const tests=[];
 function add(phase,reply,state,check,mode=0){
   const [id,ids]=Object.entries(groups).find(([,ids])=>ids.includes(phase));
   const context={responseFixture:true,phase,incoming:{method:'GET',pathname:'/fixture'},requestId:41,...state};
   tests.push({name:'response.'+id,context,args:ids.length>1?[phase,reply]:[reply],test(r,s){
      assert.equal(s.mode,mode);check(r,s);
   }});
 }
 for(const [phase,route,strict] of [[16,1,0],[18,4,0],[42,3,1],[63,2,1]]){
   const table={ranks:[{rank:1}]},ctx={operations,staged,appArgs:{stagedArtifacts:staged},delta:{operations,stagedArtifacts:staged}};
   add(phase,doc(table),ctx,(r,s)=>{
    assert.equal(r.op,'fetch_cid_batch');assert.ok(r.paths.includes('/mcp-manifest.json'));
    assert.equal(s.route,route);assert.equal(s.strict,strict);assert.deepEqual(s.rules,table);
    assert.deepEqual(s.ops,operations);assert.deepEqual(s.artifacts,phase===16?null:staged);
   },64);
 }
 add(16,{}, {},r=>assert.equal(value(r).allPassed,false));
 add(64,{}, {},r=>assert.equal(value(r).admissible,false));
 add(17,doc({tools:[1,2]}),{},r=>{assert.equal(value(r).runtimeTools,2);assert.equal(value(r).compiled,true)});
 add(17,{}, {},r=>assert.equal(value(r).runtimeTools,33));
 add(30,doc({modelKappa:'x',authorizationServerMetadata:{issuer:'issuer'}}),{},r=>{
   const t=value(r);assert.equal(t.modelKappa,'x');assert.deepEqual(t['oauth-authorization-server'],{issuer:'issuer'});assert.equal(t.jwks,null);
 });
 add(30,{}, {},r=>assert.equal(value(r).projected,false));
 add(36,doc({verified:true}),{},r=>assert.deepEqual(value(r),{verified:true}));
 add(19,{}, {},r=>{const t=value(r);assert.equal(t.currentLogIndex,0);assert.equal(t.found,false)});
 add(20,{}, {appArgs:{path:'/fixture'}},r=>assert.equal(value(r).error,'ARTIFACT_NOT_FOUND'));
 add(22,{}, {},r=>assert.equal(r.status,404));
 add(22,doc({roleBindings:['private'],organizations:[]}),{},r=>{assert.equal(r.status,200);assert.deepEqual(parsed(r),{roleBindings:[],organizations:[]})});
 add(31,{}, {},r=>{const t=value(r);assert.equal(t.ranks,42);assert.equal(t.toolCount,33);assert.equal(t.hostToolchainRequired,true)});
 add(31,batch({ranks:[0]},{prisms:[1,2]},{tools:[3]},{standards:[]},{hostToolchainRequired:false}),{},r=>{
    const t=value(r);assert.deepEqual([t.ranks,t.prismCount,t.toolCount,t.standardCount,t.hostToolchainRequired],[1,2,1,0,false]);assert.ok(t.kappa);
 });
 for(const phase of [49,50]){
   add(phase,{},media,r=>assert.match(value(r).error,/not found/));
   add(phase,doc(ui),media,r=>assert.equal(value(r).code,'SEMANTIC_VALIDATION_FAILED'));
 }
 add(37,doc(ui),media,r=>assert.equal(value(r).rendered,true));
 add(37,{},media,r=>assert.match(value(r).error,/surface not found/));
 add(32,doc(ui),media,r=>assert.equal(value(r).rendered,true));
 for(const [reply,state,status]of [[doc(ui),{},200],[doc(ui),{mediaReceipt:'invalid'},403],[{}, {},404],[doc(ui),{accept:'invalid/type'},406]]){
   add(32,reply,{...media,mediaPending:true,...state},(r,s)=>{
     assert.equal(r.status,status);assert.equal(s.media,0);assert.equal(s.receipt,null);
     if(status===200){assert.equal(parsed(r).prism,prism.prism);assert.equal(r.headers['x-uor-emission-verified'],'true')}
     if(status===403)assert.equal(parsed(r).code,'UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN');
   });
 }
 for(const [path,ok,status]of [['/media',true,200],['/sw.js',false,422],['/.well-known/oauth-authorization-server',true,200]]){
   add(33,batch(ui),{appArgs:{requests:[{path}]}},r=>{
     const t=value(r);assert.equal(t.previewed,ok);assert.equal(t.results[0].status,status);assert.equal(t.otelTrace.ruleTableRankCount,42);
   });
 }
 const flow={id:'fixture'};
 add(38,{}, {},r=>assert.equal(value(r).code,'FLOW_CACHE_EXPIRED_PROVIDE_FLOW_STATE'));
 add(38,{}, {mediaOperation:'put_flow',flowRecord:flow},(r,s)=>{assert.deepEqual(value(r),flow);assert.equal(s.operation,null)});
 add(38,{}, {mediaOperation:'del_flow'},r=>assert.equal(value(r).deleted,true));
 for(const saved of [flow,JSON.stringify(flow)])add(38,{value:saved,hit:true},{},r=>assert.deepEqual(value(r),flow));
 add(38,{value:flow,hit:true},{mediaOperation:'advance_flow',mediaReceipt:'checkpoint'},(r,s)=>{
   assert.equal(r.op,'cache_set');assert.equal(r.key,'checkpoint');assert.equal(r.ttlSec,86400);assert.equal(s.operation,'put_flow');
 },38);
 const names=['runtimeCapabilities','mediaProjections','emissionPolicy','flowControlModel'];
 for(let mask=0;mask<16;mask++){
    const selected=names.filter((_,i)=>mask&(1<<i));
    const expected=Object.fromEntries(selected.map((k,i)=>[k,{position:i}]));
    add(39,batch(...Object.values(expected)),{mask},(r,s)=>{assert.deepEqual(value(r),expected);assert.equal(s.mask,0)});
 }
 add(51,{}, {},r=>assert.equal(value(r).code,'REBUILD_WORKSPACE_REQUIRED'));
 return tests;
}
export function inspectResponses(memory,store,get,lookup){
 const segment=new Uint8Array(memory.buffer,1462160,360),prior=segment.slice();
 let n=0;
 try{
  for(const {args,name,test,context} of examples()){
   segment.fill(0);initialize(memory,store,context);
   const inputs=structuredClone(args),output=get(lookup(name)(...inputs.map(x=>store(x))));
   try{test(output,readResponse(memory,get));assert.deepEqual(inputs,args)}
   catch(e){assert.fail(name+' observation '+n+' '+e.message.slice(0,340))}
   n++;
  }
 }finally{segment.set(prior)}
 return n;
}
