function probePick(value,path){
 return path?path.split('.').reduce((v,key,i)=>i?v?.[key]:v[key],value):value;
}
async function probeFetch(kind,path,data){
 const init=structuredClone(probes.requests[kind]);
 if(data!==undefined)init.body=JSON.stringify(data);
 return fetch(path,init);
}
async function probeGraph(query,vars,key){
 return (await gql(query,vars))?.[key];
}
const probeSources={
 graph:(_,...a)=>probeGraph(...a),
 trial(_,ops){
  const [query,key]=probes.trial;
  return probeGraph(query,{ops:typeof ops==='string'?[OP_TEMPLATES[ops]]:ops},key);
 },
 read:async(_,path,pick)=>probePick(await (await probeFetch('read',path)).json(),pick),
 status:async(_,...a)=>(await probeFetch(...a)).status,
 answer:async(_,path,data,pick)=>probePick(await (await probeFetch('post',path,data)).json(),pick),
 async reply(_,path,data,keys){
  const r=await probeFetch('post',path,data),body=await r.text(),parsed=r.ok?JSON.parse(body):{};
  return{ok:r.ok,body,...Object.fromEntries(keys.map(k=>[k,parsed[k]]))};
 },
 stream:async(_,path,source)=>extractStreamEntities(await probeSources.read(_,path),source).entries,
 state:(_,key)=>state[key],
 setting:(_,key)=>config[key],
 model:({model},key)=>model[key],
 style(_,names){
  const css=getComputedStyle(document.documentElement);
  return Object.fromEntries(Object.entries(names).map(([k,v])=>[k,css.getPropertyValue(v).trim()]));
 },
 offers:(_,name)=>name in globalThis,
 worker:()=>!!navigator.serviceWorker,
 async compile({run},view){
  const cp=await compileLiveBundlesInPrism(),t=await workspaceRequest({view,expectedSource:cp.source});
  run.compilation=cp;run.parent=t.parentRevision;
  return{kernel:!!cp.uorKernelBundle,app:!!cp.prismAppBundle,test:t};
 },
 written(_,verbs,names){
  const page=document.body.innerHTML;
  return names.map(x=>({found:verbs.some(v=>page.includes(v+x))}));
 },
 peer:()=>runCrossOsUserInteropCheck(),
 open:(_,uri)=>openBrowserUri(uri,false,null,false),
 form:()=>loadSchemaStudio(),
 attribute:(_,id,name)=>el(id)?.getAttribute(name),
 present:(_,id,query)=>!!el(id)?.querySelector(query),
 count:(_,id,query)=>el(id)?.querySelectorAll(query).length,
 each:(_,query,names)=>[...document.querySelectorAll(query)].map(n=>Object.fromEntries(Object.entries(names).map(([k,v])=>[k,n.getAttribute(v)]))),
 stored(_,prefix,value){
  const k=prefix+crypto.randomUUID(),data=JSON.stringify(value);
  try{localStorage.setItem(k,data);return localStorage.getItem(k)===data}finally{localStorage.removeItem(k)}
 }
};
async function probePort(plan,context){
 const get=([source,...args])=>{
  requireMatch(Object.hasOwn(probeSources,source),'Unknown measurement source');
  return probeSources[source](context,...args);
 };
 if(typeof plan[0]==='string')return get(plan);
 const out={};
 for(const step of plan){
  const rows=typeof step[0]==='string'?[step]:step,values=await Promise.all(rows.map(([,...row])=>get(row)));
  rows.forEach(([name],i)=>name==='*'?Object.assign(out,values[i]):name&&(out[name]=values[i]));
 }
 return out;
}
function browserSamples(model,run){
 const c=Object.create(null),{ports}=probes;
 for(const [name,[port,fields]] of Object.entries(model.browserMeasurements))c[name]=async()=>{
  if(!Object.hasOwn(ports,port))throw Error('Unknown measurement source');
  const data=await probePort(ports[port],{model,run}),values=Object.create(null);
  for(const [key,expr] of Object.entries(fields))values[key]=probeProject(data,expr);
  return values;
 };
 return c;
}
@project@
function evaluateBrowserProbe({id,probe},values,element){
 const seen=Object.create(null),{checks,description}=probe;
 const measure=name=>{
  const value=name.startsWith('element.')?!!element(name.slice(8)):Object.hasOwn(values,name)?values[name]:undefined;
  if(!['number','boolean','string'].includes(typeof value))throw Error('Missing measurement '+name);
  return seen[name]=value;
 };
 if(!Array.isArray(checks)||!checks.length)throw Error('Missing probe conditions');
 const rejected=[];
 for(const check of checks){
  if(!Array.isArray(check)||check.length!==3)throw Error('Invalid condition');
  const [name,test,expected]=check,value=measure(name);
  if(test==='equals'?value!==expected:test==='minimum'?!(Number.isSafeInteger(value)&&Number.isSafeInteger(expected)&&value>=expected):true)rejected.push(name);
 }
 const detail=rejected.length?journeyText(probes.run.failed,{names:rejected.join(', ')}):description.map(t=>typeof t==='string'?t:measure(t.measure)).join('');
 return{id,pass:!rejected.length,detail,evidence:{values:seen,rejected}};
}
function intentFaults(model){
 const {digest,unbound,mismatch}=probes.intents,out=[],rows=[...installedInteractions.values()];
 const short=x=>releaseDigest(UOR_TE.encode(canonJsonStr(x))).slice(...digest);
 for(const {prism,uri,intentContract} of model.builtInPrisms){
  const {actions,rowActions}=intentContract||{};
  for(const [action,want] of Object.entries(actions||{})){
   const found=rows.filter(e=>e.binding.operation===action);
   if(short({bindings:found.map(e=>e.binding),flow:found.length?found[0].flow:null})!==want)
    out.push({action,prism,code:found.length?mismatch:unbound,journeys:found.map(e=>model.elementBindings[e.binding.target]).filter(r=>r&&r.prism===uri).map(r=>r.journey)});
  }
  for(const [action,want] of Object.entries(rowActions||{}))
   if(!Object.hasOwn(rowControls,action)||short(rowControls[action])!==want)out.push({action,prism,code:mismatch,journeys:[]});
 }
 return out;
}
function applyIntentFaults(model,results){
 const {measure,detail,separator}=probes.intents,faults=intentFaults(model);
 if(!faults.length)return;
 const all=model.userJourneys.filter(j=>j.probe&&j.probe.checks.some(c=>c[0]===measure)).map(j=>j.id);
 for(const id of new Set([...all,...faults.flatMap(f=>f.journeys)])){
  let row=results.find(r=>r.id===id);
  if(!row)results.push(row={id});
  const intent=faults.filter(f=>all.includes(id)||f.journeys.includes(id));
  Object.assign(row,{pass:false,detail:[...new Set(intent.map(f=>journeyText(detail,f)))].join(separator),intent});
 }
}
async function runInPrismTestnet(){
 const {run:q}=probes,rows=[],run={},samples=new Map();let report;
 txt(q.summary,q.running);
 try{
  const model=await fetch(q.model,probes.requests.model).then(r=>r.json()),{modelKappa,...body}=model;
  if(!modelKappa||modelKappa!==config.modelKappa||releaseDigest(UOR_TE.encode(canonJsonStr(body)))!==modelKappa)throw Error(q.changed);
  const sources=browserSamples(model,run),journeys=key=>model.userJourneys.filter(j=>j[key]);
  for(const j of journeys('probe'))try{
   const values=Object.create(null);
   for(const name of j.probe.sample){
    if(!Object.hasOwn(sources,name))throw Error('Unknown measurement source');
    if(!samples.has(name))samples.set(name,Promise.resolve().then(sources[name]));
    Object.assign(values,await samples.get(name));
   }
   rows.push(evaluateBrowserProbe(j,values,el));
  }catch(e){rows.push({id:j.id,pass:false,detail:e.message})}
  if(!run.compilation||!run.parent)throw Error(q.incomplete);
  const target={version:model.controlPlaneSpecVersion,revision:run.parent};
  for(const j of journeys('execution')){const row=await observeJourney(j,target);if(row!==null)rows.push(row)}
  for(const j of journeys('diagnostic'))rows.push(evaluateDiagnostic(model,j,rows));
  applyIntentFaults(model,rows);
  report=summarizeJourneys(model,rows,run.compilation);
 }catch(e){
  rows.push({id:q.exception,pass:false,detail:e.message});
  report={type:q.type,version:config.consoleVersion,passed:rows.filter(r=>r.pass).length,total:rows.length,allPassed:false,results:rows};
 }
 const text=journeyText(q.total,report);
 txt(q.summary,text);
 txt(q.output,JSON.stringify(report,null,2));
 pushNotification(q.channel,journeyText(q.notice,{text}));
 return report;
}
