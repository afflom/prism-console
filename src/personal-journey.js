// Namespace and App Stage probes only recheck actual user actions. No key,
// subject, URI, event name, draft contents or signed payload goes into the report.
const personalSlot='prism.testnet.private.v1';
let stageObservation=null;
function privateIdentity(){
  const owner=state.issuance?.certificate?.subject,key=state.custody?.publicKeyRaw;
  return owner&&key&&!state.sessionLocked?accountMarker([owner,key]):null;
}
function privateBinding(row){
  return accountMarker([row.namespace,row.uri,row.prism,row.version,row.modelKappa,row.revision,
    row.visibility,row.sealed,row.rekorUuid,row.rekorLogIndex]);
}
async function checkPersonalStatement(prepared,vars){
  const {ns,pm,vis,ver,dk}=vars;
  const {namespace,prism,uri,version,modelKappa,parentRevision,commitRevision,sealed,visibility,emissionReceipt}=prepared;
  const owner=privateIdentity();
  const hash=s=>uorSha256Hex(UOR_TE.encode(s));
  const fail='The namespace statement does not match the selected draft.';
  requireMatch(owner&&ns===state.issuance.certificate.subject&&ns!=='uor://uor'&&ns===namespace&&prepared.admissible===true&&
    uri===ns+'/prisms/'+prism&&(!pm||(!pm.uri||pm.uri===uri)&&(!pm.prism||pm.prism===prism))&&
    visibility===vis&&['private','public','shared'].includes(vis)&&(!ver||version===ver)&&version&&
    sealed===(vis==='private'||vis==='shared'&&!!dk)&&(!sealed||dk)&&
    /^blake3:[a-f0-9]{64}$/.test(modelKappa)&&parentRevision&&
    commitRevision===await hash(['uor-ns-rev-v1',ns,parentRevision,modelKappa,version].join(':')),fail);
  requireMatch(!Object.hasOwn(prepared,'paeBase64')&&!!prepared.dssePaeBase64,fail);
  const statement=preparedStatement(prepared),p=statement.predicate;
  const tag=await hash(sealed?'uor-ns-sealed:v1:'+dk:'uor-ns-commit:v1:'+ns);
  requireMatch(statement._type==='https://in-toto.io/Statement/v1'&&
    statement.predicateType==='https://uor.foundation/predicates/namespace-commit/v1'&&
    sameRecord(statement.subject,[{name:sealed?ns+'/prisms/sealed':uri,digest:{sha256:tag}}])&&
    p?.type==='uor.namespace-commit.v1'&&
    ['namespace','prism','uri','version','parentRevision','commitRevision','modelKappa','visibility','sealed','emissionReceipt'].every(k=>sameRecord(p[k],prepared[k]))&&
    emissionReceipt?.sourceModelKappa===modelKappa&&emissionReceipt.target===uri&&emissionReceipt.graphqlOp==='prepareNamespaceCommitStatement'&&
    (sealed?!!p.cipherB64&&!!p.mac&&!!p.nonceHex&&!p.prismModel:!!p.prismModel)&&privateIdentity()===owner,fail);
  return owner;
}
function recordPersonalCommit(owner,prepared,published){
  requireMatch(owner===privateIdentity()&&published.published===true&&
    ['namespace','prism','uri','version','parentRevision','commitRevision','modelKappa','visibility','sealed'].every(k=>published[k]===prepared[k])&&
    Number.isSafeInteger(published.rekorLogIndex)&&published.rekorLogIndex>=0&&/^[a-f0-9]{80}$/.test(published.rekorUuid),
    'Namespace publication receipt does not match the signed statement.');
  stageObservation=null;
  try{
    sessionStorage.removeItem(personalSlot);
    if(published.visibility==='private'&&published.sealed)
      sessionStorage.setItem(personalSlot,JSON.stringify({owner,version:config.modelKappa,page:accountPage,
        binding:privateBinding({...published,revision:published.commitRevision})}));
  }catch{}
}
function stageResult(exec,uri,model){
  return exec?.status==='executed'&&exec.uri===uri&&exec.runtime==='uor-containers-wasm-sandbox'&&
    exec.guestNetworkGrant==='uor.guest-network.zero-egress.v1'&&exec.modelKappa===model&&
    exec.portableOpcodesOnly===true&&Number.isSafeInteger(exec.wasmBytes)&&exec.wasmBytes>0&&
    /^[0-9a-f]{64}$/.test(exec.wasmSha256)&&exec.emissionReceipt?.sourceModelKappa===model&&exec.emissionReceipt.target===uri;
}
function stageAction(st,prior,args,dk){
  stageObservation=null;
  const frame=el('browser-stage')?.querySelector('iframe'),exec=st.exec,result=exec?.executionResult;
  const owner=privateIdentity(),model=st.receipt?.sourceModelKappa;
  if(!dk||!owner||!prior||!args.event||st!==state.browser.appStage||st.uri!==args.uri||!st.checkedMedia||
     !stageResult(exec,st.uri,model)||prior?.wasmSha256!==exec.wasmSha256||prior.modelKappa!==model||
     frame?.getAttribute('sandbox')!==''||frame.getAttribute('srcdoc')!==st.html||
     !state.installedPrisms.some(p=>p.personal&&p.pinned&&p.uri===st.uri&&p.launchMode==='app-stage')||
     result?.state!==args.state||!Number.isInteger(result.event)||result.event!==exec.umlEventIndex?.[args.event]||
     !Number.isInteger(result.nextState)||exec.umlStateIndex?.[result.nextStateName]!==result.nextState)return;
  stageObservation={owner,uri:st.uri,model,wasm:exec.wasmSha256,args:{...args},transition:accountMarker(result)};
}
async function observePersonal(journey,target){
  const {id,execution:{checks,receipt}}=journey;
  const launch=receipt==='launch',evidence={steps:[]};
  const check=ok=>{if(!ok)throw Error('Readback unavailable')};
  const owner=privateIdentity(),ns=state.issuance?.certificate?.subject,step=stageObservation;
  try{
    check((launch||receipt==='publication')&&sameRecord(checks,launch?['pin','media','transition']:['reload','private','system']));
    if(!owner)return null;
    const mark=JSON.parse(sessionStorage.getItem(personalSlot)||'null');
    if(!mark||mark.owner!==owner||mark.version!==config.modelKappa||launch&&!step)return null;
    check(typeof mark.page==='string'&&mark.page.length===36&&mark.page!==accountPage);
    const dk=await deriveDraftKey();
    const options={requireAuth:true,headers:{'x-uor-draft-key':dk}};
    check(dk&&owner===privateIdentity());
    const index=(await gql('query($ns:String!){namespacePrisms(namespace:$ns)}',{ns},options))?.namespacePrisms;
    check(owner===privateIdentity()&&index?.namespace===ns&&Array.isArray(index.containers));
    const rows=index.containers.filter(row=>privateBinding(row)===mark.binding);
    const row=rows[0];
    check(rows.length===1&&row.namespace===ns&&row.uri===ns+'/prisms/'+row.prism&&
      row.sealed===true&&row.visibility==='private'&&/^[0-9a-f]{80}$/.test(row.rekorUuid)&&
      /^[0-9a-f]{64}$/.test(row.revision)&&/^blake3:[0-9a-f]{64}$/.test(row.modelKappa));
    if(launch){
      check(step===stageObservation&&step.owner===owner&&row.uri===step.uri&&row.modelKappa===step.model&&
        state.installedPrisms.some(p=>p.personal&&p.pinned&&p.uri===row.uri&&p.launchMode==='app-stage'));
      evidence.steps.push({step:checks[0],pinned:true});
      evidence.steps.push({step:checks[1],sandboxed:true,receiptVerified:true});
      const response=await mcpCall('tools/call',{name:'prism_run_app',arguments:step.args},options);
      const exec=response?.structuredContent||response;
      check(step===stageObservation&&privateIdentity()===owner&&stageResult(exec,row.uri,row.modelKappa)&&
        step.wasm===exec.wasmSha256&&step.transition===accountMarker(exec.executionResult));
      evidence.steps.push({step:checks[2],sameModule:true,sameTransition:true});
    }else{
      evidence.steps.push({step:checks[0],priorPage:true});
      evidence.steps.push({step:checks[1],sameCommit:true,sealed:true});
      const system=(await gql('{ workspace { version revision } }'))?.workspace;
      check(privateIdentity()===owner&&system?.version===target.version&&system.revision===target.revision);
      evidence.steps.push({step:checks[2],sameRevision:true});
    }
    check(sameRecord(mark,JSON.parse(sessionStorage.getItem(personalSlot))));
    return {id,pass:true,detail:'Personal workspace readback confirmed.',evidence};
  }catch{return {id,pass:false,detail:'Personal workspace readback incomplete.',evidence}}
}
