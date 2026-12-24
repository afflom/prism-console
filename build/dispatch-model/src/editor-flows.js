async function rebuildWorkspace(context={}){
return deskRun('rebuild',{context});
}
async function workspaceRequest(context){
return deskRun('ask',{context});
}
async function draftRequest(call){
return deskRun('draft',{call});
}
async function editWorkspace(asked,form,raw,draft,index,summary,operations,to,recovery,event){
await deskRun('click',{asked,form,raw,draft,index,summary,operations,to,recovery,event});
}
async function deskRun(name,facts){
Object.assign(facts,{editor,desk,authoring:config.authoring,all:facts});
for(const row of desk.flows[name]){
if(row.if&&!deskWays([row.if].flat(),facts))continue;
if(row.by){
const next=row.of.find(flow=>graphValue(facts,row.by)[flow]);
if(next)return deskRun(next,facts);
continue;
}
for(const item of row.each?deskValue(row.each,facts):[facts.item]){
facts.item=item;
for(const [path,value] of Object.entries(row.let??{}))deskPut(facts,path,deskValue(value,facts));
if(row.check)deskStep(row.check,facts);
if(!row.do)continue;
const [act,...given]=[row.do].flat();
let out;
try{
out=await deskAct(act,given.map(value=>deskValue(value,facts)),facts);
}catch(error){
if(!row.caught&&!row.refuse)throw error;
facts.error=error.message;
if(row.caught)await deskRun(row.caught,facts);
if(row.refuse)throw deskRefusal(row.refuse,error);
}
if(row.as)deskPut(facts,row.as,out);
}
if(Object.hasOwn(row,'return'))return deskValue(row.return,facts);
}
}
function deskPut(facts,path,value){
const keys=path.split('.'),last=keys.pop();
keys.reduce((at,key)=>at[key],facts)[last]=value;
}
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
const all=parts.map(part=>deskValue(part,facts)),[a,b,c]=all;
switch(name){
case'list':return all;
case'or':return a||b;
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
case'after':return a.slice(b);
case'split':return String(a).split(b);
case'number':return Number(a);
case'hex':return typeof a==='string'&&a.length===b&&/^[a-f0-9]+$/.test(a);
case'json':return JSON.stringify(a);
case'parse':return JSON.parse(a);
case'canon':return canonJsonStr(a);
case'encoded':return UOR_TE.encode(a);
case'decoded':return new TextDecoder().decode(a);
case'bytes':return b64d(a);
case'digest':return releaseDigest(a instanceof Uint8Array?a:UOR_TE.encode(a));
case'measured':return measured(a);
case'valid':return WebAssembly.validate(a);
case'report':return deskReport(a,facts);
case'field':return el(a).value;
case'chosen':return selectedFields();
case'recalled':return sessionStorage.getItem(a);
case'linked':return checkpointSource(a,b,c);
case'confirmed':return confirmedRevision(a,b);
}
throw Error('Unknown editor value '+name);
}
async function deskAct(act,given,facts){
if(Object.hasOwn(desk.flows,act))return deskRun(act,given.length?given[0]:facts);
const [a,b]=given;
switch(act){
case'call':return mcpCall('tools/call',...given);
case'keyed':return mcpCall('tools/call',a,draftOptions(b));
case'store':return draftRequest({name:desk.drafts,arguments:a});
case'key':return deriveDraftKey();
case'sha256':return uorSha256Hex(a);
case'transition':return checkTransitions(a,b);
case'remember':return sessionStorage.setItem(a,b);
case'forget':return sessionStorage.removeItem(a);
case'write':return txt(a,b);
case'fill':return void(el(a).value=b);
case'label':return deskLabel(a,b,facts);
case'say':return deskLabel('workspace-status',a,facts);
case'show':return deskShow(a);
case'graph':return showWorkspaceGraph(a.graph,a);
case'menus':return restoreMenus(a);
case'select':return selectService(a);
case'destination':return machineField(a);
case'draw':return drawMachine(...given);
case'composition':return editor.composition();
case'contract':return showContract();
case'service':return serviceField(a);
case'commands':return showCommands();
case'checkGraph':return checkedGraphOperations(a);
case'checkPlan':return checkPrivatePlan(...given);
case'pins':return resumePins(a,b);
case'sendHandoff':return sendHandoff(...given);
case'locked':return lockEditor(a,facts);
}
throw Error('Unknown editor act '+act);
}
function sendHandoff(preview,plan,summary,operations,status,recovery){
return saveHandoff(preview,structuredClone(plan),summary,operations,el(status),recovery);
}
async function lockEditor(flow,facts){
const controls=Array.from(el('workspace-editor').querySelectorAll('input,select,textarea,button')).filter(item=>!item.disabled);
editor.busy=true;
for(const item of controls)item.disabled=true;
try{
await deskRun(flow,facts);
}finally{
for(const item of controls)item.disabled=false;
editor.busy=false;
if(facts.listed)showCommands();
}
}
function showCommands(){
const view=editor.testnetRegistry,name=el('workspace-net-name').value.trim(),row=view.instances.find(item=>item.name===name),commands=row?row.availableCommands:view.newInstanceCommands,menu=el('workspace-net-event');
for(const option of menu.options)option.disabled=!commands||!Object.hasOwn(commands,option.value);
if(!menu.selectedOptions.length||menu.selectedOptions[0].disabled)menu.selectedIndex=Array.from(menu.options).findIndex(option=>!option.disabled);
el('workspace-net-apply').disabled=!menu.value;
}
