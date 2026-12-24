async function rebuildWorkspace(context={}){
const reply=await mcpCall('tools/call',deskCall({...context,view:'bundle'})),out=reply?.structuredContent;
deskStep('built',{reply,out});
const {bundle,...receipt}=out,{manifest}=bundle,hash=text=>releaseDigest(UOR_TE.encode(text));
const body=path=>{
const item=bundle.assets?.[path],expected=receipt.outputs?.[path],text=item?.bodyText;
if(item?.bodyBase64){
const data=b64d(item.bodyBase64);
deskStep('binary',{path,mixed:text!==undefined,data,digest:releaseDigest(data),expected});
return data;
}
deskStep('output',{path,text,get digest(){return hash(text)},expected});
return text;
},read=name=>body(desk.paths[name]);
const packed=measured(UOR_TE.encode(JSON.stringify(bundle)));
deskStep('packed',{packed,receipt});
const wasm=b64d(bundle.wasmBase64);
deskStep('kernel',{valid:WebAssembly.validate(wasm),kernel:measured(wasm),sha256:await uorSha256Hex(wasm),manifest,receipt});
const text=read('source'),digests={bundle:packed.digest,source:hash(text)};
deskStep('source',{digests,manifest,receipt});
for(const path of new Set([...Object.keys(receipt.outputs),...Object.keys(bundle.assets)]))body(path);
const app=JSON.parse(read('app')),{modelKappa,...definition}=JSON.parse(read('model'));
deskStep('model',{app,modelKappa,digest:hash(canonJsonStr(definition))});
for(const path of desk.entries)deskStep('entry',{path,digest:hash(body(path)),expected:app.entries[path]});
const source=JSON.parse(text),{handoff,authoring}=source.graph;
Object.assign(digests,{library:hash(read('library')),catalog:hash(read('catalog')),outputs:hash(canonJsonStr(receipt.outputs))});
const facts={source,manifest,receipt,handoff,modelKappa,digests,rules:JSON.parse(read('rules'))},subject=deskReport('subject',facts);
deskStep('subject',{...facts,subject,digest:hash(canonJsonStr(subject))});
return {bundle,receipt,handoff,contracts:authoring.contracts};
}
async function compileLiveBundlesInPrism(){
state.lastCompiledBundles=null;
deskLabel('comp-output','compiling');
const {receipt}=await rebuildWorkspace();
showWorkspaceGraph(receipt.graph,receipt);
const report=deskReport('compiled',{receipt,files:Object.keys(receipt.outputs)});
state.lastCompiledBundles=report;
deskShow(report);
pushNotification('system',deskText('compiled'));
return report;
}
function showWorkspaceGraph(graph,receipt){
el('workspace-graph')?.replaceChildren(...graph.nodes.map((node,i)=>{
const [item,title,kind,uses]=['details','summary','small','p'].map(tag=>document.createElement(tag)),from=(node.inputs||[]).map(id=>graph.nodes.find(n=>n.id===id).label);
kind.textContent=deskText('node',{node,order:String(i+1).padStart(2,'0')});
title.append(kind,document.createTextNode(node.label));
uses.textContent=from.length?deskText('uses',{from:from.join(', ')}):graph.source;
item.append(title,uses,...(node.outputs||[]).map(path=>{
const line=document.createElement('code'),digest=Object.hasOwn(desk.digests,path)?graphValue(receipt,desk.digests[path]):receipt.outputs[path];
deskStep('node',{path,digest});
line.textContent=deskText('file',{path,digest:digest.slice(7)});
return line;
}));
return item;
}));
}
async function executeMachine(machines,{prism,state:from,event},start){
const chosen=machines.find(m=>m.prism===prism);
if(!chosen)return {error:'UNKNOWN_PRISM'};
const {uml}=chosen.facets;
if(!uml.states.includes(from))return {error:'UNKNOWN_STATE'};
if(!uml.transitions.some(t=>t.event===event))return {error:'UNKNOWN_EVENT'};
const refuse=()=>{throw Error('Transition requested host access.')},{workspace_transition:step}=(await start({uor_host:new Proxy(Object.create(null),{get:()=>refuse})})).exports;
let checked=0,nextState;
for(const [i,machine] of machines.entries()){
const {states,transitions}=machine.facets.uml,base=256*i,events=[...new Set(transitions.map(t=>t.event))];
for(const [s,at] of states.entries())for(const [e,name] of events.entries()){
const edge=transitions.find(t=>t.from===at&&t.event===name),want=edge?base+states.indexOf(edge.to):-1,got=step(base+s,e);
if(got!==want)throw Error('Transition mismatch in '+machine.prism);
if(machine===chosen&&at===from&&name===event&&got!==-1)nextState=states[got-base];
checked++;
}
}
return nextState===undefined?{error:'TRANSITION_UNAVAILABLE'}:{prism,from,event,nextState,checked};
}
function drawMachine(index,to,checked){
const {uml}=editor.machine,edge=uml.transitions[index];
deskStep('destination',{edge,listed:uml.states.includes(to)});
el('workspace-transitions').replaceChildren(...uml.transitions.map((row,i)=>{
const item=el('workspace-edge').content.firstElementChild.cloneNode(true);
if(i===index)item.setAttribute('aria-current','true');
for(const cell of item.querySelectorAll('[data-node]')){
const {node}=cell.dataset;
cell.textContent=i===index&&node==='to'?to:row[node];
}
return item;
}));
deskLabel('workspace-change','change',{edge,to,checked});
}
function machineField(index){
const edge=editor.machine.uml.transitions[index];
deskStep('transition',{edge});
el('workspace-next-state').value=edge.to;
drawMachine(index,edge.to);
}
async function checkTransitions(bundle,edit){
const {builtInPrisms}=JSON.parse(bundle.assets[desk.paths.model].bodyText),kernel=await WebAssembly.compile(b64d(bundle.wasmBase64));
const checked=await executeMachine(builtInPrisms,{prism:edit.prism,state:edit.from,event:edit.event},imports=>WebAssembly.instantiate(kernel,imports));
deskStep('verified',{checked,edit});
return checked;
}
const editor={base:null,preview:null,prior:null,fields:[],selection:0};
const desk=@prism:workspaceEditor@;
function deskStep(name,facts){
const [error,...rules]=desk.steps[name];
requireMatch(rules.length&&journeyIs(rules,facts),journeyText(error,facts));
}
function deskText(name,facts){
return journeyText(desk.texts[name],facts);
}
function deskLabel(id,name,facts){
txt(id,deskText(name,facts));
}
function deskShow(value){
txt('comp-output',JSON.stringify(value,null,2));
}
function deskReport(name,facts){
return Object.fromEntries(Object.entries(desk.reports[name]).map(([key,path])=>[key,path[0]==='='?JSON.parse(path.slice(1)):graphValue(facts,path)]));
}
function deskWays(ways,facts){
return ways.some(rules=>journeyIs(rules,facts));
}
function deskLayout(name,facts){
for(const [id,ways] of Object.entries(desk.layouts[name]))el(id).hidden=!deskWays(ways,facts);
}
function deskCall(context){
const [name,action]=desk.compiler;
return {name,arguments:{action,context}};
}
function deskRefusal(name,error){
const known=desk.refusals[name];
return Object.hasOwn(known,error.message)?Error(known[error.message]):error;
}
function nextLabel(name){
el('workspace-next-label').firstChild.textContent=deskText(name);
}
function targetName(){
txt('workspace-service-name',el('workspace-target').selectedOptions[0].textContent);
}
function serviceField(index){
const field=editor.fields[Number(index)];
if(!field)return;
el('workspace-value').value=String(field.value);
deskLabel('workspace-service-binding','field',{field,type:typeof field.value});
}
function selectedFields(){
return Array.from(el('workspace-field').selectedOptions,option=>option.value);
}
function showContract(){
if(!editor.contract)return;
const {catalog,define,service}=editor.contract,chosen=selectedFields(),contract=catalog.contracts[chosen[0]],targets=define?chosen:contract?.targets||[];
deskLabel('workspace-service-inputs','contractFields',{names:targets.map(key=>catalog.fields[key].label).join(' · ')});
deskLabel('workspace-service-binding','contract',{define,contract,hint:formSelection.options.hints[service],field:catalog.fields[targets[0]]});
}
async function selectService(form){
const turn=++editor.selection,[mode,...rest]=form.split('/'),name=rest.join('/'),flags=config.authoring.modes[mode]||{},list=el('workspace-field'),value=el('workspace-value'),next=el('workspace-next-state');
Object.assign(editor,{preview:null,fields:[],service:null,machine:null,contract:null,composition:null});
deskLayout('start',{flags,edit:el('workspace-target').selectedOptions[0]?.dataset.edit});
nextLabel('destination');
next.replaceChildren();
deskLabel('workspace-field-title','fieldTitle',{flags});
value.value='';
value.disabled=Boolean(flags.fields||flags.policy);
list.replaceChildren();
list.multiple=false;
list.removeAttribute('size');
txt('workspace-status','');
const show=flags.record?selectRecord:mode===formSelection.interface?selectInterface:formSelection.projections.includes(mode)||flags.replacement?selectInputs:flags.contract?selectContract:deskWays(desk.models,{flags})?selectModel:null;
await show?.({mode,name,rest,flags,list,value,next,read:async view=>{
const reply=await workspaceRequest({view,...(editor.prior||{})});
return turn===editor.selection?reply:null;
}});
}
async function selectRecord({read,list,value,next}){
const model=await read('model');
if(!model)return;
const {recordSources}=model,most=model.graph.authoring.forms.factorRecord.maxColumns;
deskLayout('record',{});
nextLabel('recordSource');
deskLabel('workspace-field-title','recordTitle');
deskLabel('workspace-service-name','recordName');
deskLabel('workspace-service-binding','recordHint');
for(const id of Object.keys(recordSources).sort())next.add(new Option(id,id));
list.multiple=true;
list.size=desk.listSize;
let shown;
editor.composition=()=>{
if(shown!==next.value){
shown=next.value;
list.replaceChildren();
for(const id of recordSources[shown]||[])list.add(new Option(id,id));
}
const chosen=selectedFields();
value.disabled=!chosen.length||chosen.length>most;
deskLabel('workspace-service-inputs','recordFields',{names:chosen.join(' · ')});
};
editor.composition();
}
async function selectInterface({read,name,list,value}){
const model=await read('model');
if(!model)return;
const {composition:{fields,targets},formSelection:form}=model.graph.authoring,target=targets[name];
deskLayout('interface',{});
txt('workspace-service-name',target.label);
deskLabel('workspace-field-title','interfaceTitle');
deskLabel('workspace-service-binding','interfaceHint',{form});
list.multiple=true;
list.size=form.fieldLimit;
for(const id of target.fields)list.add(new Option(deskText('option',fields[id]),id));
editor.composition=()=>{
const chosen=selectedFields();
value.disabled=!chosen.length||chosen.length>form.fieldLimit;
deskLabel('workspace-service-inputs','interfaceFields',{names:chosen.map(id=>fields[id].label).join(' · ')});
};
editor.composition();
}
async function selectInputs({read,mode,name,rest,flags,list,value,next}){
deskLayout('inputs',{});
value.disabled=true;
targetName();
deskLabel('workspace-service-inputs','readingInputs');
txt('workspace-service-binding','');
const model=await read('model');
if(!model)return;
const {composition:{fields,operators,interfaces},formSelection:form}=model.graph.authoring,values=model.runtime.services[desk.values].output,replaced=flags.replacement?values[name]:null;
const [operator,scope=formSelection.options.defaultScope]=replaced?[replaced.operator,replaced.scope]:rest,{inputs,type}=operators[operator],pair=inputs.length===2;
if(replaced)el('workspace-value-label').hidden=true;
deskLabel('workspace-field-title','firstInput');
nextLabel('secondInput');
el('workspace-next-label').hidden=inputs.length===1;
for(const [i,wanted] of inputs.entries())for(const [id,field] of Object.entries({...fields,...values}))if(deskWays(desk.inputs,{field,type:wanted,scope,shared:formSelection.options.sharedScope,listed:interfaces[scope].fields?.includes(id),later:replaced&&field.position!==undefined&&!(field.position<replaced.position)}))(i?next:list).add(new Option(deskText('option',{label:field.label||id,type:wanted}),id));
editor.composition=()=>{
if(pair){
for(const option of next.options)option.disabled=option.value===list.value;
if(next.selectedOptions[0]?.disabled)next.value=Array.from(next.options).find(option=>!option.disabled)?.value||'';
}
const ready=Boolean(list.value&&(!pair||next.value));
value.disabled=Boolean(replaced)||!ready;
deskLabel('workspace-service-inputs','inputs',{names:[list.value,pair&&next.value].filter(Boolean).join(' · '),type});
deskLabel('workspace-service-binding','inputsHint',{replaced,ready,name,form,mode,required:formSelection.required,message:interfaces[scope].message,wanted:inputs.join(' and ')});
};
editor.composition();
}
async function selectContract({read,name,flags,list,value}){
const define=Boolean(flags.multiple),{single,applicable}=formSelection.options;
deskLayout('interface',{});
targetName();
deskLabel('workspace-field-title','contractTitle',{define});
value.disabled=true;
const view=await read('graph');
if(!view)return;
const catalog=view.graph.authoring;
editor.contract={catalog,define,service:name};
if(define&&!single.includes(name)){
list.multiple=true;
list.size=desk.listSize;
}
for(const [id,row] of Object.entries(define?catalog.fields:catalog.contracts))if(define?row.type===name:applicable.includes(row.type))list.add(new Option(define?row.label:id,id));
value.disabled=!list.options.length;
showContract();
}
async function selectModel({read,mode,name,flags,list,value,next}){
txt('workspace-service-name',name);
deskLabel('workspace-service-inputs','readingModel');
txt('workspace-service-binding','');
const model=await read('model');
if(!model)return;
const fill=(number,label,facts)=>{
deskLabel('workspace-service-inputs',label,facts);
deskLabel('workspace-service-binding',label+'Hint',facts);
value.value=String(number);
value.disabled=false;
};
if(flags.reader){
const [span,limit]=name.split('.'),number=model.runtime.spans[span]?.[limit],setting=model.graph.contextSchema.properties.edits.items.allOf.find(row=>row.if.properties.op.const===mode).then.oneOf.find(row=>row.properties.setting.const===name);
deskStep('reader',{setting,known:Number.isSafeInteger(number)});
txt('workspace-service-name',setting.title);
fill(number,'reader',{span,limit,range:setting.properties.value});
return;
}
if(flags.policy){
const policy=model.flowPolicy;
deskStep('policy',{known:Number.isSafeInteger(policy?.[name])});
targetName();
fill(policy[name],'policy',{policy});
return;
}
if(flags.machine){
const {uml}=model.machines[name];
editor.machine={name,uml};
txt('workspace-machine-name',el('workspace-target').selectedOptions[0].textContent);
deskLabel('workspace-initial','initial',{uml});
uml.transitions.forEach((edge,i)=>list.add(new Option(deskText('edge',{edge}),String(i))));
for(const id of uml.states)next.add(new Option(id,id));
deskStep('machine',{uml});
machineField(0);
el('workspace-diagram').hidden=false;
return;
}
const definition=model.runtime.services[name],{output}=definition;
editor.service={name,definition};
deskLabel('workspace-service-inputs','service',{names:definition.inputs.join(', '),definition});
listFields(output,[],output,list);
const some=editor.fields.length>0;
el('workspace-field-label').hidden=!some;
value.disabled=!some;
if(some)serviceField(0);else deskLabel('workspace-service-binding','derived',{model:output.$model});
}
function listFields(node,path,output,list){
const {only,labels,hiddenKeys,exclude,defaultLabel}=config.authoring.constants,label=labels[path[0]];
if(node!==null&&typeof node==='object'){
const parent=path.at(-1);
for(const [key,child] of Object.entries(node))if(!(hiddenKeys.includes(key)||exclude[parent]?.includes?.(key)||Array.isArray(only[parent])&&!only[parent].includes(key)||label?.depth===path.length&&label.name===key))listFields(child,[...path,Array.isArray(node)?Number(key):key],output,list);
}else if(node!=null){
const rows=output[path[0]],named=label?.name,last=label?.last&&path.length===2&&Number(path[1])===rows.length-1;
const text=last?label.last:(named?rows[path[1]][named]+' · ':'')+(path.slice(named?label.depth:0).map(key=>String(key).replace(/^\$/,'')).join(' › ')||defaultLabel);
list.add(new Option(text,String(editor.fields.push({value:node,path,label:text})-1)));
}
}
async function workspaceRequest(context){
const reply=await mcpCall('tools/call',deskCall(context));
deskStep('answer',{reply});
return reply.structuredContent;
}
async function draftRequest(call){
const key=await deriveDraftKey();
deskStep('draftKey',{key});
const reply=await mcpCall('tools/call',call,draftOptions(key)),out=reply?.structuredContent;
if(workspaceGuards.pending({failed:Boolean(reply?.isError),code:out?.code,action:call.arguments.action}))return out;
deskStep('stored',{reply});
return out;
}
function savedDraft(args){
return draftRequest({name:desk.drafts,arguments:args});
}
async function pinWorkspace(){
const {sourceBlake3}=await workspaceRequest({view:'graph'});
deskStep('pinned',{changed:Boolean(editor.base)&&sourceBlake3!==editor.base});
return editor.base=sourceBlake3;
}
function clearReview(){
editor.review=null;
deskLabel('workspace-handoff','review');
}
function restoreMenus(bundle){
const menu=el('workspace-target');
for(const node of menu.querySelectorAll('[data-draft-interface]'))node.remove();
if(!bundle)return;
const add=(node,id,to)=>{
node.dataset.draftInterface=id;
to.append(node);
};
(function visit(nodes){
for(const node of nodes){
if(node.attributes?.id!=='workspace-target'){
if(node.children)visit(node.children);
continue;
}
for(const {element,attributes,children} of node.children){
if(element==='option'&&typeof attributes?.value==='string'){
const {value}=attributes;
if(!Array.from(menu.options).some(option=>option.value===value))add(new Option(children[0],value),value,menu);
continue;
}
const id=attributes?.['data-interface'];
if(!id||Array.from(menu.children).some(group=>group.dataset.interface===id))continue;
const group=document.createElement('optgroup');
group.label=attributes.label;
group.append(...children.map(option=>new Option(option.children[0],option.attributes.value)));
add(group,id,menu);
}
}
})(JSON.parse(bundle.assets[desk.paths.model].bodyText).document);
}
async function editWorkspace(name,form,raw,draft,index,summary,operations,to,recovery,event){
if(editor.busy)return;
const status=el('workspace-status'),{actions,modes,messages}=config.authoring;
requireMatch(Object.hasOwn(actions,name),deskText('unknown'));
const action=actions[name];
if(action.renderCommands){
editor.updateCommands?.();
return;
}
if(!action.handoff)clearReview();
if(action.selectForm){
try{await selectService(form)}catch(error){status.textContent=error.message}
return;
}
if(action.redraw){
editor.preview=null;
status.textContent='';
if(editor.machine){
if(action.selectField)machineField(Number(index));else drawMachine(Number(index),to);
}else if(editor.composition)editor.composition();else if(editor.contract)showContract();else serviceField(index);
return;
}
if(action.reset){
restoreMenus();
editor.reference=editor.prior=editor.preview=null;
el('workspace-target').value=action.form;
el('workspace-draft').value='';
await selectService(action.form);
deskLabel('workspace-branch','stableBranch');
deskLabel('comp-output','idle');
return;
}
const edited=JSON.stringify([form,editor.contract||modes[form.split('/')[0]]?.multiple?selectedFields():index,raw,to]);
const job={action,status,form,edited,raw,draft,index,summary,operations,to,recovery,event},controls=Array.from(el('workspace-editor').querySelectorAll('input,select,textarea,button')).filter(item=>!item.disabled);
editor.busy=true;
for(const item of controls)item.disabled=true;
status.textContent=deskText('checking');
try{
await (action.registry?editTestnet:action.inspect?inspectTestnet:action.handoff?prepareHandoff:action.save?saveRevision:previewRevision)(job);
}catch(error){
clearReview();
status.textContent=Object.hasOwn(messages,error.message)?messages[error.message]:error.message;
}finally{
for(const item of controls)item.disabled=false;
editor.busy=false;
job.after?.();
}
}
async function readRegistry(expectedRevision){
let registry;
try{
registry=await savedDraft({...desk.registry.list,...(expectedRevision?{expectedRevision}:{})});
}catch(error){
throw deskRefusal('list',error);
}
deskStep('registry',{registry,rows:Array.isArray(registry.instances)});
return registry;
}
async function editTestnet(job){
const {action,status}=job,{cursor:prefix,receipt:old,fresh}=desk.registry,field=el('workspace-net-name'),name=field.value.trim(),snapshot=editor.testnetRegistry,find=view=>view?.instances.find(row=>row.name===name);
let registry=await readRegistry();
const {owner}=registry,cursorOf=name=>prefix+JSON.stringify([owner,name]),oldKey=old+owner,receipt=sessionStorage.getItem(oldKey);
if(receipt){
registry=await readRegistry(receipt);
deskStep('owner',{switched:registry.owner!==owner});
for(const row of registry.instances)if(row.head!==fresh&&!sessionStorage.getItem(cursorOf(row.name)))sessionStorage.setItem(cursorOf(row.name),row.head);
sessionStorage.removeItem(oldKey);
}
const seen=snapshot?.owner===owner?find(snapshot)?.head:undefined,cursor=sessionStorage.getItem(cursorOf(name))??(seen===fresh?undefined:seen);
if(cursor)registry=await readRegistry(cursor);
deskStep('owner',{switched:registry.owner!==owner});
job.after=editor.updateCommands=()=>{
const view=editor.testnetRegistry,row=view.instances.find(item=>item.name===field.value.trim()),commands=row?row.availableCommands:view.newInstanceCommands,menu=el('workspace-net-event');
for(const option of menu.options)option.disabled=!commands||!Object.hasOwn(commands,option.value);
if(!menu.selectedOptions.length||menu.selectedOptions[0].disabled)menu.selectedIndex=Array.from(menu.options).findIndex(option=>!option.disabled);
el('workspace-net-apply').disabled=!menu.value;
};
editor.testnetRegistry=registry;
if(action.list){
deskShow(registry);
status.textContent=deskText('testnets',{registry});
return;
}
deskStep('named',{name});
const reviewed=find(snapshot),current=find(registry),facts={name,owner,registry,snapshot,reviewed,current,cursor,moved:snapshot?.owner!==owner||reviewed?.head!==current?.head};
if(action.apply){
await applyCommand(job,facts,cursorOf(name));
}else if(action.build){
deskStep('buildable',facts);
const {preview}=editor;
deskStep('edits',{preview,edited:job.edited});
const result=await savedDraft({...desk.registry.run,draftId:name,expectedSource:await pinWorkspace(),expectedRevision:reviewed.head,draftState:{owner,head:reviewed.head},edits:preview.edits});
requireMatch(workspaceGuards.namedBuild({result,name,owner,selected:reviewed}),deskText('buildDiffers'));
deskShow(deskReport('build',{name,result}));
status.textContent=deskText('testnetBuilt',{name,digest:result.successor.bundleBlake3.slice(7)});
}else{
requireMatch(action.run,deskText('unknown'));
const expectedSource=await pinWorkspace();
let result;
try{
result=await savedDraft({...desk.registry.run,draftId:name,expectedSource,...(cursor?{expectedRevision:cursor}:{}),...(snapshot?{draftState:{owner:snapshot.owner,head:reviewed?.head??fresh}}:{})});
}catch(error){
if(desk.registry.changed===error.message)deskShow(registry);
throw deskRefusal('run',error);
}
requireMatch(workspaceGuards.namedObservation({result,name,owner,selected:current}),deskText('runDiffers'));
deskShow(result);
status.textContent=deskText('testnetRan',{name,result});
}
}
async function applyCommand({draft,event,status},facts,cursorKey){
const {name,owner,registry,current}=facts,{put,fresh}=desk.registry,find=view=>view.instances.find(row=>row.name===name);
if(facts.moved)deskShow(registry);
deskStep('unmoved',facts);
const commands=current?current.availableCommands:registry.newInstanceCommands,command={event};
deskStep('command',{offered:Boolean(commands)&&Object.hasOwn(commands,event)});
if(commands[event].revision){
const reference=draft.trim();
deskStep('fullReference',{full:reference.includes('@')});
const expectedSource=await pinWorkspace(),saved=await savedDraft({action:'open_revision',reference,expectedSource}),{checkpoint,checkpointBlake3}=saved;
deskStep('reopened',{saved,reference});
Object.assign(command,{instance:(await workspaceRequest({view:'bundle',expectedSource,checkpoint,checkpointBlake3})).bundleBlake3,reference});
}
const {rekorUuid}=await savedDraft({...put,draftId:name,expectedRevision:current?.head??fresh,operations:[command]});
sessionStorage.setItem(cursorKey,rekorUuid);
const updated=await readRegistry(rekorUuid),row=find(updated);
deskStep('owner',{switched:updated.owner!==owner});
editor.testnetRegistry=updated;
deskShow(updated);
deskStep('accepted',{rejected:Boolean(row?.rejected.includes(rekorUuid))});
status.textContent=deskText('recorded',{name,row,rekorUuid});
}
async function inspectTestnet({draft,edited,operations,status}){
const expectedSource=await pinWorkspace(),{preview}=editor,branch=preview?.result??editor.prior,entered=draft.trim();
deskStep('branch',{branch});
deskStep('selected',{other:Boolean(entered)&&entered!==editor.reference});
deskStep('unchanged',{stale:Boolean(preview)&&preview.form!==edited});
const {checkpoint,checkpointBlake3}=branch,built=preview?.receipt??await workspaceRequest({view:'bundle',expectedSource,checkpoint,checkpointBlake3}),revision=deskReport('revision',{expectedSource,branch,built}),list=JSON.parse(operations||'[]');
deskStep('operations',{list:Array.isArray(list)});
const reply=await mcpCall('tools/call',{name:desk.verifier,arguments:{instance:revision.bundleBlake3,revision,...(list.length?{operations:list}:{})}},{requireAuth:true}),result=reply?.structuredContent;
deskStep('observed',{reply,result,revision});
deskShow(result);
status.textContent=deskText('testnetInspected',{result});
}
async function prepareHandoff({edited,summary,operations:text,recovery:entered,status}){
const expectedSource=await pinWorkspace(),{preview}=editor;
deskStep('drafted',{preview,edited});
summary=summary.trim();
deskStep('described',{summary,text:text.trim()});
const operations=JSON.parse(text),{checkpoint,checkpointBlake3}=preview.result,recovery=entered.trim(),request=canonJsonStr({expectedSource,checkpointBlake3,summary,operations,recovery}),seal=plan=>releaseDigest(UOR_TE.encode(canonJsonStr(plan)));
if(editor.review?.request!==request){
clearReview();
await checkedGraphOperations(operations);
const plan=await workspaceRequest({view:'handoff',expectedSource,checkpoint,checkpointBlake3,summary,operations,includeUploads:true});
checkPrivatePlan(preview,plan,summary,operations);
const pins=resumePins(recovery,plan);
editor.review={request,plan,seal:seal(plan)};
deskShow(deskReport('handoff',{summary,operations,pins,checkpoint,checkpointBlake3,plan,files:plan.finish.arguments.artifactManifest.map(file=>file.path)}));
deskLabel('workspace-handoff','saveDraft');
status.textContent=deskText('reviewDraft');
return;
}
const {plan,seal:reviewed}=editor.review;
clearReview();
deskStep('sealed',{seal:seal(plan),reviewed});
const result=await saveHandoff(preview,structuredClone(plan),summary,operations,status,recovery);
el('workspace-recovery').value='';
status.textContent=deskText('draftSaved',{result});
}
async function saveRevision({edited,status}){
const expectedSource=await pinWorkspace(),{preview}=editor;
deskStep('savable',{preview,edited});
const id='edit-'+preview.result.checkpointBlake3.slice(7);
const result=await savedDraft({action:'save_revision',expectedSource,edits:preview.edits,expectedCheckpoint:preview.result.checkpointBlake3,...(preview.reference?{reference:preview.reference}:{})}),{reference}=result;
deskStep('recordId',{valid:/^edit-[0-9a-f]{64}@[0-9a-f]{64,128}$/.test(reference)&&reference.startsWith(id+'@')});
const waiting=workspaceGuards.saved(result);
if(waiting)el('workspace-draft').value=reference;
deskStep('indexed',{waiting});
requireMatch(confirmedRevision(result,preview.result),deskText('notDurable'));
el('workspace-draft').value=reference;
status.textContent=deskText('revisionSaved',{id});
}
async function openRevision(entered,expectedSource){
const [id,record]=entered.split('@'),blake3='blake3:'+id.slice(5);
deskStep('entered',{valid:/^edit-[a-f0-9]{64}(?:@[a-f0-9]{64,128})?$/.test(entered)});
let reference=entered;
if(!record){
const data=await savedDraft({...desk.artifact,draftId:id});
deskStep('available',{data,record:/^[0-9a-f]{64,128}$/.test(data.rekorUuid),get digest(){return releaseDigest(UOR_TE.encode(new TextDecoder().decode(b64d(data.contentBase64))))},blake3});
reference=id+'@'+data.rekorUuid;
}
const result=await savedDraft({action:'open_revision',expectedSource,reference});
deskStep('restored',{result,reference,blake3});
return result;
}
async function previewRevision({action,status,form,edited,raw,draft,index,to}){
const expectedSource=await pinWorkspace(),entered=draft.trim(),context={expectedSource};
let result;
if(action.restore){
result=await openRevision(entered,expectedSource);
editor.preview=null;
}else{
Object.assign(context,editor.prior,{edits:[{op:'submitForm',control:form,value:{text:raw,selected:selectedFields(),path:editor.fields[Number(index)]?.path||[],state:to||''}}]});
result=await workspaceRequest({...context,view:'edit'});
}
const {checkpoint,checkpointBlake3}=result;
deskStep('receipt',{linked:checkpointSource(checkpoint,context,result),get digest(){return releaseDigest(UOR_TE.encode(canonJsonStr(checkpoint)))},result});
const {receipt,bundle,handoff,contracts}=await rebuildWorkspace({expectedSource,checkpoint,checkpointBlake3});
deskStep('rebuilt',{receipt,result});
const last=checkpoint.operations.at(-1),transition=config.authoring.modes[last.op]?.verifyTransition?await checkTransitions(bundle,last):undefined;
if(action.preview){
if(transition)drawMachine(Number(index),to,transition.checked);
editor.preview={result,form:edited,edits:context.edits,reference:editor.reference,receipt,handoff,contracts};
}
if(action.restore){
const {reference}=result;
editor.reference=reference;
el('workspace-draft').value=reference;
editor.prior={expectedSource,checkpoint,checkpointBlake3};
restoreMenus(bundle);
el('workspace-target').value=action.form;
await selectService(action.form);
deskLabel('workspace-branch','branch',{entered,count:checkpoint.operations.length});
}
showWorkspaceGraph(receipt.graph,receipt);
deskShow(deskReport('preview',{checkpoint,receipt,transition}));
status.textContent=deskText('done',{action,digest:receipt.bundleBlake3.slice(7)});
}
