async function compileLiveBundlesInPrism(){return deskRun('compile',{})}
function deskValue(value,facts){
if(typeof value==='string')return value[0]==="'"?value.slice(1):value[0]==='='?JSON.parse(value.slice(1)):graphValue(facts,value);
if(!Array.isArray(value)){
const made={};
for(const [key,part] of Object.entries(value)){
const one=deskValue(part,facts),spare=key.endsWith('?');
if(!spare||one!=null)made[spare?key.slice(0,-1):key]=one;
}
return made;
}
const [name,...parts]=value;
if(name==='these')return Object.fromEntries(parts.map(key=>[key,facts[key]]));
if(name==='with'){
const own={...facts},last=parts.pop();
for(const part of parts)Object.assign(own,deskValue(part,own));
return deskValue(last,own);
}
if(name==='map')return deskValue(parts[0],facts).map(row=>deskValue(parts[1],{...facts,row}));
if(name==='rows'){
const [list,ways]=parts.slice(0,2).map(part=>deskValue(part,facts));
return list?.filter(row=>{
const own={...facts,row};
return deskWays(ways,parts[2]?{...own,...deskValue(parts[2],own)}:own);
});
}
const all=parts.map(part=>deskValue(part,facts)),[a,b,c]=all;
switch(name){
case'list':return all;
case'or':return all.find(Boolean)??all.at(-1);
case'else':return a??b;
case'not':return !a;
case'same':return sameRecord(a,b);
case'holds':return deskWays(a,b??facts);
case'flag':return Boolean(a);
case'differs':return a!==b;
case'has':return a!=null&&Object.hasOwn(a,b);
case'at':return a!=null&&Object.hasOwn(a,b)?a[b]:undefined;
case'isList':return Array.isArray(a);
case'find':return a?.find(row=>row[b]===c);
case'last':return a.at(-1);
case'pluck':return a.map(row=>row[b]);
case'includes':return a.includes(b);
case'keys':return new Set(all.flatMap(one=>Object.keys(one)));
case'join':return Object.assign({},...all);
case'without':{const {[b]:_,...rest}=a;return rest;}
case'text':return all.map(String).join('');
case'trim':return a.trim();
case'lower':return a?.toLowerCase()??'';
case'copy':return structuredClone(a);
case'frozen':return Object.freeze({...a});
case'many':return Array.isArray(a)?a:[];
case'size':return a.length;
case'unique':return [...new Set(a.filter(Boolean))];
case'concat':return all.flat();
case'flat':return a.flat();
case'entries':return Object.entries(a);
case'only':return Object.fromEntries(Object.keys(b).map(key=>[key,a[key]]));
case'ranked':return [...a].sort((x,y)=>c.indexOf(x[b])-c.indexOf(y[b]));
case'sorted':{
const log=row=>Number(proposalLogIndex(row)||0),by={log:(x,y)=>log(x)-log(y),version:(x,y)=>cmpSemver(x.targetVersion,y.targetVersion)}[b];
return a.sort((x,y)=>c*by(x,y));
}
case'most':return Math.max(a,b);
case'sum':return a+b;
case'integer':return Number.isSafeInteger(a);
case'newer':return cmpSemver(a,b)>0;
case'after':return a.slice(b,c);
case'split':return String(a).split(b);
case'number':return Number(a);
case'spelled':return typeof a==='string'&&a.length===b&&[...a].every(x=>c.includes(x));
case'json':return JSON.stringify(a,null,b);
case'parse':return JSON.parse(a);
case'canon':return canonJsonStr(a);
case'encoded':return UOR_TE.encode(a);
case'decoded':return new TextDecoder().decode(a);
case'bytes':return b64d(a);
case'digest':return releaseDigest(a instanceof Uint8Array?a:UOR_TE.encode(a));
case'measured':return measured(a);
case'valid':return WebAssembly.validate(a);
case'report':return deskReport(a,facts);
case'within':return a.filter(one=>b!=null&&Object.hasOwn(b,one));
case'options':return Array.from(el(a).options,option=>option.value);
case'open':return Array.from(el(a).querySelectorAll(b)).filter(item=>!item.disabled);
case'field':return el(a).value;
case'entry':return el(a)?.value;
case'shown':return all.find(id=>el(id));
case'keeps':return b.some(text=>el(a)?.textContent.includes(text));
case'worded':return journeyText(a,facts);
case'message':return journeyText(facts.desk.messages[a],facts);
case'headers':return draftOptions(a);
case'identity':return privateIdentity();
case'owner':return journeyOwner();
case'scope':return scmNamespaceScope;
case'actionable':return actionableProposal(a);
case'visible':return visibleProposals();
case'reviewed':return reviewedProposal(a);
case'ruling':return reviewDecision(a,config.scmReview.quorum);
case'matching':return a.filter(op=>b.some(row=>deskValue(c,{...facts,row})===deskValue(c,{...facts,row:op})));
case'statement':return preparedStatement(a);
case'partLimit':return partitionPlan.limit;
case'pieces':return stageParts(a,b,c);
case'base64':return b64e(a);
case'chosen':return selectedFields();
case'picked':return el(a).selectedOptions[0];
case'forms':return formSelection;
case'joined':return a.join(b);
case'ordered':return [...a].sort();
case'sure':return journeyStep(a,facts);
case'recalled':return sessionStorage.getItem(a);
case'linked':return checkpointSource(a,b,c);
case'confirmed':return confirmedRevision(a,b);
}
return setupValue(name,all,facts);
}
async function deskAct(act,given,facts){
const {desk:plan}=facts,[a,b,c,d]=given;
if(Object.hasOwn(plan.flows,act))return deskRun(act,given.length?a:facts,plan);
switch(act){
case'call':return mcpCall(plan.method,...given);
case'keyed':return mcpCall(plan.method,a,draftOptions(b));
case'store':return draftRequest({name:desk.drafts,arguments:a});
case'key':return deriveDraftKey();
case'sha256':return uorSha256Hex(a);
case'transition':return checkTransitions(a,b);
case'request':return journeyAsk(...given);
case'settle':return journeyWrite(a,b,c&&((n,of)=>journeyStatus(el(facts.status))(c,{...facts,n,of})));
case'together':return Promise.all(b.map(item=>waitForCausalWrite(()=>deskRun(a,{...c,item},plan),{controller:c.controller})));
case'note':return journeyStatus(el(a))(b,facts);
case'notice':return pushNotification(a,b);
case'log':return console[a](b,facts.failure);
case'stop':throw Error(a);
case'confirm':return confirm(a);
case'custody':return loadExistingCustody();
case'newKey':return newCustodyKey(a,b);
case'saveKey':return custodyGetAllVaultKeys(a,b);
case'summary':return renderCustodySummary();
case'sign':return signedEnvelope(a,b,c);
case'head':return proposalHead();
case'reload':return loadPlatformData();
case'prisms':return refreshPersonalNamespacePrisms(a);
case'startPrisms':return void refreshPersonalNamespacePrisms();
case'keepScope':return void(scmNamespaceScope=a);
case'confirmReview':return void(confirmedReview=a&&Object.freeze(a));
case'checkReview':return checkedReviewStatement(a,b,c);
case'checkPart':return proposalReview().countersign(a,b,c);
case'requireCurrent':return requireCurrentReview(a,b,c);
case'checkCommit':return checkPersonalStatement(a,b);
case'recordCommit':return recordPersonalCommit(...given);
case'handoff':return reviewHandoff(a,text=>journeyStatus(el(facts.status))('progress',{text}));
case'readback':return assemblyReadback(a,b);
case'finish':return finishGraphHandoff(...given);
case'authorize':return proposalReview().authorize(a,b,proposalHead,()=>deskValue(plan.callbacks[c],facts),(pae,proved)=>{
deskPut(facts,d,proved);
return signPaeB64(pae);
});
case'hide':{const node=el(a);if(node)node.hidden=b;return;}
case'mark':return void el(a)?.classList.toggle('btn-primary',b);
case'views':return el(a).replaceChildren(...(c??[]).flatMap(row=>journeyView(plan.views[b],row)));
case'addCard':return el(a)?.prepend(...journeyView(plan.views[b],c));
case'dropCards':for(const card of [...el(a)?.children??[]])if((card.querySelector(b)?.textContent||'').startsWith(c))card.remove();return;
case'remember':return sessionStorage.setItem(a,b);
case'forget':return sessionStorage.removeItem(a);
case'write':return txt(a,b);
case'fill':return void(el(a).value=b);
case'allow':return void(el(a).disabled=!b);
case'offer':for(const option of el(a).options)option.disabled=!b.includes(option.value);return;
case'hold':for(const item of a)item.disabled=b;return;
case'label':return deskLabel(a,b,facts);
case'say':return deskLabel(desk.places.status,a,facts);
case'show':return deskShow(a);
case'graph':return showWorkspaceGraph(a.graph,a);
case'menus':return restoreMenus(a);
case'layout':return deskLayout(a,facts);
case'next':return nextLabel(a);
case'target':return targetName();
case'fields':return listFields(a,[],a,el(b));
case'choices':for(const [label,value] of b)el(a).add(new Option(label,value??label));return;
case'span':{
const list=el(a);
list.multiple=Boolean(b);
if(b)list.size=b;else list.removeAttribute('size');
return;
}
case'destination':return machineField(a);
case'draw':return drawMachine(...given);
case'contract':return showContract();
case'service':return serviceField(a);
case'checkGraph':return checkedGraphOperations(...given);
case'checkPlan':return checkPrivatePlan(...given);
case'pins':return resumePins(a,b);
case'sendHandoff':return sendHandoff(...given);
}
return setupAct(act,given,facts);
}
