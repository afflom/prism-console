// Proofs are used within the initiating action only. The page retains digests
// of the affected bindings and the results of accepted and denied requests.
const delegationResults=new Map();
let checkingAssistant=false;
const providerName=issuer=>issuer==='accounts.google.com'?'https://accounts.google.com':issuer;
const sameIdentity=(a,b)=>providerName(a.issuer)===providerName(b.issuer)&&
  (a.verified===true)===(b.verified===true)&&(a.verified===true?
    !!a.subject&&a.subject===b.subject:!!a.email&&a.email.toLowerCase()===String(b.email||'').toLowerCase());
const identityDigest=row=>accountMarker([providerName(row.issuer),row.subject]);
async function delegatedQuery(bearer,query,variables={},timeout=10000){
  const id=crypto.randomUUID();
  const response=await fetch('/mcp',{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',
    headers:{authorization:'Bearer '+bearer,'content-type':'application/json',accept:'application/json'},
    signal:AbortSignal.timeout(timeout),body:JSON.stringify({jsonrpc:'2.0',id,method:'tools/call',
      params:{name:'execute_graphql',arguments:{query,variables}}})});
  const r=await response.json();
  requireMatch(r?.jsonrpc==='2.0'&&r.id===id,'Delegation reply mismatch.');
  const value=r.result?.structuredContent;
  const data=value?.data;
  if(response.status===200)requireMatch(!r.error&&!r.result?.isError&&!value?.errors?.length&&!!data,'Delegated query rejected.');
  else requireMatch(!data&&r.error?.code===(response.status===403?-32003:-32001),'Unexpected denial.');
  return {status:response.status,data};
}
async function readOwnAccount(owner){
  requireMatch(owner&&privateIdentity()===owner,'Unlock the same account.');
  const row=(await gql('{ userAccount }',{}, {requireAuth:true}))?.userAccount;
  const account=row?.account;
  requireMatch(privateIdentity()===owner&&row?.found===true&&account?.subject===state.issuance.certificate.subject&&
    account.publicKeyRaw===state.custody.publicKeyRaw&&!account.revoked,'Account changed.');
  return account;
}
function markContact(reply,issuer,email){
  const contact=reply?.account?.linkedIdentities?.find(x=>sameIdentity(x,{issuer,email}));
  if(contact?.verified===false&&contact.kind==='contact'&&reply.onboardingProgress?.identitiesLinked===false)
    delegationResults.set('contact',{owner:privateIdentity(),provider:providerName(issuer)});
}
function markLinked(reply,entry,token){
  const owner=privateIdentity(),prior=delegationResults.get('contact');
  const links=reply?.account?.linkedIdentities||[];
  delegationResults.delete('identity');
  if(owner&&prior?.owner===owner&&prior.provider===providerName(entry.issuer)&&
    links.filter(x=>sameIdentity(x,entry)).length===1&&reply.onboardingProgress?.identitiesLinked===true)
    delegationResults.set('linked',{owner,subject:identityDigest(entry),proof:accountMarker(token)});
}
async function unlinkOidcIdentity(selected,inputId){
  const input=el(inputId),token=input?.value.trim()||'';
  if(input)input.value='';
  const owner=privateIdentity(),linked=delegationResults.get('linked');
  const account=await readOwnAccount(owner);
  const rows=account.linkedIdentities||[],next=rows.filter(x=>!sameIdentity(x,selected));
  requireMatch(rows.length===next.length+1,'Identity changed. Reload your account.');
  let observed=false;
  if(token&&selected.verified===true&&linked?.owner===owner&&linked.subject===identityDigest(selected)&&linked.proof===accountMarker(token)){
    try{
      const claims=decodeJwtPayloadUnsafe(token);
      const result=await delegatedQuery(token,'{ whoAmI }');
      observed=claims?.exp>Math.floor(Date.now()/1000)+15&&result.status===200&&result.data?.whoAmI?.authenticated===true&&
        result.data.whoAmI.uri===account.subject;
    }catch{}
  }
  requireMatch(owner===privateIdentity(),'Account changed.');
  const reply=await commitAccountUpdate({linkedIdentities:next});
  const remaining=reply?.account?.linkedIdentities;
  requireMatch(owner===privateIdentity()&&Array.isArray(remaining)&&!remaining.some(x=>sameIdentity(x,selected))&&
    next.length===remaining.length&&next.every(item=>remaining.some(x=>sameIdentity(x,item))),'Identity removal unconfirmed.');
  if(observed){
    try{
      const denial=await delegatedQuery(token,'{ whoAmI }');
      if(denial.status===401&&owner===privateIdentity()&&decodeJwtPayloadUnsafe(token).exp>Math.floor(Date.now()/1000))
        delegationResults.set('identity',{owner,subject:linked.subject});
    }catch{}
  }
  if(selected.verified===true)delegationResults.delete('linked');
  pushNotification('account','Removed selected identity.');
}
async function testTemporaryAssistant(policy){
  const owner=privateIdentity();
  requireMatch(owner&&!checkingAssistant&&policy.role==='contributor'&&policy.aliasPrefix==='probe-'&&policy.timeoutMs===10000,
    'Unlock the account and run one assistant test at a time.');
  checkingAssistant=true;
  delegationResults.delete('assistant');
  let cleanup=false,alias,publicKeyRaw,success=false;
  try{
    const keys=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
    publicKeyRaw=(await crypto.subtle.exportKey('jwk',keys.publicKey)).x;
    alias=policy.aliasPrefix+crypto.randomUUID().slice(0,8);
    const matches=a=>a.agentPublicKeyRaw===publicKeyRaw&&a.agentAlias===alias;
    const call=async (query,variables)=>{
      const body='uor1.'+b64u(UOR_TE.encode(JSON.stringify({publicKeyRaw,iat:Math.floor(Date.now()/1000)})));
      const signature=await crypto.subtle.sign('Ed25519',keys.privateKey,UOR_TE.encode(body));
      requireMatch(privateIdentity()===owner,'Account changed.');
      return delegatedQuery(body+'.'+b64u(new Uint8Array(signature)),query,variables,policy.timeoutMs);
    };
    const account=await readOwnAccount(owner),initial=account.agents||[];
    requireMatch(!initial.some(a=>a.agentAlias===alias||a.agentPublicKeyRaw===publicKeyRaw),'Assistant already exists.');
    let tested=false;
    try{
      cleanup=true;
      const reply=await commitAccountUpdate({agents:[...initial,{agentAlias:alias,agentPublicKeyRaw:publicKeyRaw,role:policy.role,revoked:false,addedAt:new Date().toISOString()}]});
      requireMatch(reply.account?.agents?.some(a=>matches(a)&&a.role===policy.role&&!a.revoked),'Assistant registration unconfirmed.');
      const read=await call('{ whoAmI userAgents }');
      requireMatch(read.status===200&&read.data.whoAmI?.authenticated===true&&
        read.data.whoAmI.uri===account.subject+'/agents/'+alias&&read.data.userAgents?.agents?.some(matches),'Delegated read unconfirmed.');
      const forbidden=await call('query($ns:String!){namespacePrisms(namespace:$ns)}',{ns:'uor://'+crypto.randomUUID().slice(0,18)});
      requireMatch(forbidden.status===403,'Isolation unconfirmed.');
      tested=true;
    }finally{
      const current=await readOwnAccount(owner),list=current.agents||[];
      if(list.some(a=>matches(a)&&!a.revoked)){
        await commitAccountUpdate({agents:list.map(a=>matches(a)?{...a,revoked:true}:a)});
        const after=await readOwnAccount(owner);
        cleanup=!!after.agents?.some(a=>matches(a)&&!a.revoked);
      }else cleanup=tested;
    }
    const denied=await call('{ whoAmI userAgents }');
    if(tested&&!cleanup&&denied.status===401&&privateIdentity()===owner){
      delegationResults.set('assistant',{owner,agent:accountMarker([alias,publicKeyRaw])});success=true;
    }
  }catch{}finally{checkingAssistant=false}
  requireMatch(!cleanup,'Revocation unconfirmed. Check '+alias+' under Account before retrying.');
  requireMatch(success,'Temporary assistant check incomplete. No active test assistant was observed.');
  return 'Assistant read confirmed, unrelated namespace denied and revocation verified.';
}
async function observeDelegation(journey){
  const {id,execution:{receipt,checks}}=journey;
  const identity=receipt==='identity',evidence={steps:[]};
  try{
    requireMatch((identity||receipt==='assistant')&&sameRecord(checks,identity?['contact','link','session','unlink']:['register','authorized','isolation','revoked']),'Invalid verification plan.');
    const entry=delegationResults.get(receipt),owner=privateIdentity();
    if(!owner||entry?.owner!==owner)return null;
    const account=await readOwnAccount(owner);
    requireMatch(entry===delegationResults.get(receipt),'Session changed.');
    if(identity){
      requireMatch(Array.isArray(account.linkedIdentities)&&!account.linkedIdentities.some(x=>x.verified&&identityDigest(x)===entry.subject),'Identity still active.');
      evidence.steps=[{step:'contact',verified:false},{step:'link',accountBound:true},{step:'session',authenticated:true},{step:'unlink',status:401,absent:true}];
    }else{
      const rows=account.agents?.filter(a=>accountMarker([a.agentAlias,a.agentPublicKeyRaw])===entry.agent);
      requireMatch(rows?.length===1&&rows[0].revoked===true,'Assistant revocation missing.');
      evidence.steps=[{step:'register',role:'contributor'},{step:'authorized',ownList:true},{step:'isolation',status:403},{step:'revoked',status:401,inactive:true}];
    }
    return {id,pass:true,detail:'Delegation readback confirmed.',evidence};
  }catch{return {id,pass:false,detail:'Delegation readback incomplete.',evidence}}
}
