import assert from 'node:assert/strict';
import {canonical} from './canonical.mjs';
import {blake3} from '@noble/hashes/blake3';
const scope='uor://sample',uri=scope+'/prisms/editor',agent=scope+'/agent',prism='editor',pattern='pat.review';
const facets={uml:{states:['Pending']}},creation={op:'create_prism',prism,uri,facets};
const fields={admissionController:{specVersion:'1.52.0'},simdLoweringContract:{requiredFacetMask:7}};
const signed=value=>({...value,kappa:'blake3:'+Buffer.from(blake3(Buffer.from(canonical(value)))).toString('hex')});
const payload=(op,data)=>({op,payload:data});
const ops=[creation,{op:'upsert_facet',prism,facet:'opl',value:{objects:['Request']}},
 {op:'upsert_concern',prism,payload:{id:'risk',summary:'Check edit'}},
 {op:'upsert_desired_state',prism,payload:{state:'Approved'}},
 payload('upsert_organization',{uri:scope,name:'Team',steward:agent}),
 payload('upsert_role_binding',{subject:agent,resourceUri:uri,role:'operator'}),
 payload('upsert_policy',{id:'private',prefix:scope,mode:'permit'}),
 {op:'upsert_resource',uri,kind:'model',spec:facets,owner:agent},
 {op:'archive_resource',uri},payload('upsert_adr',{id:'adr-1',title:'Record'}),
 payload('induce_pattern',{id:pattern,metaShape:{name:'Check'}}),
 payload('record_otel_signal',{id:'event',severity:'INFO'}),
 payload('put_agent_storage',{key:'draft',agentUri:agent,value:{name:'first'}}),
 payload('send_agent_message',{to:agent,body:{text:'review'}}),
 payload('subscribe_resource',{uri,active:false}),payload('delete_agent_storage',{key:'draft',agentUri:agent})];
export function examples(){
 const scenarios=[[],...ops.map(op=>[op]),...ops.map((_,i)=>ops.slice(0,i+1)),ops.concat(ops),[null,{},'skip',{op:'unknown'}]];
 const extra=[
 {op:'create_prism',payload:{name:prism,u:uri,operator:agent,f:facets,visibility:'private',organization:scope}},
 {op:'upsert_facet',prism,f:'opl',payload:{id:'graph'}},
 {op:'upsert_organization',u:scope,title:'A',domains:['alpha']},
 {op:'upsert_role_binding',id:'q',s:agent,uri,r:'owner'},
 {op:'upsert_resource',u:'urn:data',k:'test',payload:{code:'value'}},
 {op:'upsert_policy',name:'plan',prefix:scope,mode:'deny'},
 {op:'upsert_adr',id:'root',mode:'ok'}, {op:'induce_pattern',pattern:'uor://uor/patterns/validated/review'},
 {op:'record_otel_signal',id:'sample'}, {op:'put_agent_storage',uri:agent+'/storage/pinned',value:false},
 {op:'subscribe_resource',payload:{uri}}, {op:'send_agent_message',payload:{body:'test'}},
 {op:'put_agent_storage',key:'second',payload:{text:'body'}}, {op:'delete_agent_storage',key:'second'}];
 scenarios.push(extra,...extra.map(op=>[op]));
 return scenarios.map(changes=>structuredClone([fields,changes]));
}
export function requests(){
 const workspace={revision:'a',version:'1.9.3',workspace:{uri:scope},prismSummaries:[{prism,facetBitmask:7}],simdLoweringContract:{requiredFacetMask:7,facetBits:{uml:1,opl:2,flow:4}}};
 const admissionState={adjacencyRows:[0],sha256:'sample'};
 const operations=[ops[2]];
 const args={operations,expectedRevision:'a'};
 return [
   {variables:args},{variables:{...args,summary:'Review',targetVersion:'2.0.0',stagedArtifacts:[{uuid:'ref'}]}},
   {variables:{delta:operations,rev:'a',v:'2.1.0',note:'Review'},query:'query { prepare(operations: $delta, expectedRevision: $rev, targetVersion: $v, summary: $note) }'},
   {variables:{...args,expectedRevision:'stale'}},{variables:{operations:[]}},{variables:args,reader:{uri:'uor://unrelated',role:'viewer',authorizedResources:['uor://*']}}
 ].map(item=>structuredClone({workspace,admissionState,...item}));
}
export function inspectWorkspace(memory,store,get,lookup){
 let n=0;
 const apply=(root,changes)=>{
  const inputs=structuredClone(changes);
  lookup('workspace.apply')(store(root),store(inputs));
  assert.deepEqual(inputs,changes,'workspace.apply observation '+n++);
  return root;
 };
 const shape={organizations:[],roleBindings:[],resources:{},policies:[],prisms:{},adrs:{},patterns:{},prismSummaries:[]};
 const check=(x,y)=>assert.deepEqual(x,y,'workspace.apply observation '+n++);
 check(apply({},[]),shape);
 check(apply({organizations:'bad',policies:null,resources:[],adrs:7},[{},null]),shape);
 const root=apply(structuredClone(fields),ops.slice(0,-1));
 const created=signed({kind:'Prism',prism,uri,organization:'uor://uor.foundation',visibility:'public',operator:uri+'/operator',facets,facetBitmask:7,concerns:{}});
 check(root.prisms[prism],{...created,facets:{...facets,opl:{objects:['Request']}},concerns:{risk:ops[2].payload},desiredState:{state:'Approved'}});
 check(root.prismSummaries,[{prism,uri,organization:created.organization,operator:created.operator,facetBitmask:7,
    patternSignature:'uor://uor/patterns/validated/operator',complete:true,inSpec:true,admissionSpecVersion:'1.52.0'}]);
 check(root.organizations,[signed({uri:scope,name:'Team',title:'Team',steward:agent,visibility:'public',memberCount:1,containerCount:0,domains:[]})]);
 check(root.roleBindings,[{id:agent+'@'+uri,subject:agent,resourceUri:uri,role:'operator'}]);
 check(root.policies,[signed({id:'private',resourcePrefix:scope,effect:'permit'})]);
 check(root.resources[uri],{...signed({uri,kind:'model',organization:scope,owner:agent,visibility:'public',spec:facets,archived:false}),archived:true});
 check(root.adrs['adr-1'],signed({...ops[9].payload,kind:'ArchitecturalDecisionRecord'}));
 check(root.patterns[pattern],signed({id:pattern,kind:'ValidatedPattern',patternClass:'validated-pattern',inducedFrom:'uor.meta-pattern.v1',uri:'uor://uor/patterns/validated/review',metaShape:{name:'Check'}}));
 check(root.otelSignals.event,signed({...ops[11].payload,kind:'OtelSignal'}));
 const location=agent+'/storage/draft';
 check(root.agentStorage[location],signed({kind:'AgentStorageEntry',uri:location,agentUri:agent,key:'draft',value:{name:'first'}}));
 check(root.agentInbox,[signed({...ops[13].payload,kind:'AgentMessage'})]);
 check(root.agentSubscriptions[uri],{kind:'ResourceSubscription',uri,active:false});
 root.policies[0].retain='untouched';
 apply(root,[ops.at(-1),payload('upsert_policy',{id:'private',prefix:scope,mode:'deny'}),payload('subscribe_resource',{uri})]);
 check(root.agentStorage,{});check(root.agentSubscriptions[uri].active,true);
 check(root.policies,[{...signed({id:'private',resourcePrefix:scope,effect:'deny'}),retain:'untouched'}]);
 const protectedRoot=structuredClone(root);
 for(const id of ['__proto__','prototype','constructor']){
   apply(root,[{op:'create_prism',prism:id,uri},{op:'upsert_facet',prism,facet:id,value:true},payload('upsert_adr',{id})]);
   check(root,protectedRoot);
 }
 const restore=new Uint8Array(memory.buffer,691268,124),saved=restore.slice(),view=new DataView(memory.buffer);
 try{
   for(const [i,context]of requests().entries()){
     restore.fill(0);
     for(const [key,at]of Object.entries({workspace:691336,query:691352,variables:691344,reader:691348,admissionState:691380}))view.setInt32(at,store(context[key]),true);
     const effect=get(lookup('release.prepareDelta')()),pending=get(view.getInt32(691376,true));
     const label='release.prepareDelta observation '+n+++' context '+i;
     assert.equal(effect?.op,i<3?'sha256':'respond',label);
     assert.equal(view.getUint8(691324),i<3?9:0,label);
     if(i<3){
       const operations=[ops[2]],version=['1.10.0','2.0.0','2.1.0'][i];
       assert.equal(effect.text,canonical({baseRevision:'a',operations}));
       assert.deepEqual(pending,{predCore:{type:'uor.graph.delta-candidate.v1',namespace:scope,expectedRevision:'a',
          targetVersion:version,summary:i?'Review':'Prism Delta',operations,...(i===1?{stagedArtifacts:[{uuid:'ref'}]}:{})},
          nsUri:scope,targetVersion:version,kernelSha256:'sample'});
     }else{
       assert.equal(pending,null);
       assert.equal(effect.status,i===5?403:200);
       if(i===3)assert.match(effect.body,/BASE_REVISION_MISMATCH/);
     }
   }
 }finally{restore.set(saved)}
 return n;
}
