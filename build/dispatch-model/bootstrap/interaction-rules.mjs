// Move the decisions that were left in the interaction runtime into the source
// model under runtime.interactionRules: which actions need a direct click and
// an unlocked account, what a prepared statement must match, its requests, the
// limits, the places a failure is shown, and the texts. The flows themselves
// were in the model already. Install it after workspace-editor.mjs, whose rule
// lists and readers it uses.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {marker,field,projection,fixed} from '../verifier/interaction-rules.mjs';
import {changer} from './handoff-review.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8'),input=$input=>({$input});
export const parent='transaction-editor',child='interaction-rules';
// Every change to the code, as [before, after]. Each must fit exactly once.
export const changes=[
 // installInteractions: services
 ["const installedInteractions=new Map();","const flowRules="+marker+";function flowStep(name,facts){const [why,...rules]=flowRules.steps[name];requireMatch(rules.length&&journeyIs(rules,facts),why);}function flowText(name,facts){return journeyText(flowRules.texts[name],facts);}\nconst installedInteractions=new Map();"],
 ["await gql('{ workspace { version revision } }');const expectedRevision=current?.workspace?.revision;requireMatch(expectedRevision,'The current revision is unavailable.');","await gql(flowRules.queries.revision);const expectedRevision=current?.workspace?.revision;flowStep('revision',{expectedRevision});"],
 ["'graph.evaluate':async operations=>(await gql('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}',","'graph.evaluate':async operations=>(await gql(flowRules.queries.evaluate,"],
 [/const transactions=\{delegation:.*?receipt:'submitGraphDelta'\}\};/,"const {transactions}=flowRules;"],
 ["displayName:p.displayName||p.handle||'Member'","displayName:p.displayName||p.handle||flowRules.profile.name"],
 // events
 ["if(operation==='workspace'&&config","if(operation===flowRules.handoff&&config"],
 ["const unique=event==='click'||event==='submit';","const unique=flowRules.once.includes(event);"],
 // values
 ["if(depth>20)throw","if(depth>flowRules.limits.expression)throw"],
 ["throw Error('Unknown graph operation')","throw Error(flowText('operation'))"],
 ["throw Error('Correct the operation list before adding an operation.')","throw Error(flowText('batch'))"],
 // effects
 ["const execute=async(steps,depth=0)=>{if(depth>12)throw","const press=()=>({trusted:Boolean(input.isTrusted),locked:Boolean(state.sessionLocked),signedIn:signedIn()});const execute=async(steps,depth=0)=>{if(depth>flowRules.limits.flow)throw"],
 ["if(['identity.passkey','graph.verify','scm.sign','account.link','account.skip','account.publish','assistant.register','assistant.generate','assistant.test'].includes(step.service)&&(!input.isTrusted||state.sessionLocked))throw Error('Unlock the account and use the control directly.');","if(flowRules.direct.includes(step.service))flowStep('direct',press());"],
 ["if(step.service==='scm.sign'){requireMatch(selection&&args.length===1&&selection.candidateUuid===args[0]&&initialKey&&\ninitialKey===publicKey()&&sameRecord(selection,reviewedProposal()),'Queue changed. Review the proposal again.');}","if(step.service===flowRules.queue)flowStep('queue',{selection,count:args.length,chosen:args[0],first:initialKey,key:publicKey(),current:reviewedProposal()});"],
 ["if(step.service==='graph.verify')verified","if(step.service===flowRules.review.service)verified"],
 ["if(!input.isTrusted||!signedIn())throw Error('An unlocked account and direct action are required.');","flowStep('prepare',press());const graph=step.kind===flowRules.review.kind;"],
 ["if(step.kind==='delta'){requireMatch(checked&&checked.signer===key&&sameRecord(checked.input,values.operations),'Graph review required.');","if(graph){flowStep('graph',{checked,key,values});"],
 ["const reviewed=step.kind==='delta'?","const reviewed=graph?"],
 ["if(!statement?.paeBase64||!statement.payloadBase64||!statement.payloadType||statement.admissible===false)throw Error('Statement preparation failed.');if(step.kind==='delta'){await proposalReview().compare(statement,{route:'studio',kind:'graph',vars","flowStep('statement',{statement});if(graph){await proposalReview().compare(statement,{...flowRules.review.context,vars"],
 ["requireMatch(sameRecord(reviewed,values),'The draft changed during review.');","flowStep('draft',{reviewed,values});"],
 ["if(!p||p.kind!==step.kind||!input.isTrusted||!signedIn()||p.key!==publicKey())throw Error('Prepared statement unavailable.');","flowStep('prepared',{...press(),prepared:p,kind:step.kind,key:publicKey()});const graph=p.kind===flowRules.review.kind;"],
 ["if(p.kind==='delta')requireMatch(sameRecord(p.checked.input,get('operations')),'Graph changed. Review it again.');","if(graph)flowStep('unchanged',{prepared:p,operations:get('operations')});"],
 ["const studio={route:'studio',kind:'graph',vars","const studio={...flowRules.review.context,vars"],
 ["const signatureBase64=p.kind==='delta'?","const signatureBase64=graph?"],
 ["()=>{requireMatch(signedIn()&&!state.sessionLocked&&state.custody?.keyPair?.privateKey&&\nsameRecord(p.checked.input,get('operations')),'Review the graph again.');","()=>{flowStep('ready',press());flowStep('review',{prepared:p,operations:get('operations')});"],
 ["if(!signedIn()||p.key!==publicKey())throw Error('Signer changed.');","flowStep('signer',{...press(),prepared:p,key:publicKey()});"],
 ["const current=['updates','assistants'].includes(name)?","const current=flowRules.channels.includes(name)?"],
 ["throw Error('Select a Prism first.')","throw Error(flowText('select'))"],
 ["localStorage.setItem('uor.places.v1',JSON.stringify(state.places));break;}case 'profileFields':{for","localStorage.setItem(flowRules.places,JSON.stringify(state.places));break;}case 'profileFields':{const {fields,keep,handle,visibility}=flowRules.profile;for"],
 ["if(!['displayName','handle','bio','link','visibility'].includes(key))","if(!fields.includes(key))"],
 ["if(key==='displayName'||key==='handle')val=","if(keep.includes(key))val="],
 ["normalizeHandleLocal(val||'guest')","normalizeHandleLocal(val||handle)"],
 ["if(key==='visibility'&&!val)val='everyone';","if(key==='visibility'&&!val)val=visibility;"],
 ["if(!['orgs','contacts'].includes(list))","if(!flowRules.profile.lists.includes(list))"],
 ["if(!['uor.prefs.v1','uor.activeCustodyPub.v1'].includes(step.key))","if(!flowRules.preferences.includes(step.key))"],
 ["if(step.prefix!=='prism-console-')","if(step.prefix!==flowRules.caches)"],
 // bindRow
 [/switch\(b\.failure\)\{case'studio':.*?:'stream',e\);\}/,"const {status:s,target:t,topic:k,text:r}=flowRules.failures[b.failure]??flowRules.failures.notify,m=journeyText(r,{error:e});if(s){if(c.status)c.status.textContent=m}else if(t)txt(t,m);else pushNotification(k,m);"],
 // updateStudioValue
 ["throw Error('Refresh the operation list.')","throw Error(flowText('refresh'))"],
 ["if(!sameRecord(f,i.operation))throw Error('Operation changed. Reload its fields.')","if(!sameRecord(f,i.operation))throw Error(flowText('changed'))"],
 ["typeof h[g]!=='object')throw Error('Operation changed. Reload its fields.')","typeof h[g]!=='object')throw Error(flowText('changed'))"],
 ["throw Error('A whole number is too large to edit here without changing it.')","throw Error(flowText('large'))"],
 ["throw Error('Enter a whole number that fits without rounding.')","throw Error(flowText('rounded'))"],
 ["k.message+=' The list keeps '+JSON.stringify(c[a])+'.';","k.message+=flowText('keeps',{value:JSON.stringify(c[a])});"],
 [".startsWith('Field type error:')",".startsWith(flowText('field'))"],
 // runPrivateRow
 ["a.textContent='Executing '+uri+' inside portable WASM sandbox...';","a.textContent=flowText('running',{uri});"],
 ["const key=await deriveDraftKey();const b=await mcpCall('tools/call',{name:'prism_run_app',arguments:{uri}}","const key=await deriveDraftKey();const b=await mcpCall('tools/call',{name:flowRules.run,arguments:{uri}}"],
 ["requireMatch(!b?.isError&&!c?.isError&&e!=null,'Application returned no transition.');if(a)a.textContent='Sandbox OK: '+uri+' -> nextState='+e;","flowStep('transition',{failed:Boolean(b?.isError||c?.isError),returned:e!=null});if(a)a.textContent=flowText('ran',{uri,state:e});"],
 // revokeSelectedAssistant
 ["const c=b.agentAlias,l=b.agentPublicKeyRaw;if(b.source==='user-account'){","const c=b.agentAlias,l=b.agentPublicKeyRaw,d=flowRules.revocation;if(b.source===d.source){"],
 ["requireMatch(j.filter(g).length===1,'Assistant changed. Reload the account.');","flowStep('assistant',{matches:j.filter(g).length});"],
 ["requireMatch(n.account?.agents?.some(x=>g(x)&&x.revoked===true),'Revocation unconfirmed.');","flowStep('revoked',{revoked:n.account?.agents?.some(x=>g(x)&&x.revoked===true)});"],
 ["requireMatch(h&&f&&!state.sessionLocked,'Sign in with your Prism identity first');const q='mutation($o:String!,$a:String!){prepareAgentRevocationStatement(ownerAlias:$o,agentAlias:$a)}';const i=(await gql(q,{o:h,a:c},{requireAuth:true})).prepareAgentRevocationStatement;const r=preparedStatement(i),e=r?.predicate;requireMatch(e?.type==='uor.agent.revocation.v1'&&e.agentAlias===c&&(e.ownerAlias===h||e.delegatorUri===k)&&f===state.custody?.publicKeyRaw&&\n!state.sessionLocked,'Revocation does not identify this assistant.');","const o=()=>({owner:h,key:f,current:state.custody?.publicKeyRaw,locked:Boolean(state.sessionLocked)});flowStep('owner',o());const i=(await gql(d.prepare,{o:h,a:c},{requireAuth:true}))[d.prepared];const r=preparedStatement(i),e={...o(),statement:r?.predicate,alias:c,subject:k};flowStep('revocation',{...e,owned:deskWays(d.owned,e)});"],
 ["requireMatch(!state.sessionLocked&&f===state.custody?.publicKeyRaw,'Signer changed');const m=await gql('mutation($d:JSON!){revokeAgentDelegation(dsseEnvelope:$d)}',","flowStep('revoker',o());const m=await gql(d.submit,"],
 ["requireMatch(m?.revokeAgentDelegation?.revocationUuid,'Missing revocation receipt.');}pushNotification('account','Revoked assistant '+c);","flowStep('receipt',{receipt:m?.[d.receipt]});}pushNotification('account',flowText('revoked',{alias:c}));"],
 // renderSettingsFavorites
 ["const c=new Set(['prism-profile','prism-account','prism-settings','prism-home','prism-browser','prism-explorer']);const d=state.installedPrisms.filter(p=> !c.has(p.id));a.replaceChildren(...d.map(p=>{const b=mkEl('button',p.pinned?'pill pill-ok':'pill',(p.pinned?'★ Pinned · ':'☆ Pin · ')+ p.name);b.type='button';bindButtonData(b,'ToggleDockPin->FavoritesUpdated','DockPin->Toggled',p.uri,'uor://uor/patterns/validated/verified-pwa-shell','none','J-05-install-and-pin-favorites');","const c=flowRules.favorites,[e,f,...g]=c.control;const d=state.installedPrisms.filter(p=> !c.hidden.includes(p.id));a.replaceChildren(...d.map(p=>{const [k,t]=p.pinned?c.pinned:c.open,b=mkEl('button',k,journeyText(t,p));b.type='button';bindButtonData(b,e,f,p.uri,...g);"]
];
export function changeInteractions(parts){
 for(const [before,after] of changes){
  const fits=parts.map((p,i)=>[p,i]).filter(([p])=>typeof p==='string'&&(before instanceof RegExp?before.test(p):p.includes(before)));
  assert.equal(fits.length,1,'The console code here is not the code that was compared: '+before);
  const [text,i]=fits[0],found=before instanceof RegExp?text.match(before)[0]:before;
  assert.equal(text.split(found).length,2,'Repeated code: '+before);
  parts[i]=text.replace(found,()=>after);
 }
 const at=parts.findIndex(p=>typeof p==='string'&&p.includes(marker)),[head,tail]=parts[at].split(marker);
 parts.splice(at,1,head,marker,tail);
 return parts;
}
export function installInteractionRules(source,lib,host){
 assert.ok(source.runtime.workspaceEditor&&!source.runtime.interactionRules);
 const model=JSON.parse(local('models/interaction-rules.json'));
 source.runtime.interactionRules=model;
 changeInteractions(lib.drivers.controller);
 let passed=0;
 const change=changer(source,lib,host);
 change('compiler.assetDocuments',output=>(function visit(x){
  if(!x||typeof x!=='object')return;
  if(x.signingJourney&&x.partitionPlan){x.interactionRules=projection;passed++;return}
  Object.values(x).forEach(visit);
 })(output));
 assert.equal(passed,1);
 change('compiler.controller',output=>{
  let branch=output.value.$map.select.$branch;
  while(branch[0].$equal?.[1]!=='@prism:surfaceBindings@')branch=(branch[0].$equal?.[0]?.$type?branch[1]:branch[2]).$branch;
  branch[2]={$branch:[{$equal:[input('piece'),marker]},field,branch[2]]};
  // The compiler refuses any other rule set before it emits the console.
  output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.splice(-3,0,fixed(host.blake3Hex(Buffer.from(canonical(model)))));
 });
}
