// Browser bindings for the resident interaction model. The model may select only the
// named services and values below. It cannot supply JavaScript or an arbitrary query.
const installedInteractions=new Map();
const interactionReceiver=target=>target==='@document'?document:target==='@window'?window:el(target);
function installInteractions(bindings,flows) {
  const own=(o,k)=>o!=null && Object.hasOwn(o,k);
  const lookup=(o,k)=>{
    if(!own(o,k)) throw Error('Unknown interaction symbol '+k);
    return o[k];
  };
  const services={
    'drawer.open':openDrawer,'drawer.close':closeDrawer,'drawer.render':renderDrawer,
    'pins.persist':savePersonalPins,'address.resolve':resolveOmniboxUri,
    'profile.drawer':toggleProfileDrawer,'clipboard.write':copyTextWithFeedback,
    'preferences.presence':setPresence,'preferences.theme':setTheme,'preferences.font':setFontScale,
    'preferences.persist':savePrefs,'platform.refresh':loadPlatformData,'catalog.subscribe':subscribeSource,
    'browser.open':openBrowserUri,'app.open':openPersonalAppStage,
    'custody.open':async()=>({publicKeyRaw:(await ensureLocalCustodyKey()).publicKeyRaw}),
    'avatar.read':handleAvatarFile,'profile.persist':saveProfileLocal,'identity.compare':runCrossOsUserInteropCheck,'identity.passkey':localPasskey,
    'account.publish':commitAccountUpdate,'account.link':linkOidcIdentity,'account.check':checkHandleLive,
    'account.enroll':enrollNewUserAccount,'account.hydrate':hydrateUserAccountFromRekor,'account.skip':toggleOnboardingSkip,
    'onboarding.step':setOnboardingStep,'assistant.generate':generateAndRegisterAgent,'assistant.test':testTemporaryAssistant,
    'assistant.register':registerAssistantToAccount,'assistant.load':loadConnectedAgents,
    'compiler.rebuild':compileLiveBundlesInPrism,'workspace.edit':editWorkspace,
    'graph.verify':async operations=>{
      const current=await gql('{ workspace { version revision } }');
      const expectedRevision=current?.workspace?.revision;
      requireMatch(expectedRevision,'The current revision is unavailable.');
      return {expectedRevision,operations:await checkedGraphOperations(operations)};
    },
    'graph.evaluate':async operations=>(await gql('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}',{ops:operations})).evaluateGraphDelta,
    'testnet.execute':runInPrismTestnet,'scm.scope':setScmNamespaceScope,'scm.drafts':refreshScmDrafts,
    'scm.personal':refreshPersonalNamespacePrisms,'scm.sign':signAndPromoteProposal,'route.apply':applyRoute
  };
  const views={dock:renderDockPinned,home:renderHome,favorites:renderSettingsFavorites,avatar:renderAvatarWidgets,
    quick:syncQuickControls,explorer:renderExplorer,browser:renderBrowserSurface,custody:renderCustodySummary,
    profile:renderProfileFields,wizard:renderOnboardingWizard,studio:renderStudioFields};
  const transactions={
    delegation:{
      prepare:'mutation($owner:String!,$alias:String!,$key:String!,$role:String){prepareAgentDelegationStatement(ownerAlias:$owner,agentAlias:$alias,agentPublicKeyRaw:$key,role:$role)}',
      prepared:'prepareAgentDelegationStatement',
      submit:'mutation($d:JSON!){registerAgentDelegation(dsseEnvelope:$d)}',receipt:'registerAgentDelegation'
    },
    delta:{
      prepare:'query($expectedRevision:String!,$summary:String,$operations:JSON!){prepareGraphDeltaStatement(expectedRevision:$expectedRevision,summary:$summary,operations:$operations)}',
      prepared:'prepareGraphDeltaStatement',
      submit:'mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',receipt:'submitGraphDelta'
    }
  };
  const allowedRoutes=['home','settings','browser','explorer','profile','onboarding','compiler','account','scm','testnet','studio'];
  const subject=()=>state.issuance?.certificate?.subject;
  const publicKey=()=>state.custody?.publicKeyRaw;
  const signedIn=()=>Boolean(!state.sessionLocked&&state.custody?.keyPair?.privateKey&&!state.custodyUnissued&&subject());
  const accountProfile=()=>{
    const p=state.profile;
    return {profile:{displayName:p.displayName||p.handle||'Member',bio:p.bio,link:p.link,visibility:p.visibility,
      avatarDataUrl:p.avatarDataUrl||'',orgs:p.orgs||[],contacts:p.contacts||[]}};
  };
  const setters={
    sessionLocked:v=>{state.sessionLocked=v},avatarDataUrl:v=>{state.profile.avatarDataUrl=v},
    browserTab:v=>{state.browser.tab=v},selectedOidcProvider:v=>{state.selectedOidcProvider=v},
    explorerCategory:v=>{state.explorerCategory=v},explorerSearch:v=>{state.explorerSearch=v},
    contrast:v=>{state.contrast=v;document.documentElement.setAttribute('data-contrast',v)},
    motion:v=>{state.motion=v;document.documentElement.setAttribute('data-motion',v)},
    dnd:v=>{state.dnd=v},muteStreams:v=>{state.muteStreams=v;state.channels.streams=!v},
    updates:v=>{state.channels.updates=v},assistants:v=>{state.channels.assistants=v}
  };
  const pending=new Set();
  for(const binding of bindings){
    const {target,event,operation,parameters}=binding;
    const receiver=interactionReceiver(target);
    const flow=lookup(flows,operation);
    if(!receiver)continue;
    receiver.addEventListener(event,async input=>{
      if(event==='submit')input.preventDefault();
      if(operation==='workspace'&&parameters.action==='handoff'&&!input.isTrusted)return;
      const unique=event==='click'||event==='submit';
      if(unique && pending.has(binding))return;
      if(unique)pending.add(binding);
      const selection=target==='scm-sign-top-btn'?reviewedProposal():null;
      const initialKey=publicKey();
      const results=new Map(),prepared=new Map(),verified=new Map();
      const sources={
        identity:()=>subject()||publicKey()||'Guest',issuer:()=>state.selectedOidcProvider||'https://accounts.google.com',
        subject,publicKeyRaw:publicKey,enrolled:signedIn,member:()=>Boolean(state.issuance?.role==='member'||state.userAccount),
        owner:()=>String(subject()||'').replace('uor://','').split('/')[0],endpoint:()=>endpoint,
        profilePatch:accountProfile,browserUri:()=>state.browser.uri,eligible:()=>selection?.candidateUuid,
        'event.value':()=>input.target?.value||'','event.file':()=>input.target?.files?.[0],
        'event.direct':()=>input.target===receiver,'event.search':()=>Boolean((input.ctrlKey||input.metaKey)&&input.key?.toLowerCase()==='k'),
        'event.escape':()=>input.key==='Escape',route:routeFromHash
      };
      const value=(v,depth=0)=>{
        if(depth>20)throw Error('Expression depth exceeded');
        if(v===null||typeof v!=='object')return v;
        const sub=x=>value(x,depth+1);
        if(Array.isArray(v))return v.map(sub);
        if(own(v,'read'))return lookup(sources,v.read)();
        if(own(v,'parameter'))return sub(lookup(parameters,v.parameter));
        if(own(v,'field'))return el(sub(v.field))?.value||sub(v.fallback);
        if(own(v,'text'))return el(sub(v.text))?.textContent||'';
        if(own(v,'result')){
          if(!results.has(v.result))throw Error('Missing operation result');
          const r=results.get(v.result);
          return v.path?v.path.split('.').reduce((o,k)=>lookup(o,k),r):r;
        }
        if(own(v,'join'))return sub(v.join).join('');
        if(own(v,'prefix'))return String(sub(v.prefix)).slice(0,v.length);
        if(own(v,'choose'))return sub(v.choose)?sub(v.yes):sub(v.no);
        if(own(v,'trim'))return String(sub(v.trim)).trim();
        if(own(v,'parse'))return JSON.parse(sub(v.parse));
        if(own(v,'encode'))return JSON.stringify(sub(v.encode),null,2);
        if(own(v,'template')){
          const op=sub(v.template);
          const described=name=>state.lastSchema?.operationVocabulary?.find(row=>row.op===name);
          const template=name=>{
            if(own(OP_TEMPLATES,name))return OP_TEMPLATES[name];
            const descriptor=described(name);
            if(!descriptor)throw Error('Unknown graph operation');
            return {op:name,...Object.fromEntries((descriptor.required||[]).filter(k=>k!=='op').map(k=>[k,k==='payload'?{}:'']))};
          };
          const next=structuredClone(template(op));
          // Choosing an operation type never discards work. Only an empty list
          // or one unedited template is replaced; otherwise the template is added.
          let batch;
          try{batch=JSON.parse(el('studio-payload-input')?.value.trim()||'[]')}catch{batch=null}
          if(!Array.isArray(batch))throw Error('Correct the operation list before adding an operation.');
          const first=batch[0];
          const unedited=batch.length===1&&first!==null&&typeof first==='object'&&typeof first.op==='string'&&
            (own(OP_TEMPLATES,first.op)||described(first.op))&&sameRecord(first,template(first.op));
          const replace=config.studio.select.replace;
          if((!batch.length&&replace.includes('empty'))||(unedited&&replace.includes('uneditedTemplate'))){state._studioIdx=0;return [next];}
          state._studioIdx=batch.length;
          return [...batch,next];
        }
        return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,sub(x)]));
      };
      const execute=async (steps,depth=0)=>{
        if(depth>12)throw Error('Flow depth exceeded');
        for(const step of steps){
          const get=k=>value(step[k]);
          let result;
          switch(step.effect){
            case 'invoke': {
              if(['identity.passkey','graph.verify','scm.sign','account.link','account.skip','account.publish','assistant.register','assistant.generate','assistant.test'].includes(step.service)
                  && (!input.isTrusted||state.sessionLocked)) throw Error('Unlock the account and use the control directly.');
              const args=get('args');
              if(step.service==='scm.sign'){
                requireMatch(selection&&args.length===1&&selection.candidateUuid===args[0]&&initialKey&&
                  initialKey===publicKey()&&sameRecord(selection,reviewedProposal()),'Queue changed. Review the proposal again.');
              }
              const signer=publicKey();
              result=await lookup(services,step.service)(...args);
              if(step.service==='graph.verify')verified.set(step.as,{...result,signer,input:args[0]});
              break;
            }
            case 'prepare': {
              if(!input.isTrusted||!signedIn())throw Error('An unlocked account and direct action are required.');
              const t=lookup(transactions,step.kind);
              const values=get('values'),key=publicKey();
              const checked=verified.get(step.verified);
              if(step.kind==='delta'){
                requireMatch(checked&&checked.signer===key&&sameRecord(checked.input,values.operations),'Graph review required.');
                verified.delete(step.verified);
                values.expectedRevision=checked.expectedRevision;
                values.operations=checked.operations;
              }
              const response=await gql(t.prepare,values,{requireAuth:true});
              const statement=response?.[t.prepared];
              if(!statement?.paeBase64||!statement.payloadBase64||!statement.payloadType||statement.admissible===false)
                throw Error('Statement preparation failed.');
              if(step.kind==='delta'){
                const predicate=preparedStatement(statement).predicate;
                requireMatch(predicate.expectedRevision===values.expectedRevision&&predicate.summary===values.summary&&
                  sameRecord(predicate.operations,values.operations)&&sameRecord(predicate.stagedArtifacts||[],[]),
                  'Prepared graph changed. Review it again.');
              }
              prepared.set(step.as,{kind:step.kind,statement,key,checked});
              continue;
            }
            case 'submit': {
              const t=lookup(transactions,step.kind),p=prepared.get(step.statement);
              if(!p||p.kind!==step.kind||!input.isTrusted||!signedIn()||p.key!==publicKey())throw Error('Prepared statement unavailable.');
              prepared.delete(step.statement);
              if(p.kind==='delta')requireMatch(sameRecord(p.checked.input,get('operations')),'Graph changed. Review it again.');
              const {payloadType,payloadBase64,paeBase64}=p.statement;
              const signatureBase64=await signPaeB64(paeBase64);
              if(!signedIn()||p.key!==publicKey())throw Error('Signer changed.');
              const answer=await gql(t.submit,{d:{payloadType,payloadBase64,signatureBase64,publicKeyRaw:p.key}},{requireAuth:true});
              result=lookup(answer,t.receipt);break;
            }
            case 'assign': lookup(setters,get('name'))(get('value'));break;
            case 'toggle': {
              const name=get('name'),options=get('values');
              const current=['updates','assistants'].includes(name)?state.channels[name]:state[name];
              lookup(setters,name)(options[current===options[1]?0:1]);break;
            }
            case 'require':if(!get('condition'))throw Error(get('message'));break;
            case 'branch':await execute(get('condition')?step.yes:step.no,depth+1);break;
            case 'display':txt(get('target'),get('value'));break;
            case 'notify':pushNotification(get('topic'),get('message'));break;
            case 'render':for(const key of step.views)lookup(views,key)();break;
            case 'navigate': {
              const destination=get('to');
              if(!allowedRoutes.includes(destination))throw Error('Unknown destination');
              location.hash='#'+destination;break;
            }
            case 'preventDefault':input.preventDefault();break;
            case 'activate':el(get('target'))?.click();break;
            case 'containFocus': {
              if(input.key!=='Tab'||input.altKey||input.ctrlKey||input.metaKey)break;
              const active=document.activeElement;
              const panels=get('targets').map(el).filter(n=>n&&!n.hidden);
              const dialog=panels.find(n=>n.contains(active))||panels[0];
              if(!dialog)break;
              const items=[...dialog.querySelectorAll('button,input,textarea,select,a[href],summary,[tabindex]')]
                .filter(n=>n.tabIndex>=0&&!n.matches(':disabled')&&n.checkVisibility());
              if(!items.length)break;
              const i=items.indexOf(active);
              if(i<0||i===(input.shiftKey?0:items.length-1)){
                input.preventDefault();
                (input.shiftKey?items.at(-1):items[0]).focus();
              }
              break;
            }
            case 'focus':el(get('target'))?.focus();break;
            case 'input':el(get('target')).value=get('value');break;
            case 'clear':for(const id of get('targets'))if(id&&el(id))el(id).value='';break;
            case 'panel': {
              const panel=el(get('panel'));
              panel.hidden=get('mode')==='toggle'?!panel.hidden:true;
              if(step.toggle)el(get('toggle'))?.setAttribute('aria-expanded',String(!panel.hidden));break;
            }
            case 'pause':activeMediaEl?.pause();break;
            case 'select':for(const id of get('targets'))el(id)?.setAttribute('aria-pressed',String(id===target));break;
            case 'togglePin': {
              const item=state.installedPrisms.find(p=>p.id===state.selectedDrawerId);
              if(!item)throw Error('Select a Prism first.');
              item.pinned=!item.pinned;result={name:item.name,pinned:item.pinned};break;
            }
            case 'history': {
              const b=state.browser,delta=get('delta'),next=b.cursor+delta;
              const uri=delta===0?b.uri:b.history[next];
              if(uri){b.cursor=next;await openBrowserUri(uri,false)}break;
            }
            case 'bookmark': {
              const {uri,doc}=state.browser;
              if(!uri)break;
              const index=state.places.findIndex(p=>p.uri===uri);
              if(index<0)state.places.unshift({uri,title:doc?.title||doc?.name||uri});else state.places.splice(index,1);
              localStorage.setItem('uor.places.v1',JSON.stringify(state.places));break;
            }
            case 'profileFields': {
              for(const [key,id] of Object.entries(step.fields)){
                if(!['displayName','handle','bio','link','visibility'].includes(key))throw Error('Unknown profile field');
                const raw=el(id)?.value||'';
                let val=step.normalize?raw.trim():raw;
                if(key==='displayName'||key==='handle')val=val||state.profile[key];
                if(key==='handle'&&step.normalize)val=normalizeHandleLocal(val||'guest');
                if(key==='visibility'&&!val)val='everyone';
                state.profile[key]=val;
              }
              break;
            }
            case 'include': {
              const list=get('list'),item=String(get('value')).trim();
              if(!['orgs','contacts'].includes(list))throw Error('Unknown collection');
              if(item&&!state.profile[list].includes(item))state.profile[list].push(item);
              break;
            }
            case 'forget': {
              if(!['uor.prefs.v1','uor.activeCustodyPub.v1'].includes(step.key))throw Error('Unsupported preference');
              localStorage.removeItem(step.key);break;
            }
            case 'clearCaches': {
              if(step.prefix!=='prism-console-')throw Error('Unknown cache owner');
              const names=globalThis.caches?(await caches.keys()).filter(k=>k.startsWith(step.prefix)):[];
              result=(await Promise.all(names.map(n=>caches.delete(n)))).filter(Boolean).length;break;
            }
            case 'download': {
              const fields={exportedAt:new Date().toISOString(),subject:subject()||null,publicKeyRaw:publicKey()||null,profile:state.profile};
              const data=Object.fromEntries(step.fields.map(k=>[k,lookup(fields,k)]));
              const a=document.createElement('a');
              a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
              a.download=step.filename;
              try{a.click()}finally{setTimeout(()=>URL.revokeObjectURL(a.href),0)}
              break;
            }
            default:throw Error('Unknown interaction effect');
          }
          if(step.as)results.set(step.as,result);
        }
      };
      try{await execute(flow.steps)}
      catch(err){sources.error=()=>err.message;await execute(flow.onFailure)}
      finally{pending.delete(binding)}
    });
    installedInteractions.set(target+'.'+event,{receiver,binding,flow});
  }
}
