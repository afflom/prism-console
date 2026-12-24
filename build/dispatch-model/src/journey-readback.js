// Read back what a visitor really did, and say what was seen. The requests,
// conditions, names and texts come from runtime.journeyReadback. This code only
// keeps the order: ask, compare, note. Nothing here retries or signs.
const accountPage=crypto.randomUUID();
function recordAccountAction(kind,reply){
 try{
  const {digest,keep,clears}=readback.actions[kind],facts={reply,key:state.custody?.publicKeyRaw};
  if(!readbackIs('recorded',facts)||!readbackIs(kind,facts))return;
  const mark={identity:accountMarker([reply.subject,facts.key]),page:accountPage,kind,version:config.modelKappa,...readbackPick(keep,{config})};
  for(const [name,path] of Object.entries(digest))mark[name]=accountMarker(graphValue(facts,path));
  if(clears)sessionStorage.removeItem(accountSlot(clears));
  sessionStorage.setItem(accountSlot(kind),JSON.stringify(mark));
 }catch{}
}
function readbackRule(facts,text){
 const [test,path,name,other]=text.split(' '),value=graphValue(facts,path);
 switch(test){
  case'equal':return value===graphValue(facts,name);
  case'like':return typeof value==='string'&&readbackShape(value,readback.shapes[name]);
  case'integer':return Number.isInteger(value);
  case'whole':return Number.isSafeInteger(value)&&value>=0;
  case'over':return value>graphValue(facts,name);
  case'least':return value>=graphValue(facts,name);
  case'size':return value?.length===Number(name);
  case'list':return Array.isArray(value);
  case'own':return Object.hasOwn(value,name);
  case'among':return graphValue(facts,name).includes(value);
  case'match':return readback.fields[name].every(key=>value?.[key]===graphValue(facts,other)?.[key]);
  case'also':return readbackIs(path,facts);
  case'any':return value.some(readbackRow(name,facts));
  case'each':return value.every(readbackRow(name,facts));
  case'one':return value.filter(readbackRow(name,facts)).length===1;
 }
 return journeyIs(text,facts);
}
// The text after the prefix has a length and allowed characters. Admission
// refuses a script that makes its patterns at run time.
function readbackShape(value,{prefix='',first,chars,least,most}){
 const text=value.slice(prefix.length);
 return value.startsWith(prefix)&&text.length>=least&&!(text.length>most)&&
  (!first||first.includes(text[0]))&&(!chars||text.split('').every(c=>chars.includes(c)));
}
function readbackIs(name,facts){
 const known={...facts,config,terms:readback.terms,active:privateIdentity()};
 return readback.rules[name].every(rule=>rule[0]==='!'?!readbackRule(known,rule.slice(1)):readbackRule(known,rule));
}
function readbackRow(name,facts){return row=>readbackIs(name,{...facts,row});}
function readbackStep(name,facts){
 const why=readback.reasons[name];
 requireMatch(readbackIs(name,facts),why&&readbackText(why,facts));
}
function readbackText(name,facts){return journeyText(readback.texts[name],facts);}
function readbackPick(fields,facts){
 return Object.fromEntries(Object.entries(fields).map(([key,path])=>[key,typeof path==='string'?graphValue(facts,path):path]));
}
function readbackSlot(name){return JSON.parse(sessionStorage.getItem(name)||'null');}
async function readbackAsk(name,values,options={requireAuth:true}){
 const [query,field]=readback.queries[name];
 return (await gql(query,values,options))?.[field];
}
function readbackInit(kind){return {...readback.requests[kind],signal:AbortSignal.timeout(readback.requests.timeoutMs)};}
function readbackSend(path,body){return fetch(path,{...readbackInit('post'),body:JSON.stringify(body)});}
function readbackCall(id,name,args){
 const [jsonrpc,method]=readback.requests.call;
 return {jsonrpc,id,method,params:{name,arguments:args}};
}
// Run one readback. A reader returns null when this visitor has no such action
// in this session. An error can name a private value, so only the position stays.
async function readbackReport(kind,{id,execution:{receipt,checks}},reader){
 const {plans,notes,details:[confirmed,incomplete]}=readback.reports[kind],evidence={steps:[]};
 try{
  readbackStep('plan',{plan:Object.hasOwn(plans,receipt)?plans[receipt]:null,checks});
  const note=(step,facts)=>evidence.steps.push({step,...readbackPick(notes[step],facts)});
  const end=await reader(receipt,note);
  return end===null?null:{id,pass:!end,detail:end??confirmed,evidence};
 }catch{return {id,pass:false,detail:incomplete,evidence};}
}
async function observeAccount(journey){
 const facts={me:privateIdentity(),owner:state.issuance?.certificate?.subject,key:state.custody?.publicKeyRaw,page:accountPage};
 const account=async()=>{
  readbackStep('signed',facts);
  const row=await readbackAsk('account',{});
  readbackStep('holder',{...facts,row,address:readbackText('address',{row})});
  return row.account;
 };
 const readers={
  async enrollment(note,record){
   const probe=await readbackAsk('claim',{h:record.handle},{});
   readbackStep('claimed',{...facts,probe,record});note('claimed',{probe});
   readbackStep('reads',facts);
   for(let done=1;done<config.accountObservation.reads;done++)await account();
   readbackStep('sameKey',{...facts,who:await readbackAsk('who',{})});note('sameKey');
  },
  async profile(note,{profile}){
   readbackStep('published',{...facts,profile,digest:accountMarker(profile)});
   const u=readbackText('profile',facts),row=await readbackAsk('resource',{u});
   readbackStep('projected',{...facts,row,u,profile});note('published');
   const {tools,query,anonymous}=readback.requests,call=readbackCall(anonymous,query,{query:readback.queries.resource[0],variables:{u}});
   const reply=await readbackSend(tools,call),answer=await reply.json(),{jsonrpc,id}=call;
   const seen={...facts,call,reply,answer,u,profile,view:answer?.result?.structuredContent?.data?.resolveResource,refusal:{jsonrpc,id,error:readback.terms.withheld}};
   readbackStep('answered',seen);
   readbackStep(readbackIs('everyone',seen)?'shown':'withheld',seen);
   note('visibility',{reply});
  }
 };
 return readbackReport('account',journey,async(receipt,note)=>{
  if(!facts.me)return null;
  facts.receipt=receipt;facts.mark=readbackSlot(accountSlot(receipt));
  if(!facts.mark||!readbackIs('mine',facts))return null;
  readbackStep('reloaded',facts);note('reload');
  const record=await account();note('account');
  await readers[receipt](note,record);
 });
}
let stageObservation=null;
async function checkPersonalStatement(prepared,ask){
 const {pm,ver,vis,dk}=ask,hash=(name,facts)=>uorSha256Hex(UOR_TE.encode(readbackText(name,facts)));
 const facts={me:privateIdentity(),ns:state.issuance?.certificate?.subject,prepared,ask,row:prepared,keyed:!!dk};
 facts.uri=readbackText('prism',facts);
 facts.chosen={uri:pm?.uri||facts.uri,prism:pm?.prism||prepared.prism,version:ver||prepared.version};
 readbackStep('statement',facts);readbackStep(vis,facts);
 readbackStep('commit',{...facts,commit:await hash('revision',facts)});
 const kind=prepared.sealed?'sealed':'open';
 facts.statement=preparedStatement(prepared);
 facts.subject=[{name:readbackText(kind+'Name',facts),digest:{sha256:await hash(kind+'Tag',facts)}}];
 readbackStep('envelope',facts);readbackStep(kind,facts);
 return facts.me;
}
function recordPersonalCommit(owner,prepared,published,systemBefore){
 const facts={owner,prepared,published};
 readbackStep('receipt',facts);
 stageObservation=null;
 try{
  const slot=readback.slot;
  sessionStorage.removeItem(slot);
  if(readbackIs('kept',facts))sessionStorage.setItem(slot,JSON.stringify({owner,version:config.modelKappa,page:accountPage,
   system:accountMarker(systemBefore),binding:privateBinding({...published,revision:published.commitRevision})}));
 }catch{}
}
function stageAction(app,prior,args,dk){
 stageObservation=null;
 const frame=el('browser-stage')?.querySelector('iframe'),exec=app.exec,result=exec?.executionResult,{uri}=app;
 const owner=privateIdentity(),model=app.receipt?.sourceModelKappa;
 const facts={dk,prior,args,app,exec,result,model,uri,open:app===state.browser.appStage,ran:stageResult(exec,uri,model),installed:state.installedPrisms,
  frame:{sandbox:frame?.getAttribute('sandbox'),html:frame?.getAttribute('srcdoc')},event:exec?.umlEventIndex?.[args?.event],next:exec?.umlStateIndex?.[result?.nextStateName]};
 if(readbackIs('stage',facts))stageObservation={owner,uri,model,wasm:exec.wasmSha256,args:{...args},transition:accountMarker(result)};
}
async function observePersonal(journey,target){
 const seen=stageObservation,facts={me:privateIdentity(),ns:state.issuance?.certificate?.subject,seen,page:accountPage};
 const now=()=>({...facts,kept:seen===stageObservation}),{slot,requests:{app}}=readback;
 const readers={
  async launch(note,row,options){
   const {uri,modelKappa}=row;
   readbackStep('launched',{...now(),row,uri,installed:state.installedPrisms});note('pin');note('media');
   const response=await mcpCall(readback.requests.call[1],{name:app,arguments:seen.args},options),exec=response?.structuredContent||response;
   readbackStep('replayed',{...now(),exec,ran:stageResult(exec,uri,modelKappa),transition:accountMarker(exec?.executionResult)});note('transition');
  },
  async publication(note){
   note('reload');note('private');
   const live=await readbackAsk('workspace',{},{});
   readbackStep('system',{...facts,live,digest:accountMarker(live)});
   readbackStep('parent',{parent:await checkedParent(live,target)});note('system');
  }
 };
 return readbackReport('personal',journey,async(receipt,note)=>{
  if(!facts.me)return null;
  const mark=facts.mark=readbackSlot(slot);
  if(!mark||!readbackIs(receipt,facts))return null;
  readbackStep('priorPage',facts);
  const dk=await deriveDraftKey();
  readbackStep('unlocked',{...facts,dk});
  const options=draftOptions(dk),index=await readbackAsk('personal',{ns:facts.ns},options);
  readbackStep('index',{...facts,index});
  const rows=index.containers.filter(row=>privateBinding(row)===mark.binding),[row]=rows;
  readbackStep('container',{...facts,rows,row,uri:readbackText('prism',{...facts,row})});
  await readers[receipt](note,row,options);
  readbackStep('unchanged',{mark,again:readbackSlot(slot)});
 });
}
const handoffActions=new Map();
async function proposalHead(){return readbackAsk('head',{});}
async function checkedParent(live,installed){
 if(live.version===installed.version)return live.revision===installed.revision;
 proposalReview().graphTarget(live.version);
 const queue=await readbackAsk('proposals',{});
 return readbackIs('promoted',{live,queue});
}
async function requireCurrentReview(proposal,key,parent){
 const head=await proposalHead(),{candidate,policy}=reviewProtocol,staged=!!proposal.stagedArtifacts?.length;
 const facts={proposal,key,head,from:parent||head,candidate,signer:state.custody,locked:state.sessionLocked,approval:policy.approval.map(field=>proposal[field])};
 readbackStep('current',facts);
 readbackStep(staged?'kernelParent':'graphParent',{...facts,target:staged||proposalReview().graphTarget(head.version)});
 readbackStep('selected',{...facts,shown:reviewedProposal(proposal.candidateUuid)});
}
function assemblyReadback(draft,{receipt,plan}){
 const owner=privateIdentity(),{artifactManifest:files}=draft;
 if(readbackIs('assembled',{draft}))handoffActions.set('release',{owner,assembled:true,manifest:accountMarker(files),blocked:!admittedReceipt(receipt),
  parts:plan.uploadCount,files:files.length,id:draft.draftId,kernel:receipt.kernel.sha256,bundle:receipt.bundleBlake3,source:receipt.sourceBlake3});
}
async function inspectHandoff(entry,dismissed){
 readbackStep('owned',{entry});
 const dk=entry.sealed?await deriveDraftKey():null,options=draftOptions(dk);
 readbackStep('opened',{entry,keyed:!entry.sealed||!!dk});
 const list=await readbackAsk('drafts',{dk},options);
 readbackStep('listed',{entry,list});
 const rows=list.drafts.filter(row=>row.draftId===entry.id);
 readbackStep(dismissed?'dismissed':'retained',{entry,rows,row:rows[0]});
 const queue=await readbackAsk('proposals',{},{});
 readbackStep('queued',{entry,queue});
 readbackStep('submitted',{entry,row:queue.find(row=>row?.candidateUuid===entry.submitted.candidateUuid)});
 return {dk,options};
}
async function finishGraphHandoff(draft,statement,submitted,owner,release){
 const key=release?'release':'graph',subject=state.issuance?.certificate?.subject;
 const entry={id:draft.draftId,record:draft.rekorUuid,subject,owner,sealed:draft.sealed,initial:draft.expectedRevision,submitted,statement};
 readbackStep('handed',{entry,draft});
 const {dk,options}=await inspectHandoff(entry,false);
 readbackStep('unmoved',{entry});
 const ack=await readbackAsk('dismiss',{id:entry.id,dk},options);
 readbackStep('acknowledged',{entry,ack,used:[entry.record,submitted.candidateUuid]});
 handoffActions.set(key,{...release?handoffActions.get(key):{},...entry,dismissed:true});
}
async function observeHandoff(journey,target){
 const readers={
  async release(note,entry){
   readbackStep('files',{entry});note('manifest',{entry});note('rebuild');
   if(entry.blocked)return readback.texts.blocked;
   const {stagedArtifacts:staged,operations}=entry.statement;
   readbackStep('staged',{entry,staged,last:operations.at(-1)});note('stage');
   return ()=>note('submit');
  },
  async graph(note,entry){
   readbackStep('draft',{entry});note('draft');
   const live=await proposalHead();
   readbackStep('parent',{parent:readbackIs('targeted',{entry,live,target:proposalReview().graphTarget(live.version)})&&await checkedParent(live,target)});
   note('revision',{rebased:entry.initial!==live.revision});
   return ()=>{note('queue');note('dismiss')};
  }
 };
 return readbackReport('handoff',journey,async(receipt,note)=>{
  const entry=handoffActions.get(receipt);
  if(!entry||!readbackIs('owned',{entry}))return null;
  const next=await readers[receipt](note,entry);
  if(typeof next==='string')return next;
  await inspectHandoff(entry,true);
  readbackStep('same',{kept:entry===handoffActions.get(receipt)});
  next();
 });
}
async function observeJourney(journey,target){
 const readers={delegation:observeDelegation,handoff:observeHandoff,personal:observePersonal,account:observeAccount,review:observeReview};
 return (readers[readback.kinds[journey.execution?.type]]??observeContinuity)(journey,target,confirmedReview);
}
async function observeContinuity({id,steps,execution},target){
 const evidence={steps:[]},{requests,flow,order}=readback;
 let at='definition',sequence=0,args,direct;
 const post=async(path,body)=>{
  const reply=await readbackSend(path,body);
  readbackStep('ok',{reply});
  return reply.json();
 };
 const call=async(name,given,refused=false)=>{
  const sent=readbackCall(++sequence,name,given),answer=await post(requests.tools,sent),flag=answer.result?.isError;
  readbackStep('called',{sent,answer,refused,flag:flag===undefined?false:flag});
  return answer.result.structuredContent;
 };
 const run=(given,refused)=>call(flow.tool,{flowId:execution.flowId,...given},refused);
 const readers={
  async direct(){
   args={query:readback.queries.workspace[0],variables:{}};
   direct=await post(requests.graph,args);
   const live=direct.data?.workspace,same=!direct.errors&&live&&(sameRecord(live,target)||await checkedParent(live,target)&&sameRecord(live,await proposalHead()));
   readbackStep('workspace',{same});
   return direct;
  },
  async through(){
   const answer=await call(requests.query,args);
   readbackStep('transports',{direct,answer});
   return answer;
  },
  async resumed(){
   const {chain:[first,last],flowId,waitMs}=execution,{create,advance,read}=flow;
   const initial=await run({action:create,steps:[{id:first},{id:last,requires:[first]}]});
   const sent=await run({action:advance,flowState:initial,event:{type:flow.event}});
   readbackStep('dispatched',{sent,first,last,flowId,target,ready:[first],barrier:[{stepId:last,waitingFor:first,code:flow.barrier}]});
   const {checkpointKappa,emissionReceipt,cloudEvent,...body}=sent;
   readbackStep('checkpoint',{sent,digest:releaseDigest(UOR_TE.encode(canonJsonStr(body)))});
   // Serialize before waiting. No implicit flow or cached result may replace this input.
   const saved=JSON.stringify(sent),start=performance.now();
   await new Promise(resolve=>setTimeout(resolve,waitMs));
   const elapsedMs=Math.floor(performance.now()-start);
   readbackStep('waited',{elapsedMs});
   const restored=await run({action:read,flowState:JSON.parse(saved)});
   readbackStep('restored',{sent,restored});
   const invalid=await run({action:read,flowState:{...sent,credits:sent.credits-1}},true);
   readbackStep('tampered',{invalid});
   return {sent,elapsedMs,restored,tamper:invalid.code};
  }
 };
 try{
  readbackStep('policy',{execution,steps,expected:Object.keys(order),distinct:new Set([execution.chain].flat()).size});
  for(const step of steps){
   at=step;
   evidence.steps.push({step,value:await readers[order[step]]()});
  }
  return {id,pass:true,detail:readback.texts.continuity,evidence};
 }catch(error){return {id,pass:false,detail:readbackText('failed',{at,error}),evidence};}
}
function summarizeJourneys(model,results,cp){
 const expected=model.userJourneys.map(j=>j.id),inventory=new Set(expected),counts=new Map();
 for(const {id} of results)counts.set(id,(counts.get(id)||0)+1);
 const seen=[...counts.keys()],total=expected.length;
 const missingJourneys=expected.filter(id=>!counts.has(id)),duplicateJourneys=seen.filter(id=>counts.get(id)>1),unexpectedJourneys=seen.filter(id=>!inventory.has(id));
 const passed=results.filter(({id,pass})=>inventory.has(id)&&counts.get(id)===1&&pass===true).length;
 const allPassed=readbackIs('complete',{total,passed,distinct:inventory.size,missingJourneys,duplicateJourneys,unexpectedJourneys});
 return {type:readback.terms.report,version:config.consoleVersion,expectedJourneys:total,executedJourneys:[...inventory].filter(id=>counts.has(id)).length,
  modelKappa:model.modelKappa,sourceBlake3:cp.source,bundleBlake3:cp.bundleBlake3,missingJourneys,duplicateJourneys,unexpectedJourneys,passed,total,allPassed,results};
}
async function observeReview({id,execution:plan,steps},target,receipt){
 const evidence={steps:[]},{requests,review,terms}=readback,facts={plan,steps,review,receipt,target};
 const note=step=>evidence.steps.push({step:review.checks[step],...readbackPick(review.notes[step],facts)});
 try{
  readbackStep('review',facts);
  const read=readbackInit('open'),reply=await fetch(requests.graph,{...read,...requests.ask,body:JSON.stringify({query:readback.queries.proposals[0]})});
  readbackStep('reachable',{reply});
  const content=await reply.json(),queue=facts.queue=content.data?.releaseProposals;
  readbackStep('listing',{content,queue});
  if(receipt){
   const head=await proposalHead();
   readbackStep('approvalParent',{parent:await checkedParent(head,target)});
   facts.target=head;
  }
  const rows=queue.filter(readbackRow('pending',facts));
  if(!rows.length)return {id,pass:false,detail:readback.texts.none};
  const chosen=facts.chosen=rows.find(row=>row.candidateUuid===receipt?.candidateUuid)||rows.sort((a,b)=>Number(b.logIndex)-Number(a.logIndex))[0];
  readbackStep('single',facts);note(0);
  const preview=facts.preview=await fetch(readbackText('candidate',facts),read);
  facts.received=Object.fromEntries(Object.entries(requests.received).map(([name,header])=>[name,preview.headers.get(header)]));
  readbackStep('previewed',facts);note(1);
  readbackStep('approved',facts);note(2);
  readbackStep('confirmed',{...facts,head:await proposalHead(),digest:accountMarker(chosen.operations)});note(3);
  return {id,pass:true,detail:readback.texts.reviewed,evidence};
 }catch(error){return {id,pass:false,detail:error.message,evidence};}
}
