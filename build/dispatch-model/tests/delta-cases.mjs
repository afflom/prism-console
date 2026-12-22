// Additional mixed operations and graph shapes. All names are disposable.
export function deltaCases(snapshot,state,check){
 const operation=(op,fields={},prism='otel')=>({op,prism,payload:fields});
 const claim={ste100Statement:'The system must verify each record.',lexleanClaim:'theorem test'};
 const scope='uor://uor/prisms/otel';
 const accept={...claim,pattern:'pat.account-onboarding',id:'adr-0299-sample'};
 const shape={cellBoundary:'bound',localTransitionRule:'rule',renormalizationProof:'proof',antiPatternDuals:'dual',dualStakeholderProjection:'split',lexleanSte100Statement:claim.ste100Statement};
 const incident={severity:'FATAL',violatedStandard:'ietf.rfc8032'};
 const create={name:'alpha',operator:'apply',uri:'uor://uor/prisms/alpha',facets:{humanStakeholder:true,machineStakeholder:true}};
 const extra=[
  operation('induce_pattern',{id:'pat.example',metaShape:shape,adr:claim}),
  operation('induce_pattern',{id:'pat.example',metaShape:shape}),
  operation('upsert_concern',{pattern:'pat.example'}),
  operation('upsert_adr',accept),operation('upsert_adr',{...accept,id:'adr-0001',pattern:'pat.example'}),
  operation('record_otel_signal',incident),operation('record_otel_signal',{severity:'FATAL'}),
  operation('upsert_resource',{kind:'x',uri:scope}),operation('upsert_resource',{kind:'',uri:scope}),
  operation('create_prism',create,'alpha'),operation('create_prism',{...create,operator:'none'},'alpha'),
  operation('remove_stakeholder',{},'alpha'),{op:'upsert_facet',prism:'alpha',facet:'humanStakeholder',value:true},
  operation('upsert_policy',{id:'example',prefix:scope,effect:'permit'}),
  operation('upsert_organization',{name:'Org',uri:scope}),operation('upsert_role_binding',{role:'viewer',subject:'uor://uor',resourceUri:scope}),
  operation('manual_bootstrap_deploy'),operation('other',{outOfBandAssetOverride:true,manualFileUploadFallback:true}),
  operation('remove_operator'),operation('remove_view'),operation('override_edge_asset'),
  operation('other',{summary:'scratch/suite-probe'}),operation('other',{summary:'sharedInflightPromise'}),
  operation('subscribe_resource',{uri:scope}),operation('put_agent_storage',{key:'x'}),operation('delete_agent_storage',{key:'x'}),
  operation('send_agent_message',{to:'uor://user'}),operation('other',{adr:{},pattern:'pat.example'}),
  operation('other',{pattern:'std.'}),operation('other',{pattern:'anti.sample'}),
  operation('other',{summary:'function(){return 1;}'}),operation('other',{regex:'[0]'}),
  operation('other',{pattern:'pat.example'},'unlisted'),{op:'remove_stakeholder',kind:'machine',prism:'otel'},
  {op:'upsert_facet',prism:'otel',f:'machineStakeholder',value:false},
  {op:'upsert_facet',prism:'otel',f:'machineStakeholder',value:true}
 ];
 const bits={humanStakeholder:1,machineStakeholder:2,uml:4};
 const full={...snapshot,simdLoweringContract:{requiredFacetMask:7,facetBits:bits}};
 const links={...state,adjacencyRows:full.prismSummaries.map((_,i)=>1<<((i+1)%full.prismSummaries.length))};
 for(const [i,op] of extra.entries()){
   check('extra-'+i,[op],full,full.revision,links);
   for(const j of [0,5,9,19,28,31,34])
    check('pair-'+i+'-'+j,[op,extra[j]],full,full.revision,links);
 }
 for(const n of [0,1,2,3,4,5,7,8,12,15,16,30,31,32,33]){
   const prismSummaries=Array.from({length:n},(_,i)=>({prism:i?'item'+i:'otel',facetBitmask:i===n-1?0:7}));
   const adjacencyRows=prismSummaries.map((_,i)=>1<<((i+1)%n));
   const s={...full,prismSummaries};
   check('links-'+n,[extra[33],extra[34]],s,s.revision,{adjacencyRows});
   check('create-'+n,[extra[9],extra[11],extra[12]],s,s.revision,{adjacencyRows});
   check('remove-'+n,[extra[34],extra[35]],s,s.revision,{adjacencyRows});
 }
}
