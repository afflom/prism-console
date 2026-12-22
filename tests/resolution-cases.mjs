export function resourceCases(sample){
 const root='uor://uor/',uri=root+'org',priv=root+'private',prism=root+'prisms/demo',reader={uri:'uor://example'};
 const ws={workspace:'demo',revision:'head',version:'1.52.0',admissionController:{pinnedStandards:'|hello|world|'},
   organizations:[{uri,details:'public'},{uri:root+'closed',visibility:'private'}],
   resources:{[priv]:{uri:priv,visibility:'private',owner:'uor://other'},[root+'file']:{uri:root+'file'},
      [root+'archive']:{archived:true},[uri]:{archived:true}},
   adrs:{'adr-1':{id:'adr-1'}},patterns:{'pat.first':{id:'pat.first',title:'one'}},
   prisms:{demo:{uri:prism,revision:12}},prismSummaries:[{prism:'summary'},{prism:'demo',uri:prism}],
   otelSignals:[{sample:1}],agentSubscriptions:{channel:'local'}};
 const address='uor://example/agents/test';
 ws.agentStorage={[address+'/storage/a']:{content:'one'},[address+'/storage/b/c']:{content:'two'},[address+'/other']:{}};
 ws.agentInbox=[{to:'*',id:'all'},{to:address,id:'target'},{to:address+'2',id:'miss'}];
 const artifact={mcpResourceUri:root+'blob',name:'asset'};
 for(const path of ['containers','org','file','closed','archive','private','blob','unknown','prisms/demo','patterns','prisms/patterns','patterns/meta/renormalization-cell',
    'adrs','adrs/','adrs/adr-1','adrs/unknown','prisms/otel','standards/hello','standards/unknown','patterns/validated/first','patterns/anti/test','patterns/validated/missing',
    'prisms/admission/operator','prisms/demo/operator','prisms/summary/operator','prisms/missing/operator','prisms/summary','containers/prisms/summary'])
    sample(153,[ws,root+path],{artifactIndex:{artifacts:[artifact]}});
 for(const ref of [null,'','#uor/file','#uor/org','uor://prism/prisms/admission/operator','uor://uor.foundation/prisms/demo/operator','uor://other/prisms/demo/operator'])
    sample(153,[ws,ref],{});
 for(const part of ['profile','storage','storage/a','storage/not-found','inbox','subscriptions','unknown'])
   for(const context of [{},{reader}])sample(153,[ws,address+'/'+part],context);
 for(const ref of [uri,prism,root+'prisms/otel',root+'patterns',root+'adrs',root+'containers',address+'/profile',address+'/inbox',address+'/storage',address+'/subscriptions'])
   sample(153,[{},ref],{});
}
