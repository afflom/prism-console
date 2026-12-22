
// Controls created after first paint use the same resident definitions on
// every render. Scope objects are supplied by their renderer, never by markup.
function bindRow(control,port,context){
  if(!Object.hasOwn(rowControls,port))throw Error('Unknown dynamic control');
  const flow=rowControls[port];
  control.addEventListener(flow.event,async event=>{
    if(flow.consent&&(!event.isTrusted||control.disabled||control.isConnected===false))return;
    if(flow.exclusive){
      if(control.disabled)return;
      control.disabled=true;
    }
    try{
      for(const action of flow.steps){
        const effect=rowEffect(action,context,control,event);
        if(effect?.then)await effect;
      }
    }catch(error){
      const reason=String(error.message||error);
      switch(flow.failure){
        case 'studio':txt('studio-output','Field type error: '+reason);break;
        case 'sandbox':if(context.status)context.status.textContent='Sandbox error: '+reason;break;
        case 'onboarding':txt('onb-oidc-status',reason);break;
        default:pushNotification(flow.failure==='account'?'account':'stream',reason);
      }
    }finally{if(flow.exclusive)control.disabled=false}
  });
}
function rowEffect(action,row,control,event){
  const {app,item,draft}=row;
  switch(action){
    case 'open':return openBrowserUri(row.uri);
    case 'launch':if(app.launchMode==='app-stage')return openPersonalAppStage(app.uri,app);location.hash=app.route;break;
    case 'select':state.selectedDrawerId=(app||item).id;break;
    case 'close':return closeDrawer();
    case 'toggle':app.pinned=!app.pinned;break;
    case 'savePins':return savePersonalPins();
    case 'drawer':return renderDrawer(el('drawer-search-input')?.value||'');
    case 'dock':return renderDockPinned();
    case 'home':return renderHome();
    case 'favorites':return renderSettingsFavorites();
    case 'sync':return syncMediaSession(item.name,control);
    case 'removeSource':{
      const i=state.subscriptions.indexOf(row.source);
      if(i<0)throw Error('Subscription changed');
      const next=state.subscriptions.filter((_,index)=>index!==i);
      localStorage.setItem('uor.subscriptions.v1',JSON.stringify(next));
      state.subscriptions=next;break;
    }
    case 'explorer':return renderExplorer();
    case 'install':{
      if(state.installedPrisms.some(entry=>entry.uri===item.uri))break;
      const {id,name,uri,route}=item;
      state.installedPrisms.push({id,name,uri,route:route||'#browser',pinned:false,builtIn:false,group:route==='#scm'?'tools':'apps'});
      pushNotification('stream','Installed '+name+' into Hiding App Drawer');return renderDrawer();
    }
    case 'installed':control.textContent='Installed';break;
    case 'visit':if(item.route&&item.route!=='#browser'){location.hash=item.route;break}return openBrowserUri(item.uri,true,item);
    case 'preview':return item.mediaUrl?renderMediaStage(item):openBrowserUri(item.uri,true,item);
    case 'reset':return stepPersonalAppEvent(null,0);
    case 'advance':return stepPersonalAppEvent(row.name);
    case 'stage':return openPersonalAppStage(row.uri,row.doc);
    case 'stageRecord':return openPersonalAppStage(app.uri,app);
    case 'run':return runPrivateRow(app.uri,row.status);
    case 'publish':return signAndPublishPersonalDraft(draft,row.visibility.value||'private');
    case 'discard':return dismissScmDraft(draft.draftId,Boolean(draft.sealed));
    case 'submit':return signAndSubmitDraft(draft);
    case 'rebuild':return displayHandoff(draft,control,row.output);
    case 'review':return signReviewedRow(event,row.proposal);
    case 'edit':return renderStudioFields(row.index);
    case 'field':return updateStudioValue(row,control.value);
    case 'unlinkOnboarding':return unlinkOidcIdentity(row.link,'onb-oidc-idtoken-input');
    case 'removeProfile':row.list.splice(row.index,1);break;
    case 'saveProfile':return saveProfileLocal();
    case 'fields':return renderProfileFields();
    case 'activateKey':return custodyPutMeta('active-key-id',row.key.publicKeyRaw);
    case 'reloadKey':state.sessionLocked=false;state._whoRefreshed=null;return loadExistingCustody();
    case 'unlinkAccount':return unlinkOidcIdentity(row.link,'acct-oidc-idtoken-input');
    case 'revoke':return revokeSelectedAssistant(row.agent);
    case 'refreshAgents':return loadConnectedAgents();
    default:throw Error('Unknown dynamic action');
  }
}
function updateStudioValue(row,raw){
  const {document:input,index,field,original}=row;
  // A field names one value by its JSON path inside the operation.
  const path=Array.isArray(row.path)?row.path:row.payload?['payload',field]:[field];
  const list=JSON.parse(input.value||'[]');
  if(!Array.isArray(list)||!Object.hasOwn(list,index)||!path.length||
     path.some(key=>config.studio.fields.blockedNames.includes(key)))
    throw Error('Refresh the operation list.');
  const operation=list[index];
  // Every field of one render shares row.operation. Compare the whole record,
  // then apply the same write to both so later fields stay current.
  if(!sameRecord(operation,row.operation))throw Error('Operation changed. Reload its fields.');
  const unsafe=v=>typeof v==='number'?Number.isInteger(v)&&!Number.isSafeInteger(v):
    v!==null&&typeof v==='object'&&Object.values(v).some(unsafe);
  if(unsafe(list))throw Error('A whole number is too large to edit here without changing it.');
  const last=path.at(-1);
  const parent=root=>path.slice(0,-1).reduce((node,key)=>{
    if(node===root&&key==='payload'&&!Object.hasOwn(node,key))node[key]={};
    if(!Object.hasOwn(node,key)||node[key]===null||typeof node[key]!=='object')
      throw Error('Operation changed. Reload its fields.');
    return node[key];
  },root);
  const record=parent(operation);
  // The form writes on every keystroke. A refused entry puts back the value
  // the field was drawn with, so no partly typed value stays in the list.
  const write=value=>{
    record[last]=value;
    parent(row.operation)[last]=structuredClone(value);
    input.value=JSON.stringify(list,null,2);
  };
  let next;
  try{
    next=row.parse(raw,Object.hasOwn(record,last)?record[last]:original);
    if(unsafe(next))throw Error('Enter a whole number that fits without rounding.');
  }catch(error){
    if(Object.hasOwn(record,last)&&!sameRecord(record[last],original))write(structuredClone(original));
    throw error;
  }
  write(next);
  if(el('studio-output')?.textContent.startsWith('Field type error:'))txt('studio-output','');
}
async function runPrivateRow(uri,status){
  if(status)status.textContent='Executing '+uri+' inside portable WASM sandbox...';
  const key=await deriveDraftKey();
  const reply=await mcpCall('tools/call',{name:'prism_run_app',arguments:{uri}},{requireAuth:true,headers:{'x-uor-draft-key':key}});
  const result=reply?.structuredContent??reply,execution=result?.executionResult;
  const next=execution?.nextStateName??execution?.nextState;
  requireMatch(!reply?.isError&&!result?.isError&&next!=null,'Application returned no transition.');
  if(status)status.textContent='Sandbox OK: '+uri+' -> nextState='+next;
}
async function revokeSelectedAssistant(agent){
  const alias=agent.agentAlias,key=agent.agentPublicKeyRaw;
  if(agent.source==='user-account'){
    const list=Array.isArray(state.userAccount?.agents)?state.userAccount.agents:state.userAgentsList;
    const match=x=>x.agentAlias===alias&&x.agentPublicKeyRaw===key;
    requireMatch(list.filter(match).length===1,'Assistant changed. Reload the account.');
    const reply=await commitAccountUpdate({agents:list.map(x=>match(x)?{...x,revoked:true}:x)});
    requireMatch(reply.account?.agents?.some(x=>match(x)&&x.revoked===true),'Revocation unconfirmed.');
  }else{
    const subject=state.issuance?.certificate?.subject||agent.delegatorUri;
    const owner=subject?.replace('uor://','').split('/')[0],signer=state.custody?.publicKeyRaw;
    requireMatch(owner&&signer&&!state.sessionLocked,'Sign in with your Prism identity first');
    const q='mutation($o:String!,$a:String!){prepareAgentRevocationStatement(ownerAlias:$o,agentAlias:$a)}';
    const prepared=(await gql(q,{o:owner,a:alias},{requireAuth:true})).prepareAgentRevocationStatement;
    const statement=preparedStatement(prepared),claim=statement?.predicate;
    requireMatch(claim?.type==='uor.agent.revocation.v1'&&claim.agentAlias===alias&&
      (claim.ownerAlias===owner||claim.delegatorUri===subject)&&signer===state.custody?.publicKeyRaw&&
      !state.sessionLocked,'Revocation does not identify this assistant.');
    const signatureBase64=await signPaeB64(prepared.paeBase64);
    const {payloadType,payloadBase64}=prepared;
    requireMatch(!state.sessionLocked&&signer===state.custody?.publicKeyRaw,'Signer changed');
    const receipt=await gql('mutation($d:JSON!){revokeAgentDelegation(dsseEnvelope:$d)}',
      {d:{payloadType,payloadBase64,signatureBase64,publicKeyRaw:signer}},{requireAuth:true});
    requireMatch(receipt?.revokeAgentDelegation?.revocationUuid,'Missing revocation receipt.');
  }
  pushNotification('account','Revoked assistant '+alias);
}
