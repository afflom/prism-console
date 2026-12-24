// Typed Studio fields. This fragment replaces the field list inside
// renderStudioFields: one field per top-level field and per nested leaf, each
// with its JSON path and parsed by the type it already holds.
const studio=config.studio.fields,numberSyntax=new RegExp(config.studio.numbers.pattern);
const parseTypedValue=(rawStr,origVal)=>{
if(typeof origVal==='boolean'){
if(rawStr==='true')return true;
if(rawStr==='false')return false;
throw Error('Boolean value required (true or false).');
}
if(typeof origVal==='number'){
const n=Number(rawStr);
if(!numberSyntax.test(rawStr)|| !Number.isFinite(n))throw Error('Finite numeric value required.');
return n;
}
if(origVal===null){
if(rawStr==='' || rawStr==='null')return null;
throw Error('This field is null. Change its type in the raw JSON.');
}
if(typeof origVal==='object'){
const kind=v=>Array.isArray(v)?'array':v===null?'null':typeof v;
const sameTypes=(a,b)=>kind(a)===kind(b)&&(a===null || typeof a!=='object' ||
Object.keys(b).every(key=>!Object.hasOwn(a,key)|| sameTypes(a[key],b[key])));
const next=JSON.parse(rawStr);
const pending=[next];
while(pending.length){
const item=pending.pop();
if(typeof item==='number'&&!Number.isFinite(item))throw Error('Finite numeric value required.');
if(item&&typeof item==='object')for(const child of Object.values(item))pending.push(child);
}
if(!sameTypes(origVal,next))throw Error('Keep the type of every existing nested value.');
return next;
}
return rawStr;
};
const blocked=studio.blockedNames;
const fields=[];
// An empty record or list has no leaf and is edited as one JSON value.
const visit=(v,path)=>{
if(v!==null && typeof v==='object' && Object.keys(v).length){
for(const key of Object.keys(v))if(!blocked.includes(key))visit(v[key],[...path,Array.isArray(v)?Number(key):key]);
}else fields.push([path,v]);
};
for(const key of Object.keys(opObj))if(!studio.exclude.includes(key)&& !blocked.includes(key))visit(opObj[key],[key]);
const required=state.lastSchema?.operationVocabulary?.find(row=>row?.op===opObj.op)?.required ||[];
for(const key of required){
if(!studio.exclude.includes(key)&& !blocked.includes(key)&& !Object.hasOwn(opObj,key)&& !Object.hasOwn(pl,key))
fields.push([[key],key===studio.payload?{}:'']);
}
const names=fields.map(([path])=>(path[0]===studio.payload && path.length>1?path.slice(1):path).join(studio.separator));
const rows=fields.map(([fieldPath,origVal],i)=>[
names.indexOf(names[i])===names.lastIndexOf(names[i])?names[i]:fieldPath.join(studio.separator),
(origVal!==null && typeof origVal==='object')?JSON.stringify(origVal):String(origVal??''),false,origVal,fieldPath]);
for(const[k,val,inPl,origVal,fieldPath]of rows){
