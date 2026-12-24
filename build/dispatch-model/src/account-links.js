async function getOidcLinkNonce(){
 const owner=setupOwner();
 setupStep('signedIn',owner);
 return uorSha256Hex(UOR_TE.encode(setupText('nonce',owner)));
}
async function commitAccountUpdate(change){
 const identity=privateIdentity(),{queries}=setup,held=()=>setupStep('active',{identity,active:privateIdentity()});
 held();await loadExistingCustody();
 setupStep('unlocked',{...setupOwner(),signer:Boolean(state.custody?.keyPair?.privateKey),unissued:Boolean(state.custodyUnissued)});
 held();
 const variables=Object.fromEntries(Object.entries(setup.changes).map(([name,field])=>[name,change[field]||null]));
 const statement=(await gql(queries.change,variables,{requireAuth:true}))?.prepareAccountUpdateStatement;
 setupStep('change',{statement});
 held();
 const signature=await signPaeB64(statement.paeBase64);
 held();
 const answer=(await gql(queries.update,{d:setupEnvelope(statement,signature,state.custody.publicKeyRaw),lp:variables.lp},{requireAuth:true}))?.updateUserAccount;
 setupStep('updated',{answer});
 held();
 const {account}=answer;
 setupStep('receipt',{account,...setupOwner()});
 state.userAccount=account;
 if(change.profile){state.profile.visibility=account.profile.visibility;recordAccountAction(setup.actions.profile,answer);}
 accountProgressReceipt(identity,answer);
 if(Array.isArray(account.linkedIdentities))state.profile.providers=setupProviders(account.linkedIdentities);
 saveProfileLocal();await loadConnectedAgents();renderCustodySummary();renderProfileFields();renderOnboardingWizard();
 return answer;
}
async function linkOidcIdentity(selected,address,proof=''){
 const lower=value=>String(value||'').trim().toLowerCase(),email=lower(address),token=String(proof||'').trim();
 const provider=setup.providers.find(([part])=>selected.includes(part))[1],topic=setup.topics.linked;
 const links=Array.isArray(state.userAccount?.linkedIdentities)?[...state.userAccount.linkedIdentities]:[];
 const matches=(rule,facts)=>link=>setupIs(rule,{link:{...link,issuer:String(link.issuer||'').toLowerCase(),email:String(link.email||'').toLowerCase()},...facts});
 if(token){
  const claims=decodeJwtPayloadUnsafe(token);
  setupStep('token',{claims});
  const nonce=await getOidcLinkNonce();
  setupStep('issuer',{issuer:providerName(claims.iss),selected:providerName(selected)});
  setupStep('nonce',{claims,nonce});
  const link={issuer:claims.iss,subject:claims.sub,providerName:provider,email:lower(claims.email||email),...setup.proven};
  const same=matches('verified',{issuer:String(claims.iss).toLowerCase(),subject:claims.sub});
  const answer=await commitAccountUpdate({linkedIdentities:[...links.filter(x=>!same(x)),link],linkProofs:[{idToken:token}]});
  markLinked(answer,link,token);pushNotification(topic,setupText('linked',{provider,name:link.email||claims.sub}));
  return answer;
 }
 const at=email.indexOf('@'),dot=email.lastIndexOf('.'),size=email.length;
 setupStep('email',{name:at,host:dot-at-1,ending:size-dot-1,size,spaced:email.includes(' ')});
 if(!links.some(matches('contact',{issuer:selected.toLowerCase(),email})))links.push({issuer:selected,providerName:provider,email,...setup.contact,linkedAt:new Date().toISOString()});
 const answer=await commitAccountUpdate({linkedIdentities:links});
 markContact(answer,selected,email);pushNotification(topic,setupText('saved',{provider,name:email}));
 return answer;
}
