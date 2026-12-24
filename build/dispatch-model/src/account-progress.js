function renderAccountProgress(){
 const owner=state.custodyUnissued?null:privateIdentity();
 if(owner!==state.progressIdentity){
  state.progressIdentity=owner;state.accountReadVersion++;
  if(state.onboardingProgress?.owner!==owner)state.onboardingProgress=null;
 }
 const tabs=Array.from(document.querySelectorAll('[role="tab"][data-progress-field]')),held=state.onboardingProgress,ui=setup.progress;
 const result=owner&&held?.owner===owner?held.result:null,valid=progressMatches(result,tabs,held?.skips);
 const facts={owner,valid,done:valid?result.completedSteps:0,count:tabs.length};
 txt(ui.pill,setupText('progress',facts));
 const items=tabs.map((tab,i)=>{
  const {progressField,progressSkip,progressLabel}=tab.dataset,complete=Boolean(valid&&result[progressField]);
  const skipped=Boolean(valid&&!complete&&progressSkip&&result.skippedSteps.includes(progressSkip));
  tab.setAttribute('data-complete',String(complete));tab.setAttribute('data-skipped',String(skipped));
  return mkEl('span',complete?ui.complete:ui.open,setupText('step',{complete,skipped,number:i+1,label:progressLabel}));
 });
 el(ui.list)?.replaceChildren(...items);
 txt(ui.start,setupText('start',facts));
}
function accountProgressReceipt(owner,answer){
 state.accountReadVersion++;
 state.onboardingProgress=setupIs('progress',{owner,answer,...setupOwner()})?{owner,result:answer.onboardingProgress,skips:answer.account.onboardingSkips??[]}:null;
 renderAccountProgress();
}
async function checkHandleLive(value){
 const status=setup.handle.status,checked=isValidHandleLocal(value),{handle}=checked;
 if(!checked.ok){txt(status,checked.reason);return{valid:false,available:false,handle,reason:checked.reason};}
 const uri=journeyText(setup.handle.uri,{handle});
 txt(status,setupText('checking',{uri}));
 const answer=(await gql(setup.queries.availability,{h:handle}))?.checkHandleAvailability;
 if(!setupIs('refused',{answer}))setupStep('answer',{answer,handle,uri});
 txt(status,setupText(answer.available?'free':'taken',{answer}));
 return answer;
}
async function hydrateUserAccountFromRekor(){
 const identity=state.custodyUnissued?null:privateIdentity();
 if(!identity||!state.custody?.keyPair?.privateKey)return null;
 if(identity!==state.progressIdentity)renderAccountProgress();
 const read=++state.accountReadVersion,current=()=>setupIs('current',{read,latest:state.accountReadVersion,identity,active:privateIdentity()});
 let data;
 try{data=await gql(setup.queries.account,{},{requireAuth:true});}catch(error){if(current())accountProgressReceipt(identity,null);throw error;}
 if(!current())return null;
 const answer=data?.userAccount;
 if(!setupIs('own',{answer,...setupOwner()})){accountProgressReceipt(identity,null);return null;}
 state.userAccount=answer.account;
 const page=state.profile,saved=answer.account.profile||{},facts={page,saved,answer},links=answer.account.linkedIdentities;
 const chosen=Object.fromEntries(Object.entries(setup.profile).map(([name,rule])=>{
  const values=rule.from.map(path=>graphValue(facts,path));
  return [name,values.find(v=>rule.empty?v!=null:v)??(Object.hasOwn(rule,'else')?rule.else:values.at(-1))];
 }));
 const lists=Object.fromEntries(setup.lists.map(name=>[name,Array.isArray(saved[name])?saved[name]:page[name]||[]]));
 state.profile={...page,...chosen,...lists,providers:Array.isArray(links)?setupProviders(links):page.providers||[]};
 saveProfileLocal();accountProgressReceipt(identity,answer);renderAvatarWidgets();renderAccountView();
 ({profile:renderProfileFields,onboarding:renderOnboardingWizard,home:renderHome})[state.route]?.();
 return answer;
}
async function enrollNewUserAccount(name,display){
 const checked=await checkHandleLive(name);
 setupStep('chosen',{answer:checked});
 state.sessionLocked=false;
 let custody=await loadExistingCustody();
 if(!setupIs('reuse',{custody,unissued:state.custodyUnissued})){
  const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
  const spki=new Uint8Array(await crypto.subtle.exportKey('spki',keyPair.publicKey));
  custody={keyPair,publicKeyRaw:b64u(spki.slice(-32))};
  state.vaultKeys=await custodyGetAllVaultKeys(custody,!state.custody);state.custody=custody;
 }
 const key=custody.publicKeyRaw,displayName=String(display||'').trim(),keys=setup.keys;
 const statement=(await gql(setup.queries.enroll,{h:checked.handle,pk:key,dn:displayName}))?.prepareAccountEnrollmentStatement;
 setupStep('enrollment',{statement});
 const signature=await crypto.subtle.sign('Ed25519',custody.keyPair.privateKey,b64d(statement.paeBase64));
 const answer=(await gql(setup.queries.register,{d:setupEnvelope(statement,b64e(new Uint8Array(signature)),key)}))?.registerUserAccount;
 setupStep('enrolled',{answer});
 const issuance={certificate:{subject:answer.subject,publicKey:{alg:'Ed25519',raw:key}},role:answer.role||setup.role,claims:[]};
 state.custody=custody;state.issuance=issuance;state.custodyUnissued=false;state.userAccount=answer.account;
 recordAccountAction(setup.actions.enrolled,answer);accountProgressReceipt(privateIdentity(),answer);
 state.profile.displayName=displayName;state.profile.handle=answer.handle;saveProfileLocal();
 await Promise.all([custodyPutMeta(journeyText(keys.issuance,{key}),issuance),custodyPutMeta(keys.account,issuance),custodyPutMeta(keys.active,key)]);
 try{localStorage.setItem(keys.page,key);}catch{}
 renderCustodySummary();pushNotification(setup.topics.enrolled,setupText('enrolled',{answer}));setOnboardingStep(config.onboarding.enrolled);
 return answer;
}
async function copyTextWithFeedback(source,label='value',status=''){
 const value=String(source??''),facts={label,value};
 try{
  setupStep('clipboard',{writable:typeof navigator.clipboard?.writeText==='function'});
  await navigator.clipboard.writeText(value);
  if(status)txt(status,setupText('copiedValue',facts));
  pushNotification(setup.topics.copied,setupText('copied',facts));
  return{copied:true,value};
 }catch(error){
  const text=setupText('manual',{...facts,error});
  if(status)txt(status,text);
  pushNotification(setup.topics.copied,text);
  return{copied:false,error:error.message,value};
 }
}
