export function graphqlInputs(){
 const rows=[];
 function add(text,variables={},options={}){
  for(const direct of [0,1]){
   const query=text.startsWith('mutation')?text:'query { '+text+' }';
   const args={query,variables};
   const msg=direct?args:{id:73,jsonrpc:'2.0',method:'tools/call',params:{name:'execute_graphql',arguments:args}};
   const request={pathname:direct?'/graphql':'/mcp',method:'POST',headers:{},bodyText:JSON.stringify(msg)};
   rows.push({query,request,variables,direct,...options});
  }
 }
 const columns=['runtimeCapabilities','mediaProjections','emissionPolicy','flowControlModel'];
 for(let mask=1;mask<16;mask++)add(columns.filter((_,i)=>mask>>i&1).join(' '));
 for(const name of ['createFlowRun','getFlowRun','advanceFlowRun','verifyEmissionReceipt','emitConsoleSurface','emitPrismMedia','renderPrismMedia','modelPrismGraph','evalPrismRule','compilePrismWasm','synthesizeControlPlane','encodeUorcStage','prepareKernelHead','prepareReleaseDelta','emitStagedRelease','verifyPrismStandards','replayPrismVectors','runtimeCapabilities verifyPrismStandards','unrecognized','getReleaseStatus','preparePromotionStatement','prepareReleaseApprovalStatement','prepareArtifactCountersignStatement','releaseSigningPayloads','releaseProposals','mutation { runtimeCapabilities }']){
  add(name);
 }
 for(const name of ['emitConsoleSurface','emitPrismMedia','renderPrismMedia','compilePrismWasm']){
   for(const prismUri of ['uor://mira/project','uor://prism/prisms/compiler','uor://prism/prisms/shell','uor://prism/prisms/settings']){
     add(name+'(input:$input)',{input:{prismUri,accept:'text/html'}});
   }
   add(name+'(input:$input)',{input:{prismModel:{},prismUri:'uor://mira/project'}});
 }
 for(const [name,inputs]of Object.entries({
    createFlowRun:[{steps:[],initialCredits:2},{steps:[{stepId:'a'}]},{steps:[{},{}]}],
    getFlowRun:[{flowState:{}},{flowId:'abc'}],advanceFlowRun:[{flowState:{},event:{type:'checkpoint'}},{event:{}}],
    verifyEmissionReceipt:[{receipt:{},contentText:'abc'}],modelPrismGraph:[{action:'validate_completeness',prismModel:{}}],
    evalPrismRule:[{ruleExpr:'true',context:{}}],encodeUorcStage:[{path:'/x.json',contentText:'{"v":"α"}'}],
    prepareKernelHead:[{kernelSha256:'ab'.repeat(32),kernelBlake3:'d',bytes:43,kernelChunks:[{}],requiredChunkTags:['x']}],
    prepareReleaseDelta:[{summary:'s',targetVersion:'1.52.0',operations:[{}],stagedArtifacts:[]}],
    emitStagedRelease:[{artifacts:[{}],maxChunkBytes:4200}]})){
   for(const input of inputs)add(name+'(input:$input)',{input});
 }
 for(const name of ['stageReleaseArtifact','submitGraphDelta','deployApprovedRelease','submitReleaseSignature','prepareGraphDeltaStatement','evaluateGraphDelta']){
   add('mutation { '+name+' }');
   const keys=name==='evaluateGraphDelta'||name==='prepareGraphDeltaStatement'?{operations:[{}],stagedArtifacts:[]}:{dsseEnvelope:{payload:'fixture'}};
   add('mutation { '+name+'('+Object.keys(keys).map(k=>k+':$'+k).join(',')+') }',keys);
 }
 for(const name of ['checkHandleAvailability','workspaceDrafts','dismissWorkspaceDraft','workspaceDraftArtifact','workspace','namespacePrisms','userAgents','resolveResource'])add(name);
 return rows;
}
