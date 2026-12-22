// Local fixtures for direct service calls. Standards and capability records
// here exercise the policy predicates only. They never enter a release.
export function contractCases(bundle){
 const asset=p=>JSON.parse(bundle.assets[p].bodyText);
 const model=name=>asset('/artifacts/'+name+'.json');
 const fixtures={};
 const add=(id,...cases)=>fixtures[id]=cases;
 const bind=(id,doc,...changes)=>add(id,...[()=>{},...changes].map(change=>{
    const copy=structuredClone(doc);
    change(copy);
    return [copy,[],...(id===298?['mcp-gmi']:[])];
 }),[{},[],...(id===298?['mcp-gmi']:[])]);
 const catalog=model('standards-catalog'),standards=catalog.standards.map(s=>s.id);
 const key='public',subject='uor://person',person={subject,publicKey:{raw:key}};
 const credentials={issuedCertificates:[{certificate:{subject:'uor://elsewhere',publicKey:{raw:'another'}}},{certificate:person}]};
 const grants={linkedIdentities:[{subject,verified:false,issuer:'one'},{subject,issuer:'two',verified:true}]};
 const ranks={ranks:[{rank:42,ruleExpr:{},plantedDefectVector:{}},{rank:43,ruleExpr:{},plantedDefectVector:{}},{rank:44,ruleExpr:{}},{rank:45,ruleExpr:{},plantedDefectVector:{}}]};
 const uris=['uor://person','uor://person/agents/app','uor://prism','uor://uor','uor://uor.foundation','uor://uor/containers','uor://uor/tool','uor://','',null,'https://example.org'];
 add(204,[['a','b'],'a'],[['a','b'],'b'],[['a','b'],'ab'],[{},'a'],[null,'x']);
 add(243,...[...standards,'','not-pinned','slsa.v1|semver.2.0.0',' SLSA',null].map(x=>[x]));
 add(406,...['partial','subset','custom','hand-rolled','handRolled','stub','none','manual','known',{},null].map(x=>[x]));
 add(264,[ranks,43],[ranks,46],[{},1],[{ranks:[null]},2]);
 add(267,[ranks],[{}],[{ranks:[]}],[{ranks:[{rank:43}]}]);
 add(271,[credentials,subject,key],[credentials,subject,'wrong'],[{},subject,key],[credentials,'wrong',key]);
 add(403,[credentials,key],[credentials,'another'],[credentials,''],[credentials,'not-found'],[{},'not-found']);
 add(331,[grants,'one',subject],[grants,'two',subject],[grants,'two','unknown'],[{},'two',subject]);
 for(const n of [291,304,377])add(n,...uris.map(x=>[x]));
 const ops=[[],[{uri:'uor://uor/containers'}],[{payload:{uri:subject}}],[{visibility:'private'}],[{uri:subject}],null];
 add(376,...ops.map(x=>[x]));
 add(402,...ops.map(x=>[{},null,x]),[{}, {uri:subject},[]],[{visibility:'private'},null,[]],[{visibility:'public'},{uri:subject},ops[2]]);
 add(292,[{a:'ok'},'a'],[{payload:{a:'ok'}},'a'],[{a:0},'a'],[{},'a'],[{a:[]},'a']);
 const b3='blake3:'+'7f45c6d22aa98fb1'.repeat(4),hex='1bcfb13d16e0dd50'.repeat(4);
 add(255,[{modelKappa:b3}],[{modelKappa:'invalid'}],[{a:'x',b:[1]}]);
 bind(313,[{id:'a',control:'access'},{id:'b',mitigation:'scope'}],a=>a.push({}),a=>delete a[0].control,a=>a.splice(0));
 bind(314,[{id:'a'},'b'],a=>a.push({}),a=>a.splice(0));
 bind(312,{implementationLevel:'full',conformanceStatus:'verified',standards,referencedStandards:['slsa.v1']},
   a=>a.implementationLevel='partial',a=>a.referencedStandards.push('bad'),a=>a.conformanceStatus='self-attested',
   a=>{a.standards=[];a.referencedStandards=[]});
 bind(365,model('emission-policy'),a=>a.soleOrigin='remote',a=>delete a.modelKappa,a=>a.graphicalSubmissionRequired=false);
 bind(366,model('flow-control-model'),a=>a.backpressurePolicy.honorRfc9110RetryAfter=false,a=>a.modelKappa='bad',a=>delete a.checkpointPolicy);
 bind(347,model('admission-observer-model'),a=>a.prisms.pop(),a=>a.antiPatternClasses=[],a=>a.prisms[0].operatorUri='other');
 bind(298,{type:'object',properties:{a:{type:'array',items:{type:'integer'}}}},
   a=>delete a.properties.a.items,a=>delete a.properties,a=>a.properties.b=null,a=>a.properties.b=[null],a=>a.properties.a.items={type:'object'});
 bind(297,asset('/mcp-manifest.json'),a=>a.tools=[],a=>a.tools[0].description='',a=>a.machineJourneys=[],a=>a.resources=[],
   a=>a.tools[0].inputSchema.properties.x={type:'array'},a=>a.tools[0].outputSchema={type:'object'});
 bind(344,model('oauth-protocol-model'),a=>a.authorizationServerMetadata.registration_endpoint='https://invalid.example',
   a=>a.openidConfiguration.scopes_supported.push('openid'),a=>delete a.jwks,a=>a.selfClientMetadata.redirect_uris=[],
   a=>a.authorizationServerMetadata.grant_types_supported=[],a=>a.openidConfiguration.token_endpoint_auth_methods_supported=['private_key_jwt']);
 const evidence={allPassed:true,kernelSha256:hex,kernelBundleBlake3:b3,oauthProtocolModelKappa:b3};
 const witness={...evidence,kernelSha256:bundle.manifest.sha256,verifiedCount:standards.length,specVersion:catalog.specVersion,admissionKernelVersion:catalog.admissionKernelVersion,type:'uor.standards-conformance-witness.v1',conformanceLevel:'full',handRolledValidators:false,failedChecks:0,dualVmVerified:true,catalogKappa:b3,observerModelKappa:b3,
   verifications:catalog.standards.map(({id:standardId,validatorKind,validatorIntegrity,validatorPackage})=>{
     const split=validatorPackage.lastIndexOf('@');
     return {standardId,validatorKind,validatorIntegrity,validatorRef:validatorPackage.slice(0,split),validatorVersion:validatorPackage.slice(split+1),
       conformance:'full',executionMode:standardId==='w3c.wasm-core-1.0'?'in-prism-positive-and-negative':'live-positive-and-negative',
       passedChecks:1,negativeChecks:1,failedChecks:0,artifactPath:'/fixture',artifactKappa:b3}
   })};
 bind(342,witness,a=>a.verifications=[],a=>a.verifications[1].standardId=standards[0],a=>a.verifications[3].negativeChecks=0,
   a=>a.verifications[0].validatorIntegrity='bad',a=>a.verifications[2].executionMode='self-attested',a=>a.kernelSha256='bad');
 const proof=capability=>({capability,positivePassed:true,negativePassed:true});
 const transcript={...evidence,type:'uor.capability-conformance-transcript.v1',dualVmParity:{v8Passed:true,portablePassed:true},
   realMcpSdkClient:true,clientProfilesVerified:[{clientId:'https://prism.uor.foundation/client'},{clientId:'https://client.example.org'}],
   clockSkewSecTested:[0,3601,86401,2592001],refreshRotationSucceeded:true,expiredRefreshRejected:true,expiredBearerRejected401:true,
   negativeTestsPassed:8,negativeTestsFailed:0,advertisedCapabilities:{
    grantTypesVerified:['authorization_code','refresh_token'].map(proof),authMethodsVerified:[proof('none')],scopesVerified:[proof('read')],
    discoveryEndpointsVerified:[proof('discovery')],mcpMethodsVerified:[proof('tools/list')]}};
 bind(346,transcript,a=>a.realMcpSdkClient=false,a=>a.clientProfilesVerified.pop(),a=>a.selfCimdOnly=true,a=>a.clockSkewSecTested[3]=1,
   a=>delete a.advertisedCapabilities,a=>delete a.advertisedCapabilities.authMethodsVerified,a=>a.advertisedCapabilities.grantTypesVerified.pop(),
   a=>a.advertisedCapabilities.mcpMethodsVerified[0].negativePassed=false);
 bind(364,catalog,a=>a.standards=[],a=>a.prisms=[],a=>a.standards[1].id=standards[0],a=>a.standards[0].validatorIntegrity='bad',
   a=>delete a.prisms[0].facets.api,a=>a.prisms[1].facets.uml=['unlisted'],a=>a.prisms[0].prism='outside',a=>a.policy.handRolledStandardsForbidden=false);
 return fixtures;
}
