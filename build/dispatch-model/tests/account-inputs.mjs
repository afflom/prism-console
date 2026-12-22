export function accountInputs(){
 const rows=[];
 const own='uor://mira',other='uor://rowan',user={owner:own},pk=Buffer.alloc(32,3).toString('base64url');
 const add=(field,input={},state={},headers={},external=false)=>{
  for(const direct of [0,1]){
   const variables=external?input:{input};
   const query='query { '+field+(external?'('+Object.keys(input).map(k=>k+':$'+k).join(',')+')':'(input:$input)')+' }';
   const args={query,variables};
   const msg=direct?args:{id:73,jsonrpc:'2.0',method:'tools/call',params:{name:'execute_graphql',arguments:args}};
   const request={pathname:direct?'/graphql':'/mcp',method:'POST',headers,bodyText:JSON.stringify(msg)};
   rows.push({request,query,direct,variables,...state});
  }
 };
 for(const field of ['checkHandleAvailability','prepareAccountEnrollmentStatement']){
  for(const handle of [null,'','a','123','uor','Ava','mira','uor://mira','mira--nova','1_member','abc_123','a'.repeat(33)])add(field,{handle,publicKeyRaw:pk});
  for(const visibility of ['public','everyone','none'])add(field,{handle:'mira',publicKeyRaw:pk,visibility,displayName:'Mira'});
 }
 for(const field of ['prepareAccountUpdateStatement','updateUserAccount','userAccount','workspaceDrafts','dismissWorkspaceDraft','workspaceDraftArtifact','prepareNamespaceCommitStatement','publishNamespaceCommit']){
  for(const state of [{},user,{sovereign:true},{oidc:true},{grant:true},{owner:other}])add(field,{},state);
 }
 const make=(kind,predicate)=>({publicKeyRaw:pk,signatureBase64:'fixture',payloadBase64:Buffer.from(JSON.stringify({predicateType:'https://uor.foundation/predicates/'+kind+'/v1',predicate})).toString('base64')});
 const pred={handle:'mira',subject:own,publicKeyRaw:pk};
 for(const field of ['registerUserAccount','updateUserAccount','publishNamespaceCommit']){
  for(const dsseEnvelope of [null,{},[],{publicKeyRaw:pk,signatureBase64:'fixture',payloadBase64:'e30='},make('user-account',{}),make('user-account',pred),make('user-account',{...pred,subject:other}),make('namespace-commit',{namespace:own}),make('namespace-commit',{namespace:other})])add(field,{dsseEnvelope,linkProofs:[{}],draftId:'a'},user);
 }
 for(const data of [{draftId:'doc'},{draftId:'doc',path:'/a.json',chunkIndex:2}])for(const field of ['workspaceDraftArtifact','dismissWorkspaceDraft'])add(field,data,user);
 for(const input of [{namespace:own},{namespace:other},{namespace:'uor://uor'},{namespace:own,operations:[{}]},{namespace:own,prismModel:{}},{prismModel:{uri:own+'/draft'}}])add('prepareNamespaceCommitStatement',input,user);
 add('prepareAccountUpdateStatement',{profile:{},agents:[],onboardingSkips:['bad','profile'],linkedIdentities:[{}],linkProofs:[{}]},user);
 for(const [field,key,value]of [['resolveResource','uri',own+'/profile'],['resolveResource','uri',own+'/app'],['resolveResource','uri',own+'/agents/app'],['workspace','namespace',own],['namespacePrisms','namespace',own],['userAgents','ownerAlias','mira'],['policies','owner',own]]){
   for(const [state,headers]of [[{},{}],[{}, {authorization:'Bearer uor1.fake'}],[{}, {'x-uor-capability':'invalid'}],[user,{}],[{owner:other},{}],[{grant:true},{}]])add(field,{[key]:value},state,headers,true);
 }
 return rows;
}
