// Hand-written selector fixtures. Each model is reduced to the fields needed
// by the contract so an accidental dependency on the full workspace fails.
export function inputExamples(serialized=false){
 const rows=[],push=(name,source,want,service='other')=>rows.push(['modelInput',[source,service,name],want]);
 const file=(name,data)=>({models:{[name]:data}});
 const artifact=(name,data)=>file('/artifacts/'+name+'.json',data);
 const doc=value=>({kind:'document',value}),str=value=>({kind:'text',value});
 const restricted={workspaceCounts:'workspace.inventory',mcpInitialize:'mcp.initialize',operatingContext:'resource.resolve',
  publicContracts:'resource.resolve',profileSources:'resource.resolve',appExports:'app.compile'};
 for(const key of [...Object.keys(restricted),'constructor','undefinedModel'])push(key,{},'UNKNOWN_PROJECTION_MODEL');
 const manifest={'/mcp-manifest.json':{machineJourneys:[1,2],initialize:{id:'run'}},'/artifacts/uorc-rule-table-v1.json':{ranks:[1]}};
 push('workspaceCounts',{models:manifest},doc({machineJourneysCount:2,rankCount:1}),restricted.workspaceCounts);
 push('workspaceCounts',{},'INVALID_WORKSPACE_INVENTORY',restricted.workspaceCounts);
 push('mcpInitialize',{models:manifest},doc({id:'run'}),restricted.mcpInitialize);
 push('mcpInitialize',{},'INVALID_MCP_INITIALIZE',restricted.mcpInitialize);
 for(const [key,kind] of Object.entries({operatingContext:'context',publicContracts:'contracts',appExports:'exports'}))push(key,{},{kind},restricted[key]);
 const profileSources=['certificate','federated','sovereign'];
 function profile(names,want,fallback='anonymous'){push('profileSources',{runtime:{agentContext:{profileSources:names,fallback}}},want,restricted.profileSources)}
 profile(profileSources,doc(profileSources));profile(profileSources,'INVALID_PRINCIPAL_RESOLUTION','other');
 profile([profileSources[0],profileSources[1],profileSources[0]],'INVALID_PRINCIPAL_RESOLUTION');
 profile(null,'ARRAY_REQUIRED');
 push('prismIndex',file('/mcp-snapshot.json',{prisms:['prism']}),doc(['prism']));
 push('parentRevision',{parentRevision:'hash'},str('hash'));
 push('specVersion',{version:'v2'},str('v2'));
 push('identityKeys',{graph:{identityKeys:['key']}},doc(['key']));
 push('identityIssuer',{runtime:{issuer:{id:2}}},doc({id:2}));
 push('kernelVersion',artifact('edge-kernel-manifest',{admissionKernelVersion:'k2'}),str('k2'));
 for(const closureGates of [0,3,-1,1.5,'2'])push('closureGates',artifact('agent-operating-context',{closureGates}),
   Number.isInteger(closureGates)&&closureGates>=0?{kind:'number',value:closureGates}:'EXPECTED_UNSIGNED_INTEGER');
 for(const name of ['operationVocabulary','mandatoryFacets']){
   push(name,file('/mcp-manifest.json',{graphqlSchema:{[name]:['query']}}),doc(['query']));
   push(name,file('/mcp-manifest.json',{graphqlSchema:{[name]:[]}}),'MISSING_GRAPH_CONTRACT');
 }
 for(const name of ['selfClientMetadata','protectedResourceMetadata','authorizationServerMetadata','openidConfiguration','jwks']){
   push(name,artifact('oauth-protocol-model',{[name]:{key:name}}),doc({key:name}));
   push(name,artifact('oauth-protocol-model',{[name]:[]}), 'MISSING_PROTOCOL_DEFINITION');
 }
 const credits={minCredits:1,initialCredits:32,maxCredits:128,defaultRetryAfterSec:2,deadlineBudgetMs:2000,
   honorRfc9110RetryAfter:true,additiveIncrease:1,multiplicativeDecreaseFactor:0.5,circuitBreakerFailureThreshold:128};
 function flow(patch,error,initialState='Queued'){
   const value={initialState,backpressurePolicy:{...credits,...patch}};
   push('flowControl',artifact('flow-control-model',value),error??doc(value));
 }
 flow({});flow({initialCredits:1,maxCredits:1,circuitBreakerFailureThreshold:1});
 for(const patch of [{minCredits:0},{minCredits:33},{initialCredits:129},{maxCredits:129},{defaultRetryAfterSec:0},
  {deadlineBudgetMs:1999},{honorRfc9110RetryAfter:1},{additiveIncrease:0},{multiplicativeDecreaseFactor:'0.5'},
  {multiplicativeDecreaseFactor:0.25},{circuitBreakerFailureThreshold:0},{circuitBreakerFailureThreshold:129}])flow(patch,'INVALID_FLOW_CREDIT_POLICY');
 flow({},'INVALID_FLOW_CREDIT_POLICY','Ready');
 for(const patch of [{minCredits:1.5},{initialCredits:-1},{maxCredits:'128'},{deadlineBudgetMs:null}])flow(patch,'EXPECTED_UNSIGNED_INTEGER');
 const ext={validatorPackage:'lib',validatorKind:'js',validatorIntegrity:'proof'};
 const builtin={validatorPackage:'internal',validatorKind:'w3c-wasm-portable-no-sign-ext'};
 const entries=[{id:'external',...ext,private:1},{id:'internal',...builtin,validatorIntegrity:'omit'}];
 for(const name of ['validatorBindings','standardIds']){
   const catalog=(standards,want)=>push(name,artifact('standards-catalog',{standards}),want);
   catalog(entries,doc(name==='standardIds'?['external','internal']:{external:ext,internal:builtin}));
   catalog([], 'EMPTY_STANDARDS_CATALOG');catalog({},'ARRAY_REQUIRED');
   catalog([entries[0],entries[0]],'INVALID_STANDARD_ID');
   for(const id of ['','__proto__','constructor',4])catalog([{id,...ext}],'INVALID_STANDARD_ID');
   for(const patch of [{validatorIntegrity:''},{validatorPackage:'prototype'},{validatorKind:null}])catalog([{...entries[0],...patch}],'MISSING_VALIDATOR_BINDING');
 }
 if(serialized)for(const row of rows){
   if(row[2]?.kind==='document')row[2]=doc(JSON.stringify(row[2].value));
   else if(['context','contracts','exports'].includes(row[2]?.kind))row[2]='ARRAY_REQUIRED';
 }
 return rows;
}
