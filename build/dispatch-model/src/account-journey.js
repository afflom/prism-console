// Only the normal onboarding UI writes accounts. A local receipt helps the
// current tab identify the action to recheck. It cannot authorize any request.
const accountPage=crypto.randomUUID();
function accountMarker(value){return releaseDigest(UOR_TE.encode(canonJsonStr(value)))}
function accountSlot(kind){return 'prism.testnet.account.v1.'+kind}
function recordAccountAction(kind,reply){
  try{
    const key=reply?.publicKeyRaw;
    if(!key||key!==state.custody?.publicKeyRaw||reply.account?.publicKeyRaw!==key||
       reply.account.subject!==reply.subject||!Number.isSafeInteger(reply.rekorLogIndex)||
       !/^[a-f0-9]{80}$/.test(reply.rekorUuid))return;
    const identity=accountMarker([reply.subject,key]);
    const mark={identity,page:accountPage,kind,version:config.modelKappa};
    if(kind==='profile'){
      if(reply.updated!==true||!reply.account.profile)return;
      mark.snapshot=accountMarker(reply.account.profile);
    }else{
      if(kind!=='enrollment'||reply.enrolled!==true)return;
      sessionStorage.removeItem(accountSlot('profile'));
    }
    sessionStorage.setItem(accountSlot(kind),JSON.stringify(mark));
  }catch{}
}
async function observeAccount(journey){
  const {id,execution:{receipt,checks}}=journey;
  const evidence={steps:[]};
  const requireStep=(ok,why)=>{if(!ok)throw Error(why)};
  const stateKey=state.custody?.publicKeyRaw,owner=state.issuance?.certificate?.subject;
  const active=()=>stateKey&&owner&&!state.sessionLocked&&state.custody?.publicKeyRaw===stateKey&&
    state.issuance?.certificate?.subject===owner;
  const enrolled=receipt==='enrollment';
  try{
    requireStep((enrolled||receipt==='profile')&&sameRecord(checks,enrolled?
      ['reload','account','claimed','sameKey']:['reload','account','published','visibility']),'Invalid readback plan');
    if(!active())return null;
    const mark=JSON.parse(sessionStorage.getItem(accountSlot(receipt))||'null');
    if(!mark||mark.identity!==accountMarker([owner,stateKey])||mark.version!==config.modelKappa)return null;
    requireStep(mark.kind===receipt&&typeof mark.page==='string'&&mark.page.length===36&&mark.page!==accountPage,'Reload to check this action');
    evidence.steps.push({step:checks[0],priorPage:true});
    const account=async()=>{
      requireStep(active(),'Account changed');
      const reply=await gql('{ userAccount }',{}, {requireAuth:true});
      const row=reply?.userAccount,record=row?.account;
      requireStep(active()&&row?.found===true&&row.subject===owner&&record?.subject===owner&&
        record.publicKeyRaw===stateKey&&row.publicKeyRaw===stateKey&&!record.revoked&&
        record.handle===row.handle&&owner==='uor://'+row.handle,'Account mismatch');
      return record;
    };
    const original=await account();
    evidence.steps.push({step:checks[1],holderMatches:true});
    if(enrolled){
      const result=await gql('query($h:String!){checkHandleAvailability(handle:$h)}',{h:original.handle});
      const probe=result?.checkHandleAvailability;
      requireStep(probe?.valid===true&&probe.available===false&&probe.code==='HANDLE_ALREADY_CLAIMED'&&
        probe.canonicalUri===owner&&probe.handle===original.handle,'Claim not confirmed');
      evidence.steps.push({step:checks[2],code:probe.code});
      const after=await account();
      const who=(await gql('{ whoAmI }',{}, {requireAuth:true}))?.whoAmI;
      requireStep(active()&&who?.authenticated===true&&who.uri===owner&&who.publicKeyRaw===stateKey&&
        after.publicKeyRaw===original.publicKeyRaw,'Enrollment changed');
      evidence.steps.push({step:checks[3],authenticated:true,unchanged:true});
    }else{
      requireStep(original.profile&&mark.snapshot===accountMarker(original.profile),'Published profile changed');
      const query='query($u:String!){resolveResource(uri:$u)}',variables={u:owner+'/profile'};
      const projection=(await gql(query,variables,{requireAuth:true}))?.resolveResource;
      const {visibility,bio}=original.profile;
      requireStep(active()&&projection?.uri===variables.u&&projection.subject===owner&&projection.publicKeyRaw===stateKey&&
        projection.visibility===visibility&&projection.bio===bio,'Profile projection mismatch');
      evidence.steps.push({step:checks[2],snapshotMatches:true,ownerMatches:true});
      const reply=await fetch('/mcp',{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
        headers:{'content-type':'application/json',accept:'application/json'},signal:AbortSignal.timeout(10000),
        body:JSON.stringify({jsonrpc:'2.0',id:31,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}})});
      const rpc=await reply.json();
      requireStep(active()&&rpc?.jsonrpc==='2.0'&&rpc.id===31,'Anonymous request failed');
      const view=rpc.result?.structuredContent?.data?.resolveResource;
      if(visibility==='everyone'){
        requireStep(reply.status===200&&!rpc.error&&view?.uri===variables.u&&view.visibility===visibility&&view.bio===bio,'Public projection mismatch');
      }else{
        requireStep(reply.status===403&&rpc.error?.code===-32003&&sameRecord(rpc,{jsonrpc:'2.0',id:31,error:{code:-32003,message:'UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: user profile is private'}}),'Restricted profile was not withheld');
      }
      evidence.steps.push({step:checks[3],anonymousStatus:reply.status});
    }
    return {id,pass:true,detail:'Account readback confirmed.',evidence};
  }catch{
    // Transport errors may contain private identifiers. Emit only step position.
    return {id,pass:false,detail:'Account readback incomplete.',evidence};
  }
}
