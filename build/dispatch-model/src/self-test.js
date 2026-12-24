function setupValue(name,[a,b,c],facts){
switch(name){
case'meets':return journeyIs(a,b??facts);
case'either':return a?b:c;
case'less':return a-b;
case'place':return a.indexOf(b);
case'lastPlace':return a.lastIndexOf(b);
case'numbered':return a.map((value,index)=>({value,index}));
case'pairs':return a.map((name,i)=>[name,b?.[i]]);
case'fields':return Object.fromEntries(a);
case'seconds':return Math.floor(Date.now()/1000);
case'time':return new Date().toISOString();
case'random':return b64u(crypto.getRandomValues(new Uint8Array(a)));
case'codeLength':return Math.ceil(a*4/3);
case'said':return journeyText(facts.desk.texts[a],facts);
case'holder':return setupOwner();
case'handle':return isValidHandleLocal(a);
case'claims':return decodeJwtPayloadUnsafe(a);
case'provider':return providerName(a);
case'providers':return setupProviders(a);
case'progressed':return progressMatches(a,b,c);
case'decides':return identityFacts(a,b);
case'lettered':return spelled(a,b);
case'elsewhere':return elsewhere(a,b);
case'peerAddress':return peerAddress(a,b);
}
return probeValue(name,[a,b,c]);
}
async function setupAct(act,[a,b,c],facts){
const {desk:plan}=facts;
switch(act){
case'ask':return (await gql(plan.queries[a],b,c?{requireAuth:c}:undefined))?.[plan.replies[a]];
case'gather':return Promise.all(a.map(ask=>{
if(ask.skip)return ask.spare;
const reply=gql(ask.query,ask.ask,ask.open);
return Object.hasOwn(ask,'spare')?reply.catch(()=>ask.spare):reply;
}));
case'bearer':return buildBearer();
case'send':{const reply=await fetch(a,b);return {status:reply.status,body:await reply.json()};}
case'signBytes':return new Uint8Array(await crypto.subtle.sign(a,b,c));
case'putMeta':return Promise.all(a.map(([key,value])=>custodyPutMeta(setupPlace(key,facts),value)));
case'keep':return localStorage.setItem(setupPlace(a,facts),b);
case'receipt':return accountProgressReceipt(a,b);
case'record':return recordAccountAction(a,b);
case'linked':return markLinked(a,b,c);
case'contact':return markContact(a,b,c);
case'agents':return loadConnectedAgents();
case'onboarding':return setOnboardingStep(config.onboarding[a]);
case'drawProgress':return renderAccountProgress();
case'saveProfile':return saveProfileLocal();
case'drawAvatars':return renderAvatarWidgets();
case'drawAccount':return renderAccountView();
case'drawProfile':return renderProfileFields();
case'drawOnboarding':return renderOnboardingWizard();
case'drawHome':return renderHome();
}
return probeAct(act,[a,b,c],facts);
}
function setupPlace(name,facts){
const {stores,keys}=facts.desk;
requireMatch(stores.includes(name),'Unknown place '+name);
return journeyText(keys[name],facts);
}
function probeValue(name,[a,b,c]){
switch(name){
case'setting':return config[a];
case'template':return OP_TEMPLATES[a];
case'entities':return extractStreamEntities(a,b);
case'cache':return new Map();
case'samples':return browserSamples(a,b);
case'evaluated':return evaluateBrowserProbe(a,b,el);
case'diagnosed':return evaluateDiagnostic(a,b,c);
case'summed':return summarizeJourneys(a,b,c);
case'bound':return [...installedInteractions.values()];
case'controls':return rowControls;
}
throw Error('Unknown editor value '+name);
}
async function probeAct(act,[a,b,c]){
switch(act){
case'compiled':return compileLiveBundlesInPrism();
case'workspace':return workspaceRequest(a);
case'peer':return runCrossOsUserInteropCheck();
case'browse':return openBrowserUri(...a);
case'studio':return loadSchemaStudio();
case'observe':return observeJourney(a,b);
case'once':{
if(!a.has(b))a.set(b,c());
return a.get(b);
}
case'assign':return Object.assign(a,b);
}
throw Error('Unknown editor act '+act);
}
async function runInPrismTestnet(){
return deskRun('run',{},probes);
}
