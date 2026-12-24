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
}finally{
if(row.after)await deskRun(row.after,facts);
}
if(row.as)deskPut(facts,row.as,out);
}
if(Object.hasOwn(row,'return'))return deskValue(row.return,facts);
}
}
function deskPut(facts,path,value){
const [name,key,...more]=path.split('.');
if(more.length||(key===undefined?['editor','desk','authoring','all','__proto__'].includes(name):!desk.writes.includes(path)))throw Error('Editor flow writes '+path);
if(key===undefined)facts[name]=value;else facts[name][key]=value;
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
case'spelled':return typeof a==='string'&&a.length===b&&[...a].every(x=>c.includes(x));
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
case'within':return a.filter(one=>b!=null&&Object.hasOwn(b,one));
case'options':return Array.from(el(a).options,option=>option.value);
case'open':return Array.from(el(a).querySelectorAll(b)).filter(item=>!item.disabled);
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
case'call':return mcpCall(desk.method,...given);
case'keyed':return mcpCall(desk.method,a,draftOptions(b));
case'store':return draftRequest({name:desk.drafts,arguments:a});
case'key':return deriveDraftKey();
case'sha256':return uorSha256Hex(a);
case'transition':return checkTransitions(a,b);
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
case'select':return selectService(a);
case'destination':return machineField(a);
case'draw':return drawMachine(...given);
case'composition':return editor.composition();
case'contract':return showContract();
case'service':return serviceField(a);
case'checkGraph':return checkedGraphOperations(a);
case'checkPlan':return checkPrivatePlan(...given);
case'pins':return resumePins(a,b);
case'sendHandoff':return sendHandoff(...given);
}
throw Error('Unknown editor act '+act);
}
function deskShow(value){
txt(desk.places.output,JSON.stringify(value,null,2));
}
function selectedFields(){
return Array.from(el(desk.places.fields).selectedOptions,option=>option.value);
}
