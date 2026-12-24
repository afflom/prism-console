// Compare the interaction runtime that reads the source model with the code it
// replaces. Both get the same page, clicks, answers and faults, and must send,
// show and keep the same things. Then change every rule and value in turn: a
// session must notice. Every service of the console is a recording stand-in.
//   node tests/interaction-rules.mjs [sessions] [part/of] [--source | --combined-paths | --issuer-transport | --interaction-dispatch]
// --source compares src and models with the parent image, before a build.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {privateRows} from '../bootstrap/private-rows.mjs';
import {sharedEnrollmentImage,privateRowsImage,combinedEnrollmentImage,enrollmentImage,interactionPolicyImage} from '../verifier/signing-journey.mjs';
import {interactionPolicyRules} from '../bootstrap/interaction-policy.mjs';
import {parse} from 'acorn';
import {parent,child,changeInteractions} from '../bootstrap/interaction-rules.mjs';
import {dispatchedRules} from '../bootstrap/interaction-dispatch.mjs';
import {marker} from '../verifier/interaction-rules.mjs';
const args=process.argv.slice(2),N=Number(args.find(a=>/^\d+$/.test(a))??4000),[part,of]=(args.find(a=>/^\d+\/\d+$/.test(a))??'0/1').split('/').map(Number),early=args.includes('--source');
const clone=structuredClone,sha=x=>createHash('sha256').update(x).digest('hex');
import {sharedExchangeImage,sharedInteractionsImage} from '../verifier/proposal-decisions.mjs';
const builds=new Map([
 ['--shared-interactions',sharedInteractionsImage],
 ['--combined-paths','352aa7f31b7ddfb61dbd8fbfa22680b70b646aa9e228a2c2a1080f0e8bf225c8'],
 ['--issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536'],
 ['--shared-enrollment',sharedEnrollmentImage],
 ['--interaction-policy',interactionPolicyImage],
 ['--private-rows',privateRowsImage],
 ['--combined-enrollment',combinedEnrollmentImage],
 ['--interaction-dispatch','bc231cc76dceaf6a84c3d0ce9962103de7544b70a3533fda628f0d3153128ede']
]);
const selected=args.filter(a=>builds.has(a));
assert.ok(selected.length+Number(early)<=1,'Choose one comparison image');
const [flag]=selected;
function app(name,pin){
 const bytes=fs.readFileSync('build/'+name+'.json');
 if(pin)assert.equal(sha(bytes),pin,name);
 return JSON.parse(bytes).assets;
}
const shared=flag==='--shared-interactions';
const rows=shared||flag==='--private-rows'||flag==='--shared-enrollment'||flag==='--interaction-policy',joined=rows||flag==='--combined-enrollment';
const old=shared?app('shared-exchange',sharedExchangeImage):flag==='--interaction-policy'?app('shared-enrollment',sharedEnrollmentImage):rows?app('combined-enrollment',combinedEnrollmentImage):joined?app('enrollment',enrollmentImage):app(parent,flag&&'263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e');
const baseModel=JSON.parse(fs.readFileSync('models/interaction-rules.json'));
let model=['--shared-interactions','--shared-enrollment','--interaction-policy','--private-rows','--interaction-dispatch','--combined-enrollment'].includes(flag)?dispatchedRules(baseModel):baseModel;
const before=old['/manager-app.js'].bodyText;
if(rows)model.rows=privateRows();
if(shared||flag==='--interaction-policy')model=interactionPolicyRules(model);
const emitted=early?null:app(flag?flag.slice(2):child,builds.get(flag));
const after=early?changeInteractions([before]).join('').replace(marker,()=>JSON.stringify(model)):emitted['/manager-app.js'].bodyText;
if(flag){
 const {runtime}=JSON.parse(emitted['/artifacts/prism-workspace-source.json'].bodyText);
 assert.deepEqual(runtime.interactionRules,model);
 assert.ok(after.includes('const flowRules='+JSON.stringify(model)+';'));
 // normalizeHandleLocal reads data from setup.handle on these builds.
 // A service stub here would turn working profile saves into exceptions.
 assert.ok(runtime.accountSetup?.handle?.prefixes);
 assert.ok(after.includes('const setup='+JSON.stringify(runtime.accountSetup)+';'));
}
const pageConfig=JSON.parse(old['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]);

// ---- the functions of this group, and stand-ins for everything they call
const roots=['installInteractions','installedInteractions','bindRow','updateStudioValue','runPrivateRow','revokeSelectedAssistant','renderSettingsFavorites'];
const kept=[...roots,'interactionSetters','interactionSources','selectOperationTemplate','runInteractionService','planInteractionPrepare','planInteractionSubmit','readInteractionReceipt','setup','flowRules','flowStep','flowText','journeyIs','journeyText','handoffRule','graphValue','requireMatch','sameRecord','canonJsonStr','deskWays','mkEl','bindButtonData','interactionReceiver','normalizeHandleLocal','resolveSurface','rowControls','isReceipt','handoffModel','accountHandle','handlePolicy'];
const given=['state','config','document','window','location','localStorage','caches','URL','Blob','setTimeout','globalThis','el','txt','gql','mcpCall','checkedGraphOperations','reviewedProposal','proposalReview','signPaeB64','preparedStatement','commitAccountUpdate','deriveDraftKey','rowEffect','endpoint','OP_TEMPLATES','routeFromHash','activeMediaEl'];
const nameOf=n=>{const d=n.declaration??n;return d.id?.name??d.declarations?.[0]?.id?.name};
function load(text,rules){
 const body=parse(text,{ecmaVersion:'latest',sourceType:'module'}).body,own=body.filter(n=>kept.includes(nameOf(n)));
 let code=own.map(n=>text.slice(n.start,n.end)).join('\n');
 if(rules){const n=own.find(n=>nameOf(n)==='flowRules'),line=text.slice(n.start,n.end);assert.equal(line,'const flowRules='+JSON.stringify(model)+';');code=code.replace(line,()=>'const flowRules='+JSON.stringify(rules)+';')}
 const all=new Set(body.map(nameOf)),used=new Set();
 (function visit(node){
  if(Array.isArray(node))return node.forEach(visit);
  if(!node||typeof node.type!=='string')return;
  if(node.type==='Identifier'&&all.has(node.name)&&!kept.includes(node.name)&&!given.includes(node.name))used.add(node.name);
  for(const [k,v] of Object.entries(node))if(!((node.type==='MemberExpression'&&k==='property'||node.type==='Property'&&k==='key')&&!node.computed)&&v&&typeof v==='object')visit(v);
 })(own);
 const names=[...used].sort();
 return {names,make:new Function(...given,...names,code+'\nreturn {'+roots.join(',')+'};')};
}
const wire=parse(before,{ecmaVersion:'latest',sourceType:'module'}).body.find(n=>nameOf(n)==='wireEvents').body.body[0].expression;
assert.equal(wire.callee.name,'installInteractions');
if(flag){
 const current=parse(after,{ecmaVersion:'latest',sourceType:'module'}).body.find(n=>nameOf(n)==='wireEvents').body.body[0].expression;
 assert.equal(after.slice(current.start,current.end),before.slice(wire.start,wire.end));
 assert.equal(after.match(/const OP_TEMPLATES=(.*?);/)[1],before.match(/const OP_TEMPLATES=(.*?);/)[1]);
}
const [bindings,flows]=wire.arguments.map(n=>new Function('return '+before.slice(n.start,n.end))());
const templates=new Function('config','return '+before.match(/const OP_TEMPLATES=(.*?);/)[1])(pageConfig);

// Flows that the release does not hold, for branches that it never reaches.
const fail=[{effect:'notify',topic:'system',message:{read:'error'}}],extra=[];
const add=(name,steps,parameters={},event='click',operation='x-'+name)=>{flows[operation]={steps,onFailure:fail};extra.push({target:'x-'+name+event,event,operation,parameters})};
const nest=(n,step)=>n?[{effect:'branch',condition:true,yes:nest(n-1,step),no:[]}]:[step],deep=n=>n?[deep(n-1)]:'end',done={effect:'notify',topic:'system',message:'done'};
for(const n of [11,12,13])add('flow'+n,nest(n,done));
for(const n of [19,20,21])add('value'+n,[{effect:'notify',topic:'system',message:{encode:deep(n-1)}}]);
for(const key of ['uor.prefs.v1','uor.activeCustodyPub.v1','uor.profile.v1'])add('forget'+key,[{effect:'forget',key}]);
for(const prefix of ['prism-console-','other-'])add('cache'+prefix,[{effect:'clearCaches',prefix,as:'n'},{effect:'notify',topic:'system',message:{join:['cleared ',{result:'n',path:''}]}}]);
for(const list of ['orgs','contacts','agents'])add('list'+list,[{effect:'include',list,value:{field:'free-text',fallback:''}}]);
for(const field of ['displayName','handle','bio','link','visibility','avatarDataUrl'])for(const normalize of [true,false])add('field'+field+normalize,[{effect:'profileFields',fields:{[field]:'free-text'},normalize}]);
for(const name of ['updates','assistants','contrast','dnd'])add('toggle'+name,[{effect:'toggle',name,values:[true,false]}]);
const text={parse:{field:'studio-payload-input',fallback:'[]'}},verify={effect:'invoke',service:'graph.verify',args:[text],as:'v'},delta=(more={})=>({effect:'prepare',kind:'delta',values:{summary:'s',operations:text},as:'d',verified:'v',...more}),send=(more={})=>({effect:'submit',kind:'delta',statement:'d',operations:text,as:'r',...more});
add('unverified',[delta(),send()]);add('twice',[verify,delta(),delta(),send()]);add('resend',[verify,delta(),send(),send()]);add('swap',[verify,delta(),send({kind:'delegation'})]);add('missing',[send()]);
add('prepare',[verify,delta()],{},'keydown');add('delegation',[{effect:'prepare',kind:'delegation',values:{owner:'o',alias:'a',key:'k',role:'r'},as:'d'},send({kind:'delegation'})]);
for(const service of ['identity.passkey','graph.verify','graph.evaluate','scm.sign','account.link','account.skip','account.publish','assistant.register','assistant.generate','assistant.test','assistant.load','scm.drafts'])add('call'+service,[{effect:'invoke',service,args:service==='scm.sign'?[{read:'eligible'}]:service.startsWith('graph')?[text]:['a'],as:'r'},{effect:'notify',topic:'system',message:{encode:{result:'r',path:''}}}],{reviewSelection:service==='scm.sign'});
add('sign2',[{effect:'invoke',service:'scm.sign',args:[{read:'eligible'},'more']}],{reviewSelection:true});add('sign3',[{effect:'invoke',service:'scm.sign',args:['p2']}],{reviewSelection:true});
add('patch',[{effect:'notify',topic:'profile',message:{encode:{read:'profilePatch'}}}]);
for(const event of ['change','submit','input'])add('slow',[{effect:'invoke',service:'scm.drafts',args:[]},done],{},event,'x-slow');
const listed=[...bindings,...extra],weights=listed.flatMap((b,i)=>Array(/submitDelta|signNext|delegate|x-(call|twice|resend|swap)/.test(b.operation)?14:b.operation==='chooseOperation'||/"template"/.test(JSON.stringify(flows[b.operation]))?14:1).fill(i));

// ---- one session
let seed=1;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n)},one=a=>a[rnd(a.length)],odds=n=>rnd(n)===0;
const graphs=['[]','[{"op":"setTheme","value":"dark"}]','[{"op":"setTheme","value":"dark"},{"op":"x","payload":{"a":1}}]','nope','{}',' ',JSON.stringify([Object.values(templates)[0]]),'[1]','[{"op":"named"}]'];
const inputs=['','  ada ','text','🙂','guest','true'];
function plan(n){
 seed=n*7919+101;
 // A private key without its public key is refused now. The old code signed.
 const key=one(['key-1','key-1','key-1','key-1','key-1',undefined]),subject=odds(8)?undefined:'uor://ada/device';
 const state={sessionLocked:odds(9),selectedOidcProvider:one([null,'https://issuer.test']),custodyUnissued:odds(10),custody:odds(12)?null:{publicKeyRaw:key,keyPair:!key||odds(10)?null:{privateKey:'secret'}},
  issuance:subject?{certificate:{subject},role:one(['member','visitor'])}:null,userAccount:one([null,{agents:[]}]),userAgentsList:[],lastSchema:odds(3)?null:{operationVocabulary:[{op:'named',required:['op','payload','title']},{op:'bare'}]},
  profile:{displayName:one(['','Ada']),handle:one(['','ada']),bio:'b',link:'',visibility:one(['','everyone','private']),avatarDataUrl:one(['',null]),orgs:one([null,['org'],[]]),contacts:one([undefined,['text'],[]])},
  browser:{uri:one(['','uor://a','uor://b']),doc:one([null,{title:'T'},{name:'N'}]),history:['uor://a','uor://b'],cursor:rnd(2),tab:'page'},places:one([[],[{uri:'uor://a',title:'A'}]]),
  channels:{updates:odds(2),assistants:odds(2),streams:true},contrast:one(['standard','high']),motion:'standard',dnd:odds(2),muteStreams:false,selectedDrawerId:one([null,'p1','prism-home']),
  installedPrisms:[{id:'p1',name:'One',uri:'uor://p1',pinned:odds(2)},{id:'p2',name:'Two {name}',uri:'uor://p2',pinned:odds(2)},...['profile','account','settings','home','browser','explorer'].filter(()=>odds(2)).map(k=>({id:'prism-'+k,name:k,uri:'uor://'+k,pinned:true}))]};
 if(state.profile.orgs===null)delete state.profile.orgs;
 const ids={};for(const id of ['studio-payload-input','free-text','workspace-value','prof-name-input','prof-handle-input','prof-bio-input','prof-link-input','prof-visibility-select','prof-org-input','prof-contact-input','set-agent-alias-input','set-agent-pk-input'])ids[id]=id==='studio-payload-input'?one(graphs):one(inputs);
 ids['studio-op-select']=one([...Object.keys(templates),...Object.keys(templates),'named','bare','unknown']);
 const proposals=one([[],[{candidateUuid:'p1',v:1}],[{candidateUuid:'p1',v:1},{candidateUuid:'p2',v:1}]]);
 const events=Array.from({length:1+rnd(3)},()=>({index:one(weights),trusted:!odds(8),together:odds(4),value:one(inputs),key:one(['Escape','k','Tab','x']),ctrl:odds(2),shift:odds(2),inside:odds(2)}));
 // The reply number at which something else on the page changes.
 const late=Array.from({length:odds(2)?1:0},()=>({at:1+rnd(8),what:one(['lock','key','text','queue','logout','profile','same'])}));
 const answers={version:'1.0.0',revision:odds(12)?undefined:'r1',extra:odds(12),fault:one(['','','','','','pae','payload','type','refused','empty','error','receipt','revoke','kind','alias','owner','subject','uuid','agents','toolError','structuredError','none','next','zero','throw'])};
 return {state,ids,proposals,events,late,answers,rows:rowPlan()};
}
// Rows, typed fields, private runs, revocations and the favorites list.
function rowPlan(){
 const kind=one(['row','row','field','field','field','run','revoke','revoke','revoke','favorites']);
 const doc=one(['[{"op":"a","payload":{"x":1},"n":1}]','[{"op":"a","n":9007199254740993}]','[]','{}','[{"op":"a","payload":{"x":1},"n":2}]','[{"op":"a"}]','','[{"op":"a","payload":null}]']);
 return {kind,control:one(Object.keys(controls)),trusted:!odds(4),disabled:odds(6),connected:!odds(6),fault:odds(2),status:odds(2),again:odds(3),
  doc,index:rnd(2),operation:one([{op:'a',payload:{x:1},n:1},{op:'a',payload:{x:1},n:1},{op:'a'},{op:'a',payload:null},{op:'a',n:2},{op:'a',n:9007199254740992}]),field:one(['n','x','payload','__proto__']),payload:odds(2),path:one([null,null,['payload','x'],['n'],[],['payload','y','z'],['constructor']]),
  typed:one(['5','9007199254740993','bad','"t"']),output:one(['Field type error: old','other','']),app:'uor://app',
  source:one(['user-account','user-account','ledger']),alias:one(['helper','helper','other']),agents:one([[{agentAlias:'helper',agentPublicKeyRaw:'pk'}],[{agentAlias:'helper',agentPublicKeyRaw:'pk'},{agentAlias:'helper',agentPublicKeyRaw:'pk'}],[{agentAlias:'helper',agentPublicKeyRaw:'pk2'}],null]),delegator:one([undefined,'uor://ada/device','uor://bob'])};
}
const controls=new Function('return '+before.match(/const rowControls=(\{.*?\});/)[1])();
async function play(loaded,p){
 const log=[],say=(...x)=>log.push(clone(x.map(v=>typeof v==='function'?'function':v===undefined?null:v))),state=clone(p.state),items=new Map(),{answers:a}=p;let replies=0,proposals=clone(p.proposals);
 class Item{constructor(id){Object.assign(this,{id,value:p.ids[id]??'',textContent:'',hidden:false,disabled:false,attributes:{},listeners:{},nodes:[],files:['file'],className:'',tabIndex:0})}
  addEventListener(e,f){(this.listeners[e]??=[]).push(f)} setAttribute(k,v){this.attributes[k]=v} replaceChildren(...n){this.nodes=n} click(){say('click',this.id)} focus(){say('focus',this.id)}
  contains(){return this.id===p.panel} querySelectorAll(){return ['one','two','three'].map(k=>el(this.id+k))} matches(){return this.disabled} checkVisibility(){return true}}
 const make=id=>items.get(id)??items.set(id,new Item(id)).get(id),el=id=>typeof id==='string'&&id&&!id.startsWith('absent')?make(id):null;
 const change=what=>{if(what==='lock')state.sessionLocked=true;if(what==='key'&&state.custody)state.custody.publicKeyRaw='key-2';if(what==='text')make('studio-payload-input').value='[{"op":"late"}]';if(what==='queue')proposals=[{candidateUuid:'p1',v:2}];if(what==='logout')state.issuance=null;if(what==='profile')state.profile.displayName='Late'};
 const reply=async(value)=>{replies++;for(const l of p.late)if(l.at===replies)change(l.what);if(a.fault==='throw'&&replies===2)throw Error('Network {down}');return value};
 const service=name=>name.startsWith('render')||['applyRoute','syncQuickControls'].includes(name)?(...x)=>{say(name,...x)}:(...x)=>{say(name,...x);const answer=reply(a.fault==='error'?undefined:{from:name,onboardingProgress:{activeAgentsCount:2},ok:true});answer.catch(()=>{});return answer};
 const statement=()=>({...a.fault==='pae'?{}:{paeBase64:'pae'},...a.fault==='payload'?{}:{payloadBase64:'payload'},...a.fault==='type'?{}:{payloadType:'type'},...a.fault==='refused'?{admissible:false}:{}});
 const world={state,config:pageConfig,document:{documentElement:make('root'),createElement:tag=>new Item(tag),addEventListener:(...x)=>make('@document').addEventListener(...x),get activeElement(){return make(p.panel+'one')}},window:make('@window'),location:{hash:''},
  localStorage:{setItem:(...x)=>say('store',...x),removeItem:k=>say('remove',k)},caches:{keys:async()=>['prism-console-1','other-1','prism-console-2'],delete:async k=>{say('cache',k);return k!=='prism-console-2'}},URL:{createObjectURL:()=>'blob:1',revokeObjectURL:()=>say('revoke')},Blob:class{constructor([t]){say('blob',t.replace(/"exportedAt": "[^"]*"/,''))}},setTimeout:f=>f(),globalThis:{caches:true},
  el,txt:(id,t)=>{const x=el(id);if(x)x.textContent=t;say('text',id,t)},endpoint:'https://prism.test/mcp',OP_TEMPLATES:templates,routeFromHash:()=>'home',activeMediaEl:{pause:()=>say('pause')},
  gql:async(q,v,o)=>{say('gql',q,v,o);
   if(q.startsWith('{ workspace'))return reply(a.fault==='empty'?null:{workspace:{revision:a.revision,version:a.version}});
   if(q.includes('evaluateGraphDelta'))return reply({evaluateGraphDelta:{admissible:true}});
   const name=q.match(/\{(\w+)\(/)[1];
   if(name.startsWith('prepare')){if(a.extra&&v.operations)v.operations.push({op:'added'});return reply(a.fault==='empty'?{}:{[name]:statement()})}
   return reply(a.fault==='receipt'?{}:{[name]:{ok:true,...a.fault==='uuid'?{}:{revocationUuid:'u1'}}})},
  mcpCall:async(...x)=>{say('mcp',...x);return reply(a.fault==='toolError'?{isError:true,structuredContent:{executionResult:{nextStateName:'On'}}}:{structuredContent:{isError:a.fault==='structuredError',executionResult:a.fault==='none'?{}:a.fault==='next'?{nextState:'Next {uri}'}:a.fault==='zero'?{nextState:0}:{nextStateName:'On'}}})},
  checkedGraphOperations:async o=>{say('checked',o);return reply([...o,{op:'signal'}])},reviewedProposal:()=>clone(proposals.find(x=>x.candidateUuid)??null),
  proposalReview:()=>({compare:async(...x)=>{say('compare',...x);await reply()},authorize:async(s,studio,head,current,sign)=>{say('authorize',s,studio);await reply();say('latest',current());return sign(s.paeBase64)}}),
  signPaeB64:async x=>{say('sign',x);return reply('signature')},preparedStatement:s=>{say('read',s);return a.fault==='empty'?undefined:{predicate:{type:a.fault==='kind'?'other':'uor.agent.revocation.v1',agentAlias:a.fault==='alias'?'x':'helper',ownerAlias:['owner','subject'].includes(a.fault)?'bob':'ada',delegatorUri:a.fault==='owner'?'uor://ada/device':'uor://bob'}}},
  commitAccountUpdate:async x=>{say('account',x);return reply({account:{agents:a.fault==='agents'?undefined:(x.agents??[]).map(g=>a.fault==='revoke'?{...g,revoked:false}:g)}})},deriveDraftKey:async()=>reply('draft-key'),
  rowEffect:(action,row,control,event)=>{say('effect',action,Boolean(control.disabled));if(p.rows.fault&&action!=='open')return action==='run'?Promise.reject(Error('Late {fault}')):(()=>{throw Error('Row {fault}')})();return action==='open'?undefined:reply()}};
 const {names,make:build}=loaded,run=build(...given.map(k=>{assert.ok(k in world,k);return world[k]}),...names.map(name=>{
  // Both enrollment builds invoke a method on the drawer service.
  // Record the argument. drawer-policy.mjs exercises the real method.
  if(joined&&name==='drawerRequest')return {session:locked=>say('drawerRequest.session',locked)};
  return service(name);
 }));
 run.installInteractions(listed,flows);
 const waits=[];
 for(const e of p.events){
  const b=listed[e.index],target=b.target==='@document'?'@document':b.target,receiver=b.target==='@window'?world.window:make(target);p.panel=e.inside?'pdrawer':'drawer';
  const event={isTrusted:e.trusted,type:b.event,target:e.inside?receiver:Object.assign(new Item('t'),{value:e.value}),key:e.key,ctrlKey:e.ctrl,shiftKey:e.shift,preventDefault:()=>say('prevented')};
  const go=()=>Promise.all(receiver.listeners[b.event].map(f=>f(event).catch(e=>say('rejected',e.message))));say('event',b.target,b.event);
  if(e.together){waits.push(go());waits.push(go())}else await go();
  if(!e.together&&b.operation==='panel'&&b.parameters?.mode==='toggle')await go();
 }
 await Promise.all(waits);
 const r=p.rows,safe=async f=>{try{say('done',await f())}catch(e){say('failed',e.message)}};
 if(r.kind==='row'){const c=Object.assign(new Item('control'),{disabled:r.disabled,isConnected:r.connected}),row={status:r.status?make('row-status'):null};run.bindRow(c,r.control,row);const go=()=>c.listeners[controls[r.control].event].map(f=>f({isTrusted:r.trusted}));await Promise.all(r.again?[...go(),...go()]:go());say('control',c.disabled)}
 if(r.kind==='field'){const box=make('studio-payload-input');box.value=r.doc;make('studio-output').textContent=r.output;const op=clone(r.operation);await safe(()=>run.updateStudioValue({document:box,index:r.index,field:r.field,payload:r.payload,path:r.path,original:0,operation:op,parse:(t,was)=>{say('parse',t,was);return JSON.parse(t)}},r.typed));say(op)}
 if(r.kind==='run')await safe(()=>run.runPrivateRow(r.app,r.status?make('row-status'):null));
 if(r.kind==='revoke'){if(r.agents&&state.userAccount)state.userAccount.agents=clone(r.agents);else state.userAgentsList=clone(r.agents??[]);await safe(()=>run.revokeSelectedAssistant({agentAlias:r.alias,agentPublicKeyRaw:'pk',source:r.source,delegatorUri:r.delegator}))}
 if(r.kind==='favorites')run.renderSettingsFavorites();
 const show=i=>[i.id,i.value,i.textContent,i.hidden,i.disabled,i.className,i.attributes,Object.keys(i.listeners),i.nodes.map(show),i.type,i.download];
 return JSON.stringify([log,[...items.values()].map(show),state,world.location,[...run.installedInteractions].length]);
}

const first=load(before),second=load(after),counts={sessions:0},seen=new Map();
if(rows){
 const {checkPrivateEffects}=await import('./private-row-effects.mjs');
 for(const app of [first,second])await checkPrivateEffects(world=>app.make(...[...given,...app.names].map(key=>world[key])));
}
if(joined)for(const row of [first,second])assert.ok(row.names.includes('drawerRequest'));
if(flag)assert.ok(!second.names.includes('setup'),'Setup data treated as a service');
assert.deepEqual(first.names.filter(n=>!second.names.includes(n)),[]);
let different=0;const plans=n=>{const p=plan(n);return p};
for(let n=0;n<N;n++){
 if(n%of!==part)continue;counts.sessions++;
 const x=await play(first,plans(n)),y=await play(second,plans(n));
 if(joined){
  for(const result of [x,y])assert.ok(!result.includes('drawerRequest.session is not a function'),'Missing drawer service');
  if(x.includes('"drawerRequest.session"'))counts.drawerSessions=(counts.drawerSessions??0)+1;
 }
 if(x!==y){if(different++<3){let i=0;while(x[i]===y[i])i++;console.log('session',n,JSON.stringify(plans(n).events.map(e=>listed[e.index].operation)),plans(n).rows.kind,'\n old',x.slice(Math.max(0,i-200),i+200),'\n new',y.slice(Math.max(0,i-200),i+200))}}
}
console.log(counts,'different',different);
export {load,play,plan,model,after,before,N,part,of};
if(!args.includes('--rules'))process.exit(different?1:0);

// ---- change each rule and value in turn
const edits=[];(function visit(x,path){
 if(Array.isArray(x)){x.forEach((v,i)=>{if(path[0]==='steps'&&i)edits.push([[...path,i].join('.'),m=>path.reduce((o,k)=>o[k],m).splice(i,1,'!present nothing')]);else visit(v,[...path,i])});if(path[0]!=='steps'&&x.length>1&&typeof x[0]==='string'&&!['favorites.pinned','favorites.open','favorites.control'].includes(path.join('.')))x.forEach((v,i)=>edits.push([[...path].join('.')+' without '+v,m=>path.reduce((o,k)=>o[k],m).splice(i,1)]));return}
 if(x&&typeof x==='object')return Object.entries(x).forEach(([k,v])=>visit(v,[...path,k]));
 edits.push([path.join('.')+' = '+x,m=>{const into=path.slice(0,-1).reduce((o,k)=>o[k],m),k=path.at(-1);into[k]=typeof x==='number'?x-1:typeof x==='boolean'?!x:/^[a-zA-Z]+$/.test(x)&&path[0]==='review'?'other':'~'+x}]);
})(model,[]);
const silent=[],base=[];let tried=0;
for(const [k,[label,edit]] of edits.entries()){
 if(k%of!==part)continue;tried++;const m=clone(model);edit(m);const weak=load(after,m);let found=false;
 // "!present nothing" always holds, so the step loses one rule.
 for(let n=0;n<N&&!found;n++){base[n]??=await play(second,plans(n));let y;try{y=await play(weak,plans(n))}catch(e){y=e.message}found=y!==base[n]}
 if(!found)silent.push(label);
}
console.log(tried,'changes to rules and values,',silent.length,'never seen:',silent);
