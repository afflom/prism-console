export function reviewCases(sample,doc){
 const workspace={revision:'p1',version:'1.51.0',roleBindings:[],prisms:{}};
 const reader={uri:'uor://reviewer',isMaintainer:true,role:'maintainer',publicKeyRaw:'test'};
 const candidate={uuid:'candidate',predicate:{releaseKappa:'k1',expectedRevision:'p1',candidateRevision:'c2',targetVersion:'1.52.0',
   operations:[{op:'upsert_concern',prism:'otel',payload:{id:'test',summary:'Disposable record'}}]}};
 const directory={candidates:[candidate],approvals:[{isMaintainer:true,predicate:{candidateUuid:'candidate',releaseKappa:'k1'}}]};
 const bundle={signature:'signed',certificate:{publicKey:{raw:'test'}}};
 const base={workspace,reader,directory,gatewayId:18,session:'test',admissionState:{},httpRequest:{origin:'https://prism.uor.foundation'}};
 for(const fields of [{},{proposal:'k1'},{candidateUuid:'candidate',ab:{}},{candidateUuid:'candidate',ab:{...bundle,signature:null}},
    {candidateUuid:'candidate',ab:{...bundle,certificate:{publicKey:{raw:'other'}}}}])sample(163,[],{...base,variables:fields});
 for(const proof of [{approvalBundle:bundle},{proposerBundle:bundle},{ab:bundle,r:'approval'},{pb:bundle,role:'propose-and-approve'}]){
   for(const change of [{},{reader:{...reader,isMaintainer:false,role:'member'}},{workspace:{...workspace,revision:'stale'}},{directory:{...directory,approvals:[]}}])
     sample(163,[],{...base,variables:{candidateUuid:'candidate',...proof},...change});
 }
 const snapshot=JSON.parse(doc.assets['/mcp-snapshot.json'].bodyText);
 const admissionState=JSON.parse(doc.assets['/artifacts/uorc-rule-table-v1.json'].bodyText);
 const accepted=structuredClone(candidate);
 accepted.predicate.operations[0].payload.pattern='pat.independent-verifier-evidence-closure';
 accepted.predicate.expectedRevision=snapshot.revision;
 const start={...base,workspace:snapshot,snapshot,admissionState,directory:{...directory,candidates:[accepted]}};
 for(const proof of [{pb:bundle},{ab:bundle},{pb:bundle,role:'approval'},{pb:bundle,role:'propose-and-approve'}])
   sample(163,[],{...start,variables:{candidateUuid:'candidate',...proof}});
 const facts={agentUri:'uor://demo/agents/test',agentPublicKeyRaw:'k',scopes:['read'],delegationKappa:'k',role:'operator'};
 const releaseState={cand:candidate,pred:facts,stmt:candidate,au:'staged',kernelSha256:'a'.repeat(64)};
 const record=(operationCode,extra={},variables={})=>sample(172,['result',4003],{...base,operationCode,releaseState:{...releaseState,...extra},variables});
 for(const code of [0,9,10,11,12,13,14,15,16,17,18,19,20,21,22,255])record(code);
 record(12,{}, {ipnsName:'ipns123',ipnsRecordBase64:'aW50b3Rv'});
 record(12,{}, {ipnsName:'not/valid',ipnsRecordBase64:'aW50b3Rv'});
 record(13,{pred:{agentUri:'name'}});
 record(16,{isPromo:true});
 record(16,{role:'propose-and-approve'});
 for(const code of [17,20])for(const type of ['uorc-chunk','edge-kernel','edge-kernel-head']){
   record(code,{stmt:{predicateType:'https://uor.foundation/predicates/staged-'+type+'/v1',predicate:{
     blake3:'chunk',path:'/item',kernelBlake3:'head',kernelSha256:'digest',manifest:{kernelArtifact:'kernel',blake3:'blob',sha256:'sha'}}}});
 }
}
