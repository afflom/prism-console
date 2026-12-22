export const context={"edge.actorOwner": 1462220, "edge.actorUri": 1462212, "edge.authRpc": 1462308, "edge.draftKey": 1462280, "edge.draftPath": 1462344, "edge.draftRevision": 1462412, "edge.graphField": 1462388, "edge.oidcProvider": 1462168, "edge.oidcSubject": 1462172, "edge.operations": 1462448, "edge.pendingRpc": 1462268, "edge.pendingUri": 1462272, "edge.providerProofs": 1462256, "edge.scope": 1462364,"edge.bearerClaims": 1462232, "edge.bearerPayload": 1462336, "edge.bearerSig": 1462264, "edge.capability": 1462496, "edge.clientRequest": 1462508, "edge.discoveryMethod": 1462372, "edge.discoveryParams": 1462376, "edge.handle": 1462252, "edge.lookupUri": 1462356, "edge.namespaceBody": 1462504, "edge.namespaceEnvelope": 1462472, "edge.namespaceTarget": 1462200, "edge.originalBody": 1462204, "edge.owner": 1462312, "edge.pendingIdentity": 1462292, "edge.pendingRelease": 1462184, "edge.proposedAccount": 1462284, "edge.publicKey": 1462164, "edge.recentCommits": 1462192, "edge.requestId": 1462484, "edge.resolvedKey": 1462512, "edge.revision": 1462260, "edge.savedQuery": 1462208, "edge.savedVariables": 1462304, "edge.statement": 1462160, "edge.verifier": 1462296,"edge.accept": 1462416, "edge.appArgs": 1462456, "edge.controlPlane": 1462404, "edge.flowRecord": 1462400, "edge.mediaOperation": 1462380, "edge.mediaReceipt": 1462384,proposalEnvelope:1462444,"namespaceTarget": 1462200, "recentCommits": 1462192, "namespaceSubject": 1462476, "namespaceArgs": 1462456, "namespaceMedia": 1462188, "mediaOperation": 1462380, "namespaceVisibility": 1462480, "namespaceCommit": 1462328,"certificates": 691372, "unverified": 691296, "chunkRequests": 691308, "fallbackDocument": 691320,ruleTable:1462440,requestedOperations:1462448,requestedArtifacts:1462488,stagedWitness:1462224,pendingDelta:1462300,relayQuery:1462460,sessionAccount:1462276,clientRequest:1462508,pendingProof:1462500,pendingRelease:1462184,pendingUri:1462272,pendingRpc:1462268,savedQuery:1462208,savedVariables:1462304,delegationRequest:691316,proposedAccount:1462284,providerProofs:1462256,imperativeKeys:691288,incomingVariables:1462464,incoming:1462452,actorUri:1462212,actorRole:1462176,actorOwner:1462220,publisherUri:1462352,publisherEmail:1462240,lookupUri:1462356,lookupKey:1462280,pendingStatement:1462160,pendingPublicKey:1462164,manifest:691368,artifactIndex:691292,workspaceDigest:691284,query:691352,variables:691344,artifactReference:691300,directGraph:1462320,graphField:1462388,responseName:691280,httpRequest:691328,rpcRequest:691332,workspace:691336,releaseState:691376,admissionState:691380,reader:691348,resolvedKey:1462512,draftParameters:1462232,snapshot:691340,directory:691356,operations:1462492,session:691304,gatewayId:691360,requestId:1462484,publication:691364};
export const bits={"edge.discoveryAuthorized": 1462324, "edge.omitAuthorization": 1462216, "edge.reenter": 1462428,"edge.mediaPending": 1462408,strictAdmission:1462316,verifiedRequest:1462409,verifiedGrant:1462288,agentsMerged:1462392,filterUserScope:1462368,refreshGrant:1462340,verifiedOidc:1462236,oauthSession:1462332,actorDelegated:1462244,viaResource:691312,graphRoute:1462348,resetCache:1462360,cacheCleared:1462393};
const integers={admissionRoute:1462468,metadataKind:1462424,namespaceOperation:1462196,expectedArtifacts:1462432,'edge.mask':1462396,'edge.accountAction':1462228,'edge.savedTransport':1462420,'edge.accountProof':1462248,'edge.chunk':1134476,'edge.direct':1462320,'edge.phase':1462436};
const booleans={relayDirect:1462516,savedGraph:1462420,directMode:1462320,proposalRead:691372};
const octets={ledgerPhase:691324,operationCode:691325};
const groups=[
 ['word','handle',context],['byte','lowBit',bits],['word','integer',integers],
 ['word','nonzero',booleans],['byte','integer',octets],['byte','boolean',{omitAuthorization:1462216}],
 ['word','guarded',{verifiedCapability:1462496}]
];
export const cells=Object.fromEntries(groups.flatMap(([kind,,items])=>Object.entries(items).map(([name,pos])=>[name,[kind,pos]])));
export function examples(){
 const rows=[];
 function read(name,want,table={[name]:cells[name]},f={context:[name]}){rows.push(['contextPlan',[f,name,table],want])}
 for(const [kind,conversion,group]of groups)for(const [name,offset]of Object.entries(group)){
   const want={kind,offset,conversion};
   const table={[name]:cells[name]};
   if(conversion==='guarded'){want.guard=1462288;table.verifiedGrant=cells.verifiedGrant}
   read(name,want,table);
 }
 read('clock',{kind:'clock'},{});
 for(const name of ['compileId','compileRecord','compileArgs','compileIndex']){
   const flag=name==='compileIndex',offset=12564182;
   read(name,{kind:flag?'byte':'word',conversion:flag?'boolean':'handle',offset},{},{context:[name],changes:{[name]:[flag?'flag':'handle',offset]}});
 }
 read('workspace','UNDECLARED_RUNTIME_CONTEXT',cells,{context:[]});
 read('prototype','UNDECLARED_RUNTIME_CONTEXT',{});
 read('unknown','UNKNOWN_RUNTIME_CONTEXT',{});
 for(const cell of [null,[],['word',0],['word',2097149],['word','1'],['byte',1462200],['word',4,5]])read('workspace','INVALID_CONTEXT_BINDING',{workspace:cell});
 read('compileIndex','INVALID_CONTEXT_BINDING',{},{context:['compileIndex'],changes:{compileIndex:['handle',21]}});
 read('verifiedCapability','INVALID_CONTEXT_GUARD');
 const f={layouts:['phase'],changes:{mode:{next:123},value:['handle',52],ok:['word',56],count:['number',60],set:['flag',64],code:['byte',65],payload:['body',0]}};
 const table={'edge.phase':['word',1462436]};
 function write(fields,want,fn=f,slots=table){rows.push(['transitionPlan',[fn,[fields,'return'],slots],want])}
 write({count:8,mode:'next',payload:{x:2},ok:true,value:['item'],code:12,set:false},[
  {kind:'word',offset:60,conversion:'integer',value:8},{kind:'continuation',offset:1462436,tag:123},
  {kind:'body',value:{x:2}},{kind:'word',offset:56,conversion:'boolean',value:true},
  {kind:'word',offset:52,conversion:'handle',value:['item']},{kind:'byte',offset:65,conversion:'integer',value:12},
  {kind:'byte',offset:64,conversion:'boolean',value:false}
 ]);
 write({},[]);
 write({ok:false},'INVALID_TRANSITION',{...f,layouts:[]});
 write({other:1},'UNDECLARED_TRANSITION');
 write({mode:2},'INVALID_CONTINUATION');
 write({mode:'constructor'},'INVALID_CONTINUATION');
 write({mode:'unknown'},'EXPECTED_UNSIGNED_INTEGER');
 write({mode:'next'},'INVALID_TRANSITION',f,{});
 for(const slot of [['body',1],['pointer',3],['word',0],['number','2'],['byte']])write({x:2},'INVALID_TRANSITION',{...f,changes:{x:slot}});
 return rows;
}
