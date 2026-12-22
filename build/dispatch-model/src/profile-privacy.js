// The transparency log is public. Keep the unprojected fields inside an
// authenticated envelope that only this account's custody key can reopen.
async function profileCipher(owner,visibility,iv){
  const signer=state.custody?.keyPair?.privateKey;
  requireMatch(signer&&owner&&owner===privateIdentity(),'Unlock the profile owner first.');
  const label=UOR_TE.encode('prism.profile.v1:'+owner);
  const material=await crypto.subtle.sign('Ed25519',signer,label);
  const key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',material),
    'AES-GCM',false,['encrypt','decrypt']);
  requireMatch(owner===privateIdentity(),'Profile owner changed.');
  return {key,params:{name:'AES-GCM',iv,additionalData:UOR_TE.encode(JSON.stringify([owner,visibility]))}};
}
async function sealProfile(profile,owner){
  const {visibility}=profile;
  const visible={visibility},hidden={};
  const fields=config.profilePrivacy;
  for(const field of fields.all){
    const target=visibility==='everyone'&&fields.public.includes(field)?visible:hidden;
    target[field]=profile[field];
  }
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const {key,params}=await profileCipher(owner,visibility,iv);
  const data=await crypto.subtle.encrypt(params,key,UOR_TE.encode(JSON.stringify(hidden)));
  return {...visible,sealed:{version:1,iv:b64e(iv),data:b64e(new Uint8Array(data))}};
}
async function openProfile(profile,owner){
  if(!profile.sealed)return profile;
  const {version,iv,data}=profile.sealed;
  requireMatch(version===1,'Unknown profile format.');
  const {key,params}=await profileCipher(owner,profile.visibility,b64d(iv));
  const plain=await crypto.subtle.decrypt(params,key,b64d(data));
  requireMatch(owner===privateIdentity(),'Profile owner changed.');
  const hidden=JSON.parse(new TextDecoder().decode(plain)),fields=config.profilePrivacy;
  return {visibility:profile.visibility,...Object.fromEntries(fields.all.map(field=>
    [field,profile.visibility==='everyone'&&fields.public.includes(field)?profile[field]:hidden[field]]))};
}
let publishingProfile=false;
async function publishProfilePatch(patch){
  if(!patch.profile)return commitAccountUpdate(patch);
  if(publishingProfile)throw Error('Profile publication already in progress.');
  const owner=privateIdentity();
  publishingProfile=true;
  try{
    const profile=await sealProfile(patch.profile,owner);
    requireMatch(owner===privateIdentity(),'Profile owner changed.');
    return await commitAccountUpdate({profile});
  }catch(error){
    if(owner&&owner===privateIdentity())await hydrateUserAccountFromRekor().catch(()=>{});
    throw error;
  }finally{publishingProfile=false}
}
