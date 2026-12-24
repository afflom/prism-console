function requireMatch(ok,why){if(!ok)throw Error(why)}
const handoffModel=@prism:handoffReview@;
function isReceipt(id){
const [min,max]=handoffModel.receipt;
return typeof id==='string'&&id.length>=min&&id.length<=max&&/^[a-f0-9]+$/.test(id);
}
function handoffRule(facts,text){
const [test,path,rule,...more]=text.split(' ');
if(test==='model'){
const models={...workspaceGuards,...releaseChecks,handoffIdentity,privateHeader,privateUpload,recoveredPrivatePart,committedPrivatePart,confirmedBytes,confirmedHeader};
return Object.hasOwn(models,path)&&models[path](...[rule,...more].map(p=>graphValue(facts,p)))===true;
}
const value=graphValue(facts,path),other=()=>graphValue(facts,rule);
if(value==null||more.length)return false;
switch(test){
case'present':return Boolean(value);
case'is':return JSON.stringify(value)===rule;
case'same':return sameRecord(value,other());
case'covers':return Object.entries(other()).every(([k,v])=>v!==undefined&&Object.hasOwn(value,k)&&sameRecord(value[k],v));
case'within':return Number.isSafeInteger(value)&&value>0&&value<=other();
case'receipt':return isReceipt(value);
}
return false;
}
function reviewStep(name,facts,at=''){
const {limits,terms,steps}=handoffModel,[error,...rules]=steps[name].split('|');
requireMatch(rules.length&&rules.every(rule=>handoffRule({...facts,limits,terms},rule)),error+at);
}
function measured(bytes){return{size:bytes.length,digest:releaseDigest(bytes)}}
function checkPrivatePlan(preview,plan,summary,operations){
const{checkpoint,checkpointBlake3}=preview.result,receipt=preview.receipt,policy=preview.handoff,{terms}=handoffModel;
const header=plan.finish?.arguments,binding=plan.binding;
checkPrivateRelations({plan,receipt,binding,checkpoint,header,request:{summary},preview:preview.result,policy});
reviewStep('plan',{binding,receipt,operations,header,checkpoint,
finish:{name:plan.finish.name,arity:Object.keys(header).length,hasUploads:Array.isArray(plan.uploads),hasRecords:Array.isArray(plan.uploadRecords),records:plan.uploadRecords?.length,parts:plan.uploads?.length,count:plan.uploadCount},
draftId:terms.draft+releaseDigest(UOR_TE.encode(canonJsonStr(binding))).slice(7)});
const files=draftFiles(header.artifactManifest);
reviewStep('files',{paths:[...files.keys()],expected:policy.files.map(f=>f.path)});
let n=0;
for(const slot of policy.files){
const file=files.get(slot.path),data=[],expected=slot.role===terms.revision?checkpointBlake3:receipt.outputs[slot.path];
reviewStep('file',{file,expected});
for(const[index,chunk]of file.chunks.entries()){
const sent=plan.uploads[n++],args=sent?.arguments,inputs={header,file,chunk};
reviewStep('upload',{args,header,file,call:{call:sent?.name,arity:Object.keys(args??{}).length,part:args?.chunkIndex,index,sequence:chunk.chunkIndex,
assigned:Object.hasOwn(chunk,'recordUuid'),encoding:typeof args?.contentBase64,characters:args?.contentBase64?.length}});
const projected=Object.fromEntries(Object.entries(preview.contracts).filter(([,spec])=>spec.type==='record').map(([name,spec])=>
[name,Object.fromEntries(spec.columns.map(({record,field,dataType})=>{
const value=inputs[record][field];
requireMatch(dataType==='integer'?Number.isSafeInteger(value):dataType==='text'&&typeof value==='string','Invalid private field.');
return[field,value];
}))]));
reviewStep('record',{projected,record:plan.uploadRecords[n-1]});
const bytes=b64d(args.contentBase64);
reviewStep('part',{chunk,limit:policy.chunkBytes,...measured(bytes)});
data.push(bytes);
}
reviewStep('whole',{file,expected,...measured(joinBytes(data))});
}
reviewStep('uploads',{count:n,uploads:plan.uploads.length});
return files;
}
function joinBytes(parts){
const whole=new Uint8Array(parts.reduce((sum,part)=>sum+part.length,0));
let offset=0;
for(const part of parts){whole.set(part,offset);offset+=part.length}
return whole;
}
function resumePins(text,plan){
if(!text)return [];
const[id,...pins]=text.split('@'),{terms}=handoffModel;
reviewStep('resume',{id,header:plan.finish.arguments,count:pins.length,uploads:plan.uploads.length,distinct:new Set(pins).size,
malformed:pins.filter((pin,n)=>!isReceipt(pin)&&(pin!==terms.unknown||n<pins.length-1)).length});
return pins;
}
async function saveHandoff(preview,plan,summary,operations,status,recovery=''){
const pins=resumePins(recovery,plan),journal=el('workspace-recovery'),{terms}=handoffModel;
const files=checkPrivatePlan(preview,plan,summary,operations);
const header=plan.finish.arguments,tasks=plan.uploads;
const note=()=>{journal.value=[header.draftId,...pins].join('@')};
for(const[index,call]of tasks.entries()){
status.textContent='Saving encrypted file parts · '+(index+1)+' of '+tasks.length;
const a=call.arguments,part=files.get(a.path).chunks[a.chunkIndex];
let reply,pin=pins[index];
if(pin){
if(pin===terms.unknown){
const found=await draftRequest({name:call.name,arguments:{action:terms.read,draftId:a.draftId,path:a.path,chunkIndex:a.chunkIndex}});
reviewStep('unknown',{found});
pin=found.rekorUuid;
}
const args={...a,action:terms.resume,recordUuid:pin};
reply=await draftRequest({name:call.name,arguments:args});
reviewStep('resumed',{reply,args});
}else{
pins[index]=terms.unknown;note();
reply=await draftRequest(call);
reviewStep('stored',{reply,args:a});
}
reviewStep('receipt',{reply,part,assigned:Boolean(part.recordUuid)});
pins[index]=reply.rekorUuid;note();
part.recordUuid=reply.rekorUuid;
}
reviewStep('complete',{missing:[...files.values()].flatMap(f=>f.chunks).filter(c=>!c.recordUuid).length});
const reply=await draftRequest(plan.finish);
reviewStep('saved',{reply,header});
return{id:header.draftId,count:plan.uploadCount,bundle:plan.bundleBlake3,record:reply.rekorUuid};
}
async function loadHandoffFile(draft,file){
const{path,chunks}=file,{terms}=handoffModel,data=[];
reviewStep('extent',{file});
let pos=0;
for(const[index,chunk]of chunks.entries()){
const at=path+' #'+index,args={action:terms.read,draftId:draft.draftId,path,chunkIndex:index},pinned=Object.hasOwn(chunk,'recordUuid');
reviewStep('inventory',{file,chunk,index,end:pos+chunk.rawBytes});
if(pinned){reviewStep('pin',{chunk});args.recordUuid=chunk.recordUuid}
const row=await draftRequest({name:terms.tool,arguments:args}),facts={row,draft,file,chunk};
reviewStep('row',{facts,encoded:4*Math.ceil(chunk.rawBytes/3)},at);
if(pinned)reviewStep('pinned',{facts},at);
const part=b64d(row.contentBase64);
reviewStep('bytes',{chunk,...measured(part)},at);
data.push(part);pos+=part.length;
}
const bytes=joinBytes(data);
reviewStep('recovered',{file,...measured(bytes)},path);
return bytes;
}
async function reviewHandoff(draft,progress){
const {terms}=handoffModel;
reviewStep('eligible',{draft});
reviewStep('owner',{unlocked:Boolean(await deriveDraftKey())});
const ws=(await gql(terms.workspace)).workspace;
const graph=await workspaceRequest({view:'graph'});
reviewStep('parent',{state:{workspace:ws,graph,draft}});
const policy=graph.graph.handoff,files=draftFiles(draft.artifactManifest);
reviewStep('models',{missing:policy.files.filter(f=>f.role!==terms.generated&&!files.has(f.path)).length});
const seen=new Set();
for(const row of draft.stagedDraftArtifacts||[]){
reviewStep('artifact',{listed:files.has(row.path),repeated:seen.has(row.path)});
seen.add(row.path);
}
const revision=files.get(policy.files.find(f=>f.role===terms.revision).path);
progress('Reading the encrypted revision…');
const raw=await loadHandoffFile(draft,revision);
const checkpoint=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
const context={expectedSource:graph.sourceBlake3,checkpoint,checkpointBlake3:releaseDigest(raw)};
progress('Replaying model edits in the resident compiler…');
const plan=await workspaceRequest({...context,view:'handoff',operations:draft.operations,summary:draft.summary});
const expected=plan.finish.arguments,manifest=structuredClone(draft.artifactManifest);
reviewStep('header',{draft,expected});
for(const file of manifest)for(const part of file.chunks)delete part.recordUuid;
reviewStep('manifest',{manifest,expected});
const{bundle,receipt}=await rebuildWorkspace(context);
const records={draft,receipt,plan,kernel:receipt.kernel,workspace:ws,binding:plan.binding};
reviewStep('rebuilt',{records});
reviewStep('subject',{records});
for(const file of files.values()){
if(file===revision)continue;
progress('Comparing '+file.path+' · '+file.chunkCount+' parts');
const bytes=await loadHandoffFile(draft,file),asset=bundle.assets[file.path];
const generated=asset.bodyBase64?b64d(asset.bodyBase64):UOR_TE.encode(asset.bodyText);
reviewStep('asset',{facts:{file,asset,output:{digest:receipt.outputs[file.path]}},identical:sameBytes(generated,bytes)},file.path);
}
return{bundle,receipt,plan,checkpoint};
}
function sameBytes(a,b){return a.length===b.length&&a.every((v,i)=>v===b[i])}
async function displayHandoff(draft,button,output){
if(button.disabled)return;
button.disabled=true;
const show=message=>{output.textContent=message},{summary}=handoffModel;
try{
const{receipt,plan,checkpoint}=await reviewHandoff(draft,show);
const facts={receipt,plan,outputs:Object.keys(receipt.outputs).length,edits:checkpoint.operations.map(op=>op.op+(op.service?' '+op.service:'')).join(', ')};
show([...summary.lines.map(line=>line.map((text,i)=>i%2?graphValue(facts,text):text).join('')),receipt.releaseReady===true?summary.ready:summary.pending].join('\n'));
}catch(error){show(summary.stopped+error.message)}
finally{button.disabled=false}
}
@coversStandards@
async function checkedGraphOperations(operations,release){
const {contract:c,policy,expected,graphFields}=testnetReview,{terms}=handoffModel;
const project=(o,fields)=>Object.fromEntries(Object.entries(fields).map(([name,path])=>[name,graphValue(o,path)]));
const pick=(o,names)=>Object.fromEntries(names.map(k=>[k,o?.[k]]));
const digest=v=>releaseDigest(UOR_TE.encode(canonJsonStr(v)));
const current=()=>({revision:{...project(release.receipt,c.revision),checkpoint:release.checkpoint},links:project(release,c.links)});
const signal=c.signal;
reviewStep('operations',{count:Array.isArray(operations)&&operations.length,supplied:Array.from(operations??[]).filter(o=>o?.op===signal.op&&
(o.prism===signal.payload.prism||o.payload?.prism===signal.payload.prism)).length});
const batch=structuredClone(operations),parameters={operations:structuredClone(batch)};
const pinned=release?structuredClone(current()):null;
if(release)parameters.revision=structuredClone(pinned.revision);
const answer=await mcpCall('tools/call',{name:terms.testnet,arguments:parameters},{requireAuth:true});
const reply=answer?.structuredContent,inventory=Array.isArray(reply?.plantedDefectInventory)?reply.plantedDefectInventory:[];
reviewStep('testnet',{failed:Boolean(answer?.isError),batch,operations,policy,config,expected,reply,operationsKappa:digest(batch),count:inventory.length,required:policy.cases+terms.controls,
inventory:digest(inventory),definitions:digest(inventory.slice(0,-terms.controls).map(row=>row?.caseKappa))});
const payload={...signal.payload,...pick(reply,c.telemetry)};
if(release){
const {receipt,bundle}=release,subject=pick(pinned.revision,c.identity),standards=reply.standards;
reviewStep('bundle',{...pinned,current:current(),reply,subject,contract:c,graph:digest(pick(reply,graphFields)),standards:digest(standards)});
reviewStep('ready',{receipt,reply});
const catalog=JSON.parse(bundle.assets[c.catalog].bodyText).standards;
reviewStep('standards',{contract:c,standards,subject,catalog,covered:coversStandards(catalog,standards.verifications,c.verification)});
Object.assign(payload,project(standards,c.verified),project(receipt,c.release));
}
return[...batch,{...signal,payload}];
}
function preparedStatement(prep){
const payload=b64d(prep.payloadBase64),{payloadType}=prep;
reviewStep('type',{payloadType});
const head=UOR_TE.encode('DSSEv1 '+UOR_TE.encode(payloadType).length+' '+payloadType+' '+payload.length+' ');
reviewStep('signed',{identical:sameBytes(joinBytes([head,payload]),b64d(prep.paeBase64||prep.dssePaeBase64))});
return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(payload));
}
let confirmedReview=null;
async function checkedReviewStatement(prepared,candidate,kind){
const rule=reviewProtocol.actions[kind];
reviewStep('action',{known:Object.hasOwn(reviewProtocol.actions,kind)&&Boolean(rule)});
const expected={};
for(const [key,source] of Object.entries(rule.fields)){
if(typeof source!=='string'){
const value=candidate[source.from];
reviewStep('field',{value,text:Object.hasOwn(candidate,source.from)&&typeof value==='string'});
expected[key]=value;
}else expected[key]=source;
}
const {namespace,suffix,envelope}=reviewProtocol,uuid=candidate.candidateUuid;
const [tag,digest]=await Promise.all([namespace+suffix,canonJsonStr(expected)].map(text=>uorSha256Hex(UOR_TE.encode(text))));
reviewStep('review',{statement:preparedStatement(prepared),expected:{_type:envelope,subject:[
{name:namespace,digest:{sha256:tag}},
{name:namespace+rule.path+uuid,digest:{sha256:digest}}
],predicateType:rule.predicateType,predicate:expected}});
return expected;
}
@stageParts@
