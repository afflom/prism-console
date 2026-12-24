function setOnboardingStep(wanted){
const {tabs}=config.onboarding,step=Math.max(1,Math.min(tabs.length,Number(wanted)||1));
state.onboardingStep=step;
for(const [i,[tabId,panelId]] of tabs.entries()){
const current=i+1===step,tab=el(tabId),panel=el(panelId);
if(tab){
tab.setAttribute('aria-selected',String(current));
if(current)tab.setAttribute('aria-current','step');else tab.removeAttribute('aria-current');
}
if(panel)panel.hidden=!current;
}
const [pill,label]=accounts.display.step;
txt(pill,accountText(label,{step,count:tabs.length}));
}
document.addEventListener('change',event=>{
const control=event.target;
if(accounts.audience.includes(control.id))pendingAudience.set(control,privateIdentity());
});
function restoreAudience(id){
const control=el(id),owner=privateIdentity(),value=accountText('audience',state);
if(!control||owner&&pendingAudience.get(control)===owner&&control.value!==value)return;
pendingAudience.delete(control);
control.value=value;
}
function renderOnboardingWizard(){
renderAccountProgress();
for(const [id,key,unset] of accounts.fields.onboarding){
const node=el(id),value=state.profile[key];
if(node&&!node.value&&value&&value!==unset)node.value=key===accounts.display.normalize?normalizeHandleLocal(value):value;
}
restoreAudience(accounts.audience[0]);
for(const [id,issuer] of config.onboarding.issuers)el(id)?.setAttribute('aria-pressed',String(state.selectedOidcProvider===issuer));
accountList(...accounts.display.onboardingLinks,linkedRows());
accountList(...accounts.display.onboardingAgents,(state.userAgentsList||[]).map(agent=>({agent,role:accountRole(agent.role)})));
setOnboardingStep(state.onboardingStep);
}
function renderProfileFields(){
const {profile}=state,{avatarDataUrl}=profile;
for(const [id,key,unset] of accounts.fields.profile){
const node=el(id),value=profile[key];
if(node)node.value=value===unset?'':value||'';
}
restoreAudience(accounts.audience[1]);
for(const [id,key] of accounts.fields.lists)el(id)?.replaceChildren(...profile[key].flatMap((value,index)=>accountView(accounts.display.listRow,{value,list:profile[key],index})));
for(const [id,text] of Object.entries(accounts.preview))txt(id,journeyText(text,state));
const [target,field,row]=accounts.display.organizations;
el(target)?.replaceChildren(...profile[field].flatMap(value=>accountView(row,{value})));
const [photo,letters,name]=accounts.display.avatar,image=el(photo),initials=el(letters);
if(!image||!initials)return;
if(avatarDataUrl)image.src=avatarDataUrl;else initials.textContent=journeyText(accounts.preview[name],state).slice(0,accounts.initialsLength).toUpperCase();
image.hidden=!avatarDataUrl;
initials.hidden=Boolean(avatarDataUrl);
}
function handleAvatarFile(file){
if(!file)return;
const {photoPixels:pixels,photo:[format,quality]}=accounts,reader=new FileReader();
reader.onload=()=>{
const image=new Image();
image.onload=()=>{
const canvas=document.createElement('canvas'),side=Math.min(image.width,image.height);
canvas.width=canvas.height=pixels;
canvas.getContext('2d').drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,pixels,pixels);
state.profile.avatarDataUrl=canvas.toDataURL(format,quality);
saveProfileLocal();
renderAvatarWidgets();
pushNotification(accounts.display.photoNotice,accounts.texts.photo);
};
image.src=String(reader.result||'');
};
reader.readAsDataURL(file);
}
function renderAccountView(){
const active=state.custody?.publicKeyRaw;
const {keys:[vault,keyRow],identities:[target,claimRow,linkRow,empty],agents,details,separator}=accounts.display;
el(vault)?.replaceChildren(...state.vaultKeys.flatMap(key=>accountView(keyRow,{key,current:key.publicKeyRaw===active&&!state.sessionLocked})));
const claims=[...state.liveActorClaims||[],...state.issuance?.claims||[]].flatMap(claim=>accountView(claimRow,{claim,provider:accounts.providers.find(([part])=>claim.issuer?.includes(part))?.[1]}));
const links=linkedRows().flatMap(row=>accountView(linkRow,row));
el(target)?.replaceChildren(...claims.length+links.length?[...claims,...links]:accountView(empty));
accountList(...agents,state.userAgentsList.map(agent=>({agent,role:accountRole(agent.role),harness:details.map(key=>agent.provider?.[key]).filter(Boolean).join(separator)})),{locked:accountLocked()});
}
