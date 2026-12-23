import {proposalEditorImage} from '../verifier/editor-choices.mjs';
import {decisionImage} from '../verifier/proposal-decisions.mjs';
const integrated=process.argv.includes('--proposal-editor');
// Compare the workspace editor and the compiler controls that read the source
// model with the code they replace. Both get the same page, clicks, replies
// and faults. They must send, check, show and keep the same things.
//   node tests/workspace-editor.mjs [--source] [--update] [--editor-flows|--editor-policy|--signing-flows|--reader-signing|--setup-flows|--editor-choices]   CASES=8000
// It runs in four parts, about 1.5 GB each. To run them yourself, use
// --part 0 to 3 and then --from with the four files that hold their answers.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {smallPage} from './small-page.mjs';
import {bounds,parent,child} from '../bootstrap/workspace-editor.mjs';
import {marker} from '../verifier/workspace-editor.mjs';
import {parent as flowParent,child as flowChild,flowRules,flowText} from '../bootstrap/editor-flows.mjs';
import {child as signingChild,parent as signingParent} from '../bootstrap/signing-flows.mjs';
import {child as setupChild,parent as setupParent} from '../bootstrap/setup-flows.mjs';
import {child as choicesChild,parent as choicesParent} from '../bootstrap/editor-choices.mjs';
import {identityParts,setupParts} from './setup-apart.mjs';
import {child as policyChild,policyRules,policyText} from '../bootstrap/editor-policy.mjs';
import {readerSigningImage} from '../verifier/signing-journey.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const clone=structuredClone,sha=x=>createHash('sha256').update(x).digest('hex'),early=process.argv.includes('--source');
const parts=4,at=name=>{const i=process.argv.indexOf(name);return i<0?null:process.argv[i+1]},part=at('--part')===null?null:Number(at('--part')),total=Number(process.env.CASES??8000);
assert.ok(part===null||Number.isInteger(part)&&part>=0&&part<parts,'Bad part');
const uiPath='/artifacts/console-ui-model.json',app=b=>b.assets['/manager-app.js'].bodyText,raw=name=>fs.readFileSync('build/'+name+'.json');
// Use the same pre-signing editor for both signing builds.
const choices=integrated||process.argv.includes('--editor-choices'),setup=choices||process.argv.includes('--setup-flows'),joint=process.argv.includes('--reader-signing');
const transaction=process.argv.includes('--transaction-editor'),signing=setup||joint||process.argv.includes('--signing-flows'),policy=signing||process.argv.includes('--editor-policy'),flows=policy||process.argv.includes('--editor-flows');
assert.ok(!transaction||!early&&!flows);assert.ok(!signing||!early);
const priorRaw=raw(integrated?'proposal-decisions':transaction?'directory-transaction':choices?choicesParent:setup?setupParent:signing?signingParent:flows?flowParent:parent),prior=JSON.parse(priorRaw);
const imageRaw=early?null:raw(integrated?'proposal-editor':joint?'reader-signing':transaction?'transaction-editor':choices?choicesChild:setup?setupChild:signing?signingChild:policy?policyChild:flows?flowChild:child),image=early?null:JSON.parse(imageRaw);
if(integrated){assert.equal(sha(priorRaw),decisionImage);assert.equal(sha(imageRaw),proposalEditorImage)}
if(joint){
 assert.equal(sha(priorRaw),'c1194cc961fc2da37f45bb2ce19875d2b5b0bb2572e096b202ebd74bf2d1a613');
 assert.equal(sha(imageRaw),readerSigningImage);
 assert.ok(prior.assets[uiPath].bodyText===image.assets[uiPath].bodyText,"Changed editor UI model");
}
if(transaction){
 assert.equal(sha(priorRaw),'36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de');
 assert.equal(sha(imageRaw),'263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e');
}
const cut=text=>[text.indexOf(bounds[0]),text.indexOf(bounds[1])],[start,end]=cut(app(prior)),written=()=>{const rules=JSON.parse(fs.readFileSync('models/workspace-editor.json'));return policy?policyRules(flowRules(rules)):flows?flowRules(rules):rules};
// The new functions in the console that they will replace, before a build.
function flowed(){
 const inlined=JSON.stringify(JSON.parse(prior.assets[sourcePath].bodyText).runtime.workspaceEditor),halves=app(prior).split(inlined);
 assert.equal(halves.length,2);
 const parts=flowText([halves[0],marker,halves[1]]);
 return (policy?policyText(parts):parts).join('').replace(marker,()=>JSON.stringify(written()));
}
const texts=[app(prior),early&&flows?flowed():early?app(prior).slice(0,start)+fs.readFileSync('src/workspace-editor.js','utf8').replace(marker,()=>JSON.stringify(written()))+app(prior).slice(end):app(image)];
const ui=JSON.parse(prior.assets[uiPath].bodyText),model=early?written():JSON.parse(image.assets[sourcePath].bodyText).runtime.workspaceEditor;
const body=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'}).body;

// Take the group out of each console, with every function that it calls.
const roots=['rebuildWorkspace','compileLiveBundlesInPrism','showWorkspaceGraph','executeMachine','workspaceRequest','draftRequest','editWorkspace','editor'];
const stubs=['document','Option','config','state','sessionStorage','WebAssembly','mcpCall','deriveDraftKey','pushNotification','uorBlake3Hex','uorSha256Hex','checkedGraphOperations','checkPrivatePlan','resumePins','saveHandoff'];
// The signing flows share the editor's interpreter. The editor calls none of
// their acts, so these are left out, and a call to one would fail.
const apart=['loadExistingCustody','newCustodyKey','custodyGetAllVaultKeys','renderCustodySummary','signedEnvelope','proposalHead','loadPlatformData','refreshPersonalNamespacePrisms','checkedReviewStatement','proposalReview','requireCurrentReview','checkPersonalStatement','recordPersonalCommit','reviewHandoff','assemblyReadback','finishGraphHandoff','privateIdentity','signPaeB64','journeyAsk','journeyWrite','journeyStatus','journeyStep','journeyView','waitForCausalWrite','confirm'];
if(signing)stubs.push(...apart);
// The same for account setup and the identity check.
if(setup)stubs.push('gql','localStorage','recordAccountAction',...new Set([...identityParts,...setupParts].filter(name=>!stubs.includes(name)&&!['gql','localStorage','recordAccountAction'].includes(name))));
function consoleOf(text){
 const names=new Map(),used=new Set();
 for(const n of body(text)){const d=n.declaration??n;if(d.type==='FunctionDeclaration')names.set(d.id.name,d);else if(d.type==='VariableDeclaration')for(const v of d.declarations)if(v.id.type==='Identifier')names.set(v.id.name,d)}
 (function visit(node){
  if(Array.isArray(node))return node.forEach(visit);
  if(!node||typeof node.type!=='string')return;
  if(node.type==='Identifier'){const d=names.get(node.name);if(d&&!stubs.includes(node.name)&&!used.has(d)){used.add(d);visit(d)}return}
  for(const [key,value] of Object.entries(node))if(!((node.type==='MemberExpression'&&key==='property'||node.type==='Property'&&key==='key')&&!node.computed)&&value&&typeof value==='object')visit(value);
 })(roots.map(name=>({type:'Identifier',name})));
 return [...used].sort((a,b)=>a.start-b.start).map(n=>text.slice(n.start,n.end)).join('\n');
}
const make=source=>new Function(...stubs,source+'\nreturn {'+roots.join(',')+'};'),sources=texts.map(consoleOf),inline=JSON.stringify(model),[before,after]=sources.map(make);
if(signing&&!setup)for(const name of apart)assert.ok(!new RegExp('\\b'+name+'\\b').test(sources[0]),name);
assert.equal(sources[1].split(inline).length,2);const ruled=rules=>make(sources[1].replace(inline,()=>JSON.stringify(rules)));

// The compiler's own answers for the current workspace, and for one with more
// saved definitions. Large tables that the editor never reads are left out.
const encoder=new TextEncoder(),hash=x=>Buffer.from(blake3(typeof x==='string'?encoder.encode(x):x)).toString('hex'),mark=x=>'blake3:'+hash(x);
const canon=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canon).join(',')+']':'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}';
const services=['compiler.receiptValues','account.handle','upload.part','text.present','account.progress','stream.frame'];
let answers=null;
if(part!==null&&process.env.ANSWERS&&fs.existsSync(process.env.ANSWERS))answers=JSON.parse(fs.readFileSync(process.env.ANSWERS));
else if(part!==null){
 const host=await loadHost(prior.assets['/artifacts/edge-translator-shim.js'].bodyText),{assets,wasmBytes}=await host.decodeKernelBundle(prior,null,prior.manifest.sha256,0,new Set(),'fixture'),run=await boot(host,wasmBytes,assets);
 const reply=(await run({action:'rebuild_workspace',context:{view:'model'}})).structuredContent,all=reply.runtime.services,known=Object.keys(all),chosen=[...services.filter(s=>known.includes(s)),...known.filter((_,i)=>i%19===0)];
 const {authoring}=reply.graph,limit=reply.graph.contextSchema.properties.edits.items.allOf.filter(x=>x.if?.properties?.op?.const==='setReaderLimit');
 assert.equal(limit.length,1);
 const small={sourceBlake3:reply.sourceBlake3,recordSources:reply.recordSources,machines:reply.machines,flowPolicy:reply.flowPolicy,runtime:{spans:reply.runtime.spans,services:Object.fromEntries(chosen.map(s=>[s,all[s]]))},
  graph:{authoring:Object.fromEntries(['fields','contracts','composition','formSelection'].map(k=>[k,authoring[k]]).concat([['forms',{factorRecord:authoring.forms.factorRecord}]])),contextSchema:{properties:{edits:{items:{allOf:limit}}}}}};
 const more=clone(small),values=more.runtime.services['compiler.receiptValues'].output;
 Object.assign(more.graph.authoring.contracts,{Limit:{type:'ceiling',targets:[Object.keys(authoring.fields).find(k=>authoring.fields[k].type==='ceiling')??Object.keys(authoring.fields)[0]],maximum:12},Names:{type:'text',targets:Object.keys(authoring.fields).filter(k=>authoring.fields[k].type==='text').slice(0,2)},Counts:{type:'integer',targets:Object.keys(authoring.fields).filter(k=>authoring.fields[k].type==='integer').slice(0,2)}});
 for(const [i,[id,operator,scope]] of [['Length','size','receipt'],['Equal','same','receipt'],['Draft','size','draft'],['Bigger','larger','receipt'],['Last','size','receipt']].entries())values[id]={type:authoring.composition.operators[operator].type,operator,scope,position:i};
 values.Plain={type:'text',operator:'same'};if(choices)values.Flip={type:'boolean',operator:'invert',scope:'receipt',position:5};more.graph.authoring.composition.interfaces.receipt.fields=['draft.first','draft.edits','Last','Bigger'];more.recordSources.Empty=[];
 more.runtime.services.Tiny={inputs:[],action:'answer',output:{$model:'ui.title'}};more.runtime.services.Cases={inputs:['a','b'],action:'pick',output:{$cases:[{id:'one',when:{$equal:[{$input:'a'},'x']},then:5},{id:'two',then:null}],$firstText:[{$input:'b'},'none'],$refresh:['skip',30],$project:['account.handle',{to:true}]}};
 more.machines['prism-still']={uml:{initialState:'Only',states:['Only'],transitions:[]}};
 const bare=clone(small);bare.graph.authoring.contracts={};for(const limits of Object.values(bare.runtime.spans))for(const k of Object.keys(limits))limits[k]='many';
 answers=[small,more,bare];
 if(process.env.ANSWERS)fs.writeFileSync(process.env.ANSWERS,JSON.stringify(answers));
}
// The editor may read these answers, never change them.
const freeze=x=>{if(x&&typeof x==='object'){Object.freeze(x);Object.values(x).forEach(freeze)}return x};
const pinned='blake3:'+'5'.repeat(64);
answers?.forEach(a=>freeze(Object.assign(a,{sourceBlake3:pinned})));
const {actions}=ui.configuration.authoring;

let seed=0;
const random=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
const pick=list=>list[Math.floor(random()*list.length)],chance=p=>random()<p,some=(n,f)=>Array.from({length:Math.floor(random()*(n+1))},(_,i)=>f(i));

// Forms: each kind that the menu can hold, and a few that it can't.
function forms(answer){
 const a=answer.graph.authoring;
 return {plain:['setTitle','setRoute/home-open-explorer-btn','defineProjection/group'],machine:Object.keys(answer.machines).map(m=>'setTransition/'+m),service:Object.keys(answer.runtime.services).map(s=>'setProjection/'+s),reader:[...answer.graph.contextSchema.properties.edits.items.allOf[0].then.oneOf.map(x=>'setReaderLimit/'+x.properties.setting.const),'setReaderLimit/none.limit',...Object.entries(answer.runtime.spans).flatMap(([s,v])=>Object.keys(v).filter(k=>Number.isSafeInteger(v[k])).map(k=>'setReaderLimit/'+s+'.'+k)).slice(0,6)],policy:Object.keys(answer.flowPolicy).map(k=>'setFlowPolicy/'+k).concat('setFlowPolicy/none'),
  define:['text','integer','manifest','match','record','ceiling'].map(t=>'defineContract/'+t),apply:['applyContract'],record:['factorRecord'],interface:Object.keys(a.composition.targets).map(t=>'interface/'+t),derive:Object.keys(a.composition.operators).flatMap(o=>['derive/'+o,'require/'+o,'derive/'+o+'/draft','require/'+o+'/handoff']),rebind:Object.keys(answer.runtime.services['compiler.receiptValues'].output).map(v=>'rebind/'+v).concat('rebind/none')};
}
// A release that the compiler could return. One thing in it may be wrong while
// every other digest still agrees with it.
const wrongs=['failed','notGenerated','noBundle','code','binaryMixed','binaryEmpty','binaryDigest','textMissing','textDigest','size','digest','invalid','kernelSize','kernelBlake3','kernelSha','manifestSha','manifestBlake3','sourceDigest','manifestSource','kappaApp','kappaDigest','entry','subjectField','subjectDigest','parent','library','rules','component','publisher','target','evidence','graphOutput'];
function release(source,wrong,which){
 const text=JSON.stringify,machine=(prism,states,transitions)=>({prism,facets:{uml:{initialState:states[0],states,transitions}}});
 const definition={builtInPrisms:[machine('prism-shell',['Off','On'],[{from:'Off',event:'Start',to:'On'},{from:'On',event:'Stop',to:'Off'}]),machine('prism-net',['Idle','Busy','Done'],[{from:'Idle',event:'Run',to:'Busy'},{from:'Busy',event:'End',to:'Done'}])],
  document:[{element:'main',children:['x',{element:'select',attributes:{id:'workspace-target'},children:[{element:'option',attributes:{value:'setTitle'},children:['Console title']},{element:'option',attributes:{value:'applyContract/'+which},children:['Saved '+which]},{element:'optgroup',attributes:{label:'Known','data-interface':'kept'},children:[]},{element:'optgroup',attributes:{label:'New','data-interface':'draft-'+which},children:[{element:'option',attributes:{value:'derive/size/new'},children:['Length']}]},{element:'optgroup',attributes:{label:'Plain'},children:[]}]}]},{element:'br'}]};
 const kappa=mark(canon(definition)),library=text({functions:which}),handoff={publisher:wrong==='publisher'?'uor://other':'uor://uor.foundation',target:wrong==='target'?'uor://other':'uor://uor/containers',evidence:['/artifacts/standards-conformance-witness.json',wrong==='evidence'?'/other.json':'/artifacts/capability-conformance-transcript.json']};
 const src={parentRevision:'parent-1',version:'1.51.'+which,library:wrong==='library'?mark('other'):mark(library),graph:{handoff,authoring:{contracts:{Saved:{type:'text'}}}},id:source};
 const sourceText=text(src),wasm=Buffer.from('wasm'+which),files={'/index.html':'<p>'+which,'/manager-app.js':'app','/brand-theme.css':'css','/sw.js':'sw','/manifest.webmanifest':'{}','/artifacts/prism-workspace-source.json':sourceText,'/artifacts/console-ui-model.json':text({...definition,modelKappa:wrong==='kappaDigest'?mark('x'):kappa}),'/artifacts/prism-runtime-library.json':library,'/artifacts/uorc-rule-table-v1.json':text({kappa:'rules-1'}),'/artifacts/standards-catalog.json':'[]'};
 files['/artifacts/prism-app-bundle-manifest.json']=text({modelKappa:wrong==='kappaApp'?mark('y'):wrong==='kappaDigest'?mark('x'):kappa,entries:Object.fromEntries(model.entries.map((p,i)=>[p,wrong==='entry'&&i===which%5?mark('z'):mark(files[p])]))});
 const assets=Object.fromEntries(Object.entries(files).map(([p,t])=>[p,{contentType:'text/plain',bodyText:t}])),picture=Buffer.from('picture'+which);
 assets['/icon.png']={contentType:'image/png',bodyBase64:picture.toString('base64'),...wrong==='binaryMixed'?{bodyText:''}:{}};
 const outputs=Object.fromEntries(Object.entries(files).map(([p,t])=>[p,mark(t)]));outputs['/icon.png']=mark(wrong==='binaryDigest'?'other':picture);
 if(wrong==='binaryEntry')assets['/sw.js']={contentType:'text/plain',bodyBase64:Buffer.from(files['/sw.js']).toString('base64')};
 if(wrong==='binaryEmpty'){assets['/icon.png'].bodyBase64=' ';outputs['/icon.png']=mark(Buffer.alloc(0))}
 if(wrong==='textMissing'){assets['/extra.txt']={bodyText:''};outputs['/extra.txt']=mark('')}
 if(wrong==='textDigest'){assets['/extra.txt']={bodyText:'x'};if(which%2)outputs['/extra.txt']=mark('y')}
 const digest=mark(sourceText),kernel={bytes:wasm.length+(wrong==='kernelSize'),blake3:wrong==='kernelBlake3'?mark('k'):mark(wasm),sha256:wrong==='kernelSha'?sha('k'):sha(wasm)};
 const manifest={sha256:wrong==='manifestSha'?sha('m'):kernel.sha256,blake3:wrong==='manifestBlake3'?mark('m'):kernel.blake3,sourceBlake3:wrong==='manifestSource'?mark('m'):wrong==='sourceDigest'?mark('s'):digest,ruleTableKappa:wrong==='rules'?'rules-2':'rules-1',machineComponent:{blake3:mark('component')}};
 const bundle={wasmBase64:wasm.toString('base64'),manifest,assets},packed=text(bundle);
 const subject={type:'prism.release.subject.v1',parentRevision:src.parentRevision,publisher:'uor://uor.foundation',target:'uor://uor/containers',version:src.version,evidence:['/artifacts/standards-conformance-witness.json','/artifacts/capability-conformance-transcript.json'],sourceBlake3:digest,libraryBlake3:mark(library),bundleBlake3:mark(packed),kernelSha256:manifest.sha256,ruleTableKappa:'rules-1',modelKappa:kappa,componentBlake3:manifest.machineComponent.blake3,catalogBlake3:mark('[]'),outputsBlake3:mark(canon(outputs))};
 if(wrong==='subjectField')subject.version='other';
 return {generated:wrong!=='notGenerated',...wrong==='code'?{code:'EDIT_REFUSED',generated:false}:{},...wrong==='noBundle'?{}:{bundle},sourceBlake3:wrong==='sourceDigest'?mark('s'):digest,bundleBytes:encoder.encode(packed).length+(wrong==='size'),bundleBlake3:wrong==='digest'?mark('d'):mark(packed),kernel,outputs,reviewSubject:subject,reviewSubjectBlake3:wrong==='subjectDigest'?mark('d'):mark(canon(wrong==='subjectField'?{...subject,version:src.version}:subject)),
  parentRevision:wrong==='parent'?'parent-2':src.parentRevision,machineComponent:{blake3:wrong==='component'?mark('c'):manifest.machineComponent.blake3},functions:which,runtimeCoverage:{all:which},app:{modelKappa:kappa},
  graph:{source:'workspace',nodes:[{id:'a',kind:'model',label:'Source'},{id:'b',kind:'compiler',label:'Kernel',inputs:['a'],outputs:['/kernel/uor-kernel-bundle.json','/prism-edge-kernel.wasm','/index.html',...wrong==='graphOutput'?['/none']:[]]},{id:'c',kind:'check',label:'',inputs:['a','b']}]}};
}
const owner='uor://acme/people/kim',record='a'.repeat(80),names=['alpha','beta'];
const faults=['throw','empty','failed','code','behind','moved','rule','stopped','type','rows','owner','head','source','checkpoint','reference','digest','unready','pending','weak','found','name','instance','kernel','rejected','late'];
// Faults that reach the rules which random ones hardly ever do.
const aim=(on,...how)=>how.map(fault=>({on,fault}));
const aims={net:[...aim('list','behind'),...aim('run_testnet','moved','rule','stopped','behind','instance'),...aim('put list','rejected','head','owner'),...aim('open_revision','reference','checkpoint')],restore:[...aim('get_artifact','found','digest'),...aim('open_revision','reference','digest','checkpoint'),...aim('bundle','other')],
 save:aim('save_revision','reference','pending','weak'),inspect:aim('prism_verify_testnet','failed','type','instance','kernel','unready'),edit:[...aim('bundle','other'),...aim('edit','checkpoint','source')],handoff:[{on:'graph',nth:1,fault:'source'},{on:'none',fault:'tamper'}],build:[...aim('run_testnet','moved','name'),{on:'list',nth:1,fault:'head'}]};
// Everything that happens in one case is drawn here, before either side runs.
function world(){
 const which=Math.floor(random()*8),answer=pick([0,0,0,1,1,1,1,2]),kinds=forms(answers[answer]),steady=chance(.45),form=()=>pick(kinds[pick(Object.keys(kinds))]);
 const steps=[],plan=pick(['inspect','restore','net','edit','edit','edit','edit','save','handoff','handoff','restore','restore','net','net','net','build','inspect','compile','misc']),formNow=form(),testnet=pick(names),aimed=!steady&&chance(.5)&&aims[plan]?pick(aims[plan]):null,calm=steady||aimed;
 const apply=aimed&&['put list','open_revision'].includes(aimed.on)&&plan==='net',row=(name,i)=>({name,head:pick(['new','head-'+i,'head-'+i]),state:'Running',rejected:[],selected:{reference:'edit-1@'+record,instance:mark('instance')},availableCommands:apply?{upgrade:{revision:true},stop:{}}:pick([undefined,{upgrade:{revision:true},stop:{}},{upgrade:{revision:true},stop:{}},{start:{}}])});
 const click=(name,extra={})=>steps.push({name,form:formNow,choose:some(5,()=>random()),next:random(),raw:pick(['Value','7','']),index:pick(['0','1','2','9','x']),to:pick(['Busy','On','Done','','Nowhere']),summary:pick([' A change ','A change','A change','']),operations:pick(['[]','[{"op":"create_prism"}]','[{"op":"create_prism"}]','{}','[',' ','']),recovery:pick(['',' rec@1 ']),event:apply?aimed.on==='put list'?'stop':'upgrade':pick(['upgrade','upgrade','stop','start','provision','none']),draft:pick(['','edit-'+'c'.repeat(64)+'@'+record,'edit-'+'c'.repeat(64),'edit-1','  ','last','last','last']),net:calm||chance(.9)?testnet:pick(['','other','beta']),...extra});
 const good={operations:'[{"op":"create_prism"}]',summary:'A change'};
 if(plan!=='misc'&&plan!=='compile')click('choose');
 if(plan==='misc')for(const name of some(4,()=>pick([...Object.keys(actions),'none'])))click(name);
 if(plan==='edit'){for(const name of some(3,()=>pick(['field','destination','field','choose'])))click(name);click('preview')}
 if(['save','handoff','inspect','build'].includes(plan)&&chance(.9))click('preview');
 if(plan==='save'){click('save');if(chance(.4))click(pick(['restore','inspectTestnet','preview','save']),{draft:'last'})}
 if(plan==='handoff'){const more=calm||chance(.6)?good:{};click('handoff',{...more,recovery:''});click(chance(.9)?'handoff':'field',{...more,recovery:chance(.8)?'':'x'})}
 if(plan==='restore'){click('restore',calm?{draft:'saved'}:{});for(const name of some(2,()=>pick(['preview','inspectTestnet','reset','choose'])))click(name,{draft:pick(['last','last','','edit-1'])})}
 if(plan==='inspect')click('inspectTestnet',calm?{operations:pick(['','[]','[{"op":"create_prism"}]']),draft:''}:{draft:pick(['','','last','edit-1'])});
 if(plan==='net'||plan==='build'){if(chance(plan==='net'&&aimed?.fault==='moved'?.5:.9))click('net-refresh');for(const name of some(2,()=>pick(['commands','net-refresh'])))click(name);click(plan==='build'?'net-build':aimed?.on==='run_testnet'?'net-run':aimed&&aimed.on!=='list'?'net-apply':pick(['net-apply','net-apply','net-run']),{draft:calm?'saved':pick(['saved','edit-1',''])});if(chance(.3))click(pick(['net-run','net-refresh','commands','net-apply']),{draft:'saved'})}
 // The same edit is sent again unless the member changed something.
 if(chance(.85))for(const s of steps)Object.assign(s,{form:formNow,choose:steps[0].choose,next:steps[0].next,raw:steps[0].raw,index:steps[0].index,to:steps[0].to});
 return {plan,which,answer,steady,steps,startForm:form(),testnet,registry:{type:'prism.testnet.registry.v1',owner,instances:names.filter(()=>apply||chance(.8)).map(row),newInstanceCommands:pick([undefined,{provision:{revision:true}},{provision:{revision:true},start:{}}])},
  key:chance(calm?1:.95)?'draft-key':null,session:pick([{},{},{},{['prism.testnet.receipt.'+owner]:'old-receipt'},{['prism.testnet.cursor.'+JSON.stringify([owner,testnet])]:'cursor-1'},{['prism.testnet.receipt.'+owner]:'old-receipt',['prism.testnet.cursor.'+JSON.stringify([owner,'alpha'])]:'cursor-2'}]),
  operation:!/^setTransition/.test(formNow)&&chance(.97)?{op:'setTitle',value:'x'}:pick([{op:'setTitle',value:'x'},{op:'setTitle',value:'x'},{op:'setTransition',prism:'prism-shell',from:'Off',event:'Start',value:'On'},{op:'setTransition',prism:'prism-net',from:'Busy',event:'End',value:'Done'},{op:'setTransition',prism:'prism-net',from:'Idle',event:'Run',value:'Done'},{op:'setTransition',prism:pick(['none','prism-net']),from:pick(['None','Done']),event:pick(['Run','None']),value:'Done'}]),count:pick([1,1,2]),
  wrong:calm||chance(.45)?null:pick(wrongs),machineFault:chance(.04)?pick(['edge','host']):null,
  // One named request goes wrong, or any reply does.
  aim:aimed,tamper:aimed?.fault==='tamper',stray:chance(.08),
  faults:calm||chance(.4)?{}:Object.fromEntries(some(2,()=>[Math.floor(random()*9),pick(faults)])),mutate:calm||chance(.75)?null:{call:Math.floor(random()*7),path:[random(),random(),random()],how:pick(['drop','null','text','zero'])},
  busy:chance(.01),handoffFault:chance(.05),confirmLater:chance(.1)};
}
const typeErrors=/^(Cannot |undefined |null |Invalid URL|The (?:"|string)|Unexpected |Expected |Bad control|Invalid character|\S+ is not |.* is not (?:a function|iterable|valid JSON|defined|an object)|.*JSON)/;
async function observe(factory,w,stop=null){
 const log=[],state={},notes=[],store=new Map(Object.entries(w.session)),answer=answers[w.answer],{document,Option,ids}=smallPageCopy();
 const el=id=>ids.get(id),menu=el('workspace-target');
 for(const f of new Set([w.startForm,...w.steps.map(s=>s.form)]))if(!menu.options.some(o=>o.value===f)){const o=new Option('Form '+f,f);if(f==='defineProjection/group')o.dataset.edit='{}';menu.append(o)}
 menu.value=w.startForm;
 const seenKinds={};let calls=0,putDone=false,saved=null,registry=clone(w.registry);
 const seen=()=>sha(JSON.stringify([el('workspace-editor').view(),el('comp-output').view(),el('workspace-graph').view()])).slice(0,16);
 const reply=(content,fault)=>({structuredContent:content,...fault==='failed'?{isError:true}:{}});
 const refuse=code=>({isError:true,structuredContent:{code}});
 const compile=context=>{
  const {view,checkpoint}=context,source=(checkpoint?.resultSource??pinned);
  if(view==='graph'||view==='model')return {...answer};
  if(view==='bundle')return release(checkpoint?.operations?.length??0,w.wrong,w.which);
  if(view==='handoff')return {parentRevision:'parent-1',bundleBlake3:mark('b'),reviewSubjectBlake3:mark('r'),sourceBlake3:source,finish:{arguments:{artifactManifest:[{path:'/index.html'},{path:'/sw.js'}]}}};
  const operations=[...context.checkpoint?.operations??[],...Array.from({length:w.count-1},()=>({op:'setTitle',value:'first'})),w.operation];
  return revision(operations);
 };
 // The compiler names the source that it would build.
 const revision=operations=>{const source=release(operations.length,null,w.which).sourceBlake3,checkpoint={baseSource:pinned,resultSource:source,operations};return {sourceBlake3:source,checkpoint,checkpointBlake3:mark(canon(checkpoint))}};
 const stored=clone(revision([{op:'setTitle',value:'saved'},w.operation].slice(-w.count))),savedId=()=>'edit-'+stored.checkpointBlake3.slice(7);
 const view=(selected,name)=>({name,owner,head:selected?.head,reference:selected?.selected?.reference,instance:selected?.selected?.instance});
 const drafts=args=>{
  const current=registry.instances.find(r=>r.name===args.draftId);
  switch(args.action){
   case 'list':return clone(registry);
   case 'open_revision':return {...clone(saved&&args.reference.startsWith('edit-'+saved.checkpointBlake3.slice(7))?saved:args.reference.startsWith(savedId())?stored:{...stored,checkpointBlake3:'blake3:'+args.reference.slice(5,69)}),reference:args.reference};
   case 'get_artifact':return {found:true,contentBase64:Buffer.from(args.draftId===savedId()?canon(stored.checkpoint):'other').toString('base64'),rekorUuid:record};
   case 'save_revision':{saved=clone(lastEdit);return {...w.confirmLater?{code:'REVISION_PENDING'}:{},reference:'edit-'+args.expectedCheckpoint.slice(7)+'@'+(w.recordAs??record),stored:true,sealed:true,durable:true,sourceBlake3:lastEdit?.sourceBlake3,checkpointBlake3:args.expectedCheckpoint}}
   case 'put':{const {event}=args.operations[0];if(current)Object.assign(current,{head:'receipt-1',state:event});else registry.instances.push({name:args.draftId,head:'receipt-1',state:event,rejected:[],availableCommands:{stop:{}}});return {rekorUuid:'receipt-1'}}
   case 'run_testnet':{
    const v={...view(current,args.draftId),releaseReady:false};
    if(args.edits){
     const compiler={bundleBlake3:v.instance,sourceBlake3:pinned,parentRevision:'parent-1'},sourceBlake3=mark('built source'),bundleBlake3=mark('built'),kernel={sha256:sha('built kernel')};
     return {...v,type:'prism.testnet.workspace-build.v1',compiler,successor:{generated:true,releaseReady:false,baseSource:pinned,kernel,sourceBlake3,bundleBlake3,parentRevision:'parent-1',bundle:{manifest:{sha256:kernel.sha256,sourceBlake3}},checkpoint:{baseSource:pinned,resultSource:sourceBlake3},checkpointBlake3:mark('c'),reviewSubject:{bundleBlake3,kernelSha256:kernel.sha256}}};
    }
    return {...v,type:'prism.testnet.instance-observation.v1',head:current?.head,subject:{bundleBlake3:v.instance},startup:{nextState:'Ready'}};
   }
  }
 };
 let lastEdit=null;
 // One reply may be broken anywhere near its top.
 const mutate=(value,{path,how})=>{let x=value;for(const [i,r] of path.entries()){const keys=x&&typeof x==='object'?Object.keys(x):[];if(!keys.length)return value;const k=keys[Math.floor(r*keys.length)];if(i===path.length-1||!x[k]||typeof x[k]!=='object'||r<.3){if(how==='drop')delete x[k];else x[k]=how==='null'?null:how==='text'?'x':0;return value}x=x[k]}return value};
 const spoil=(out,fault,args)=>{
  switch(fault){
   case 'type':out.type='other';break;case 'rows':out.instances='none';break;case 'owner':out.owner='uor://other';break;case 'head':out.head='other';for(const r of Array.isArray(out.instances)?out.instances:[])r.head='other';break;
   case 'source':out.sourceBlake3=mark('other');break;case 'checkpoint':if(out.checkpoint)out.checkpoint=args.action==='open_revision'&&w.which%2?null:{...out.checkpoint,extra:1};break;case 'reference':out.reference='edit-2@'+record;break;case 'digest':out.checkpointBlake3=mark('other');out.contentBase64=Buffer.from('x').toString('base64');break;
   case 'unready':out.releaseReady=true;break;case 'pending':out.code='REVISION_PENDING';break;case 'weak':out.durable=false;break;case 'found':if(w.which%3===0)out.found=false;else if(w.which%3===1)out.rekorUuid='short';else delete out.contentBase64;break;case 'name':out.name='other';break;case 'instance':out.instance=mark('other');break;
   case 'kernel':if(out.subject)out.subject.kernelSha256=sha('other');break;case 'rejected':for(const r of Array.isArray(out.instances)?out.instances:[])r.rejected=['receipt-1'];break;
  }
  return out;
 };
 const world={document,Option,config:ui.configuration,state,uorBlake3Hex:x=>hash(x),uorSha256Hex:async x=>sha(x),pushNotification:(...a)=>notes.push(a),
  sessionStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>{store.set(k,String(v));log.push(['store',k,v])},removeItem:k=>{store.delete(k);log.push(['forget',k])}},
  deriveDraftKey:async()=>w.key,
  WebAssembly:{validate:bytes=>bytes?.length>0&&w.wrong!=='invalid',compile:async bytes=>({bytes}),instantiate:async(module,imports)=>{
   if(w.machineFault==='host')imports.uor_host.anything();
   const machines=[[2,{'0,0':1,'1,1':0}],[3,{'0,0':1,'1,1':2}]];
   return {exports:{workspace_transition:(s,e)=>{const i=s>>8,to=machines[i]?.[1][(s&255)+','+e];if(w.machineFault==='edge'&&i===1)return 256;return to===undefined?-1:256*i+to}}};
  }},
  checkedGraphOperations:async o=>{log.push(['checked',clone(o)]);if(w.handoffFault&&w.which<3)throw Error('INVALID_FORM')},checkPrivatePlan:(p,plan,summary,o)=>{log.push(['plan',sha(JSON.stringify([p.result,p.form,p.edits,plan,summary,o]))])},resumePins:(text,plan)=>{log.push(['pins',text,sha(JSON.stringify(plan))]);return text?['rec']:[]},
  saveHandoff:async(p,plan,summary,operations,status,recovery)=>{log.push(['handoff',sha(JSON.stringify([p.form,plan,p.handoff,p.contracts])),summary,clone(operations),status.attributes.id,recovery]);if(w.handoffFault)throw Error('Upload stopped');return {id:'draft-1',count:7}},
  mcpCall:async(method,call,options)=>{
   const n=calls++,wait=w.gate,{name,arguments:args}=clone(call),kind=args.action==='rebuild_workspace'?args.context.view:args.action??name,named=kind==='list'&&putDone?'put list':kind,times=seenKinds[named]=(seenKinds[named]??0)+1,fault=w.aim?.on===named&&times>(w.aim.nth??0)?w.aim.fault:w.faults[n];if(kind==='put')putDone=true;log.push([method,call.name,sha(canon(call)),canon(call).slice(0,160),options,seen()]);
   if(fault==='throw')throw Error('offline');if(fault==='empty')return w.which%2?null:{};if(fault==='code')return refuse('INVALID_FORM');if(fault==='behind')return refuse('TESTNET_INDEX_BEHIND');if(fault==='moved')return refuse('TESTNET_HEAD_CHANGED');if(fault==='rule')return refuse('TESTNET_RUN_RULE_FAILED');if(fault==='stopped')return refuse('TESTNET_NOT_RUNNING');if(fault==='pending'&&args.action==='save_revision'){return {isError:true,structuredContent:{code:'REVISION_PENDING',reference:'edit-'+args.expectedCheckpoint.slice(7)+'@'+record}}}
   if(wait)await wait;
   let out;
   if(name==='prism_compile'){out=compile(args.context);if(fault==='other'&&kind==='bundle')out=release(9,null,w.which);if(args.context.view==='edit')lastEdit=clone(out)}
   else if(name==='prism_verify_testnet')out={type:'prism.testnet.instance-observation.v1',instance:args.instance,releaseReady:false,subject:{kernelSha256:args.revision.kernelSha256},graph:{plantedDefectsCaught:4,plantedDefectsTotal:5}};
   else out=drafts(args);
   if(out){spoil(out,fault,args);if(w.mutate?.call===n)out=mutate(clone(out),w.mutate)}
   return reply(out,fault);
  }};
 const console_=factory(...stubs.map(name=>world[name])),results=[];
 if(w.busy)console_.editor.busy=true;
 if(w.plan==='compile'){
  let out;try{out=await console_.compileLiveBundlesInPrism()}catch(error){out='refused '+(typeErrors.test(error.message)?'type':error.message)}
  results.push([out,state,seen()]);
 }
 for(const [n,s] of w.steps.entries()){
  if(w.turn?.before===n){if(w.turn.to==='owner')registry.owner='uor://acme/people/lee';else for(const row of registry.instances)row.head='head-9'}
  if(s.over){
   // The answer for one form arrives after the member chose another.
   let free;w.gate=new Promise(go=>{free=go});
   const first=console_.editWorkspace('choose',s.form),failed=[];first.catch(error=>failed.push(error.message));
   await new Promise(go=>setTimeout(go));w.gate=null;
   await console_.editWorkspace('choose',s.over);const between=seen();free();await first;await new Promise(go=>setTimeout(go));
   results.push(['late',s.form,seen()===between,seen(),failed,log.length]);continue;
  }
  if(s.direct){results.push([await console_.draftRequest(s.direct).catch(error=>error.message),log.length]);continue}
  // What the member picked in the page before this click.
  const field=el('workspace-field'),next=el('workspace-next-state');
  if(field.multiple)field.options.forEach((o,i)=>{o.selected=s.choose.some(r=>Math.floor(r*field.options.length)===i)});else if(field.options.length&&s.choose.length)field.selectedIndex=Math.floor(s.choose[0]*field.options.length);
  const free=next.options.filter(o=>!o.disabled);if(free.length&&s.name!=='choose')next.value=free[Math.floor(s.next*free.length)].value;
  const machine=console_.editor.machine,index=machine&&s.index!=='x'?String(Number(s.index)%Math.max(1,machine.uml.transitions.length)):s.index;
  el('workspace-net-name').value=s.net;const events=el('workspace-net-event').options.find(o=>o.value===s.event);if(events&&!events.disabled)el('workspace-net-event').value=s.event;
  const draft=s.draft==='last'?el('workspace-draft').value:s.draft==='saved'?savedId()+(w.which%2?'@'+record:''):typeof s.draft==='object'?savedId().replace(...s.draft.change)+s.draft.end:s.draft;
  if(w.tamper&&console_.editor.review)console_.editor.review.plan.parentRevision='other';
  let out='done';try{out=await console_.editWorkspace(s.name,s.form,s.raw,draft,index,s.summary,s.operations,w.stray?s.to:next.value||s.to,s.recovery,s.event)??'done'}catch(error){out='refused '+(typeErrors.test(error.message)?'type':error.message)}
  const status=el('workspace-status').textContent,loose=typeErrors.test(status);if(loose)el('workspace-status').textContent='type';
  const e=console_.editor;
  results.push([s.name,out,loose?'type':status,seen(),sha(JSON.stringify([e.base,e.preview,e.prior,e.fields,e.selection,e.service,e.machine,e.contract,e.reference,e.review,e.testnetRegistry,Boolean(e.composition),Boolean(e.updateCommands),e.busy])).slice(0,16),log.length]);
  if(stop===results.length||stop===null&&(loose||out==='refused type'))return {results,log,notes,store:[...store].sort(),stopped:results.length};
 }
 return {results,log,notes,store:[...store].sort(),calls};
}
function smallPageCopy(){return smallPage(small.document,'prism-viewport-compiler')}
// Keep the menu short, since every case builds a page.
const small={document:clone(ui.document)};
(function visit(nodes){for(const n of nodes??[])if(typeof n==='object'){if(n.attributes?.id==='workspace-target'){n.children=[...n.children.slice(0,2),{element:'optgroup',attributes:{label:'Kept','data-interface':'kept'},children:[]}]}else visit(n.children)}})(small.document);

// Named orders of clicks that a random session hardly ever reaches.
const digits=/[0-9a-f]{64}$/;
const orders=[
 {wrong:'binaryEntry',steps:['choose','preview']},
 {steps:['restore','choose','preview','save'],draft:'saved'},
 ...['owner','head'].flatMap(to=>[{turn:{before:3,to},steps:['choose','preview','net-refresh','net-build']},{turn:{before:1,to},steps:['net-refresh','net-apply']}]),
 ...[[/^edit-/,'edix-',''],[digits,d=>d.toUpperCase(),''],[digits,d=>d.slice(1),''],['','','@short'],['','','@'+record+'@x'],['','','@']].map(([from,to,end])=>({steps:['restore'],draft:{change:[from,to],end}})),
 ...['short',record+'@x'].map(recordAs=>({recordAs,steps:['choose','preview','save']})),
 {steps:[{direct:{name:'prism_workspace_draft',arguments:{action:'list'}}}]}
];
// Two IDs of the right length with one other character, at the end and first.
if(policy)orders.push(...[d=>d.slice(1)+'x',d=>'x'+d.slice(1)].map(to=>({steps:['restore'],draft:{change:[digits,to],end:''}})));
// An answer that comes too late, for each kind of form that waits for one. An odd
// number of orders lets every part see each of them.
if(choices){
 const {targets}=JSON.parse(prior.assets[sourcePath].bodyText).graph.authoring.composition;
 orders.push(...['factorRecord','interface/'+Object.keys(targets)[0],'derive/size','defineContract/text','applyContract','setProjection/'+services[0]].map(form=>({steps:[{over:'setTitle',form}]})));
 assert.equal(orders.length%2,1);
}
function ordered(i){
 seed=1e6+i;const w=world(),{steps,draft,...rest}=orders[i%orders.length],form='setTitle',first=w.steps[0]??{form,choose:[],next:0,raw:'Value',index:'0',to:'',summary:'',operations:'[]',recovery:'',event:'stop'};
 const registry={...w.registry,instances:[{name:'alpha',head:'head-1',state:'Running',rejected:[],selected:{reference:'edit-1@'+record,instance:mark('instance')},availableCommands:{stop:{}}}]};
 return {...w,plan:'ordered',registry,wrong:null,machineFault:null,faults:{},mutate:null,aim:null,tamper:false,stray:false,busy:false,handoffFault:false,confirmLater:false,key:'draft-key',session:{},operation:{op:'setTitle',value:'x'},startForm:form,...rest,
  steps:steps.map(step=>step.direct||step.over?step:{...first,name:step,form,raw:'Value',net:'alpha',event:'stop',draft:step==='restore'?draft:''})};
}
async function runPart(){
 const worlds=[],expected=[],kinds={},outcomes={};let reworded=0,shown=0;
 for(let i=part;i<total+(flows?orders.length*4:0);i+=parts){
  seed=i;const w=i<total?world():ordered(i-total),old=await observe(before,w),want=JSON.stringify(old),got=await observe(after,w),text=JSON.stringify(got);
  // The old code could fail on a broken reply with an error of the language.
  // The new code may name the reason there. It must stop at the same click,
  // after the same requests, and what follows is not compared.
  let same=text===want;
  if(!same&&old.stopped){
   const last=old.stopped-1,b=await observe(after,w,old.stopped),plain=o=>JSON.stringify([o.results.slice(0,last),o.log,o.notes,o.store]);
   assert.ok(!/· Stable unchanged$|^Built on|^Ran |^Saved|^Review the/.test(b.results[last][2]),'case '+i);
   if(plain(old)===plain(b)){reworded++;if(process.env.WORDS)console.error('WORDS',JSON.stringify([w.steps[last]?.name,w.steps[last]?.form,old.results[last][1],old.results[last][2],b.results[last][1],b.results[last][2]]));continue}
  }
  if(!same&&process.env.SHOW){
   console.error('CASE',i,w.plan,JSON.stringify([w.steps,w.faults,w.mutate,w.wrong]).slice(0,600));
   for(const k of Object.keys(old))for(let q=0;q<Math.max(old[k].length??1,got[k]?.length??1);q++)if(JSON.stringify(old[k][q])!==JSON.stringify(got[k]?.[q])){console.error(k,q,'\n OLD',JSON.stringify(old[k][q])?.slice(0,420),'\n NEW',JSON.stringify(got[k]?.[q])?.slice(0,420));break}
   if(++shown>5)process.exit(1);continue;
  }
  if(!same)for(const k of Object.keys(old))assert.deepEqual(got[k],old[k],'case '+i+' '+w.plan+' '+k);
  worlds.push(w);expected.push(want);kinds[w.plan]=(kinds[w.plan]??0)+1;
  for(const r of old.results){const name=w.plan==='compile'?'compile: '+(typeof r[0]==='string'?r[0]:'done'):r[0]+': '+(r[1]==='done'?r[2]:r[1]);const key=name.replace(/[a-f0-9]{16,}/g,'*').replace(/edit-\S+/g,'edit-*');outcomes[key]=(outcomes[key]??0)+1}
 }
 // Change each rule and value. Some case must give another result.
 const leaves=[];(function walk(x,path){if(x&&typeof x==='object')for(const k of Object.keys(x))walk(x[k],[...path,k]);else leaves.push(path)})(model,[]);
 const changes=leaves.filter(p=>p[0]!=='type').flatMap(path=>{
  const text=path.join('.'),value=path.reduce((v,k)=>v[k],model),m=clone(model),owner=path.slice(0,-1).reduce((x,k)=>x[k],m),key=path.at(-1);
  const rule=path[0]==='steps'&&path[2]!=='0'||['models','inputs','layouts','fits','ready','later'].includes(path[0])||path.at(-2)==='when';
  // A row that returns nothing only ends its flow, so let it go on.
  if(path.at(-1)==='return'&&value==='')delete owner.return;
  else if(!rule)owner[key]=typeof value==='number'?value+1:typeof value==='boolean'?!value:path[0]==='reports'&&value[0]==='='?'="other"':path[0]==='reports'?'none':value+'x';
  else if(path[0]==='steps')owner.splice(Number(key),1,'!present none');
  else owner[key]=value.startsWith('!')?value.slice(1):'!'+value;
  return [[text+(rule?' '+value:''),m,'.'+text]];
 });
 // Note which fields each case reads. Only those cases can notice a change.
 const reads=worlds.map(()=>new Set());let reading=null;
 const watched=(value,path)=>value&&typeof value==='object'?new Proxy(value,{get(target,key){if(typeof key==='string'&&Object.hasOwn(target,key)&&key!=='length'){const next=path+'.'+key;reading.add(next);return watched(target[key],next)}return target[key]}}):value;
 globalThis.watchedRules=watched(model,'');
 const recorder=make(sources[1].replace(inline,()=>'globalThis.watchedRules'));
 for(const [k,w] of worlds.entries()){reading=reads[k];const got=JSON.stringify(await observe(recorder,w));assert.equal(got,expected[k])}
 const silent=[];let decide=0;
 for(const [i,[name,m,path]] of changes.entries()){
  if(i%parts!==part)continue;
  const other=ruled(m);let found=false;
  for(const [k,w] of worlds.entries()){if(!reads[k].has(path))continue;let got;try{got=JSON.stringify(await observe(other,w))}catch{got=null}if(got!==expected[k]){found=true;break}}
  if(found)decide++;else silent.push(name);
 }
 return {cases:worlds.length+reworded,reworded,kinds,outcomes,decide,silent};
}
if(part!==null){console.log(JSON.stringify(await runPart()));process.exit()}
const files=at('--from')?.split(',').map(f=>fs.readFileSync(f,'utf8'))??await Promise.all(Array.from({length:parts},(_,i)=>promisify(execFile)(process.execPath,[...process.execArgv,...process.argv.slice(1).filter(a=>a!=='--update'),'--part',String(i)],{maxBuffer:1e8}).then(r=>r.stdout)));
const done=files.map(f=>JSON.parse(f)),sum=key=>done.reduce((all,d)=>{for(const [k,n] of Object.entries(d[key]))all[k]=(all[k]??0)+n;return all},{}),sorted=o=>Object.fromEntries(Object.entries(o).sort());
assert.equal(done.length,parts);assert.equal(done.reduce((n,d)=>n+d.cases,0),total+(flows?orders.length*4:0),'A part is missing');
const silent=done.flatMap(d=>d.silent).sort();
let built=null;
if(!early){
 const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText),{assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture'),run=await boot(host,wasmBytes,assets);
 // Preview one real transition edit. Both consoles read the compiler's own
 // answers and run the generated kernel to check the edit.
 const known=new Map(),machine=ui.builtInPrisms.find(m=>m.facets.uml.transitions.length>1&&m.facets.uml.states.length>1),{uml}=machine.facets,form='setTransition/'+machine.prism,to=uml.states.find(s=>s!==uml.transitions[0].to);
 const mcpCall=async(method,{arguments:args})=>{const key=canon(args);if(!known.has(key))known.set(key,await run(args));return clone(known.get(key))};
 const seen=[];
 for(const factory of [before,after]){
  const {document,Option,ids}=smallPageCopy(),el=id=>ids.get(id),state={},menu=el('workspace-target');menu.append(new Option('Machine',form));menu.value=form;
  const world={document,Option,config:ui.configuration,state,sessionStorage:{},WebAssembly,mcpCall,deriveDraftKey:async()=>null,pushNotification(){},uorBlake3Hex:x=>hash(x),uorSha256Hex:async x=>sha(x)},page=factory(...stubs.map(name=>world[name]));
  await page.editWorkspace('choose',form);el('workspace-next-state').value=to;
  await page.editWorkspace('preview',form,'','','0','','[]',to,'','');
  const status=el('workspace-status').textContent;assert.match(status,/^Previewed · [0-9a-f]{16} · Stable unchanged$/);
  seen.push({status,change:el('workspace-change').textContent,page:sha(JSON.stringify([el('workspace-editor').view(),el('comp-output').view(),el('workspace-graph').view()]))});
 }
 assert.deepEqual(seen[1],seen[0]);
 // The compiler refuses every other rule set.
 const refusedModels={};
 for(const [name,change] of Object.entries({'no check of the generated kernel':m=>{m.steps.kernel=['x','is valid true']},'a public draft':m=>{m.registry.put.visibility='public'},'another publisher':m=>{m.reports.subject.publisher='="uor://other"'},'another message':m=>{m.texts.idle+=' '},'one more field':m=>{m.extra=true},...flows?{'a save without the check of its receipt':m=>{m.flows.save=m.flows.save.filter(row=>row.check!=='durable')},'a request before the draft key':m=>{m.flows.draft[1]={do:m.flows.draft[1].do,as:'reply'}},'an edit that keeps an old review':m=>{m.flows.failed.shift()}}:{}})){
  const source=JSON.parse(image.assets[sourcePath].bodyText);change(source.runtime.workspaceEditor);
  const r=await (await boot(host,wasmBytes,new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(source))})))({action:'rebuild_workspace',context:{view:'bundle'}});
  assert.equal(r.structuredContent.code,'BAD_CONTROLLER_PROJECTION',name);refusedModels[name]=r.structuredContent.code;
 }
 // Every function of the group, for the independent review.
 const row=runtimeReview(image).callbacks.modules.flatMap(m=>m.rows).find(r=>r.entry==='rebuildWorkspace'),text=app(image),[from,to_]=cut(text),lines=text.split('\n');
 assert.equal(row.classification.category,'model-target');
 const functions=body(text).filter(n=>n.start>=from&&n.end<=to_&&n.type==='FunctionDeclaration').map(n=>({name:n.id.name,bytes:Buffer.byteLength(text.slice(n.start,n.end)),sha256:sha(text.slice(n.start,n.end)),callbacks:row.callbacks.filter(c=>{const at=lines.slice(0,c.line-1).reduce((k,l)=>k+l.length+1,0)+c.column;return at>=n.start&&at<n.end}).length}));
 assert.equal(functions.reduce((n,f)=>n+f.callbacks,0),row.callbacks.length);
 const libraryPath='/artifacts/prism-runtime-library.json';let guarded=0;
 for(const n of body(text).filter(n=>n.start>=from&&n.end<=to_&&n.type==='FunctionDeclaration')){
  const head=text.slice(n.start,n.body.start+1),lib=JSON.parse(image.assets[libraryPath].bodyText),i=lib.drivers.controller.findIndex(p=>typeof p==='string'&&p.includes(head));
  lib.drivers.controller[i]=lib.drivers.controller[i].replace(head,()=>head+'void 7;');
  assert.throws(()=>runtimeReview({...image,assets:{...image.assets,'/manager-app.js':{...image.assets['/manager-app.js'],bodyText:text.replace(head,()=>head+'void 7;')},[libraryPath]:{...image.assets[libraryPath],bodyText:JSON.stringify(lib)}}}),/Changed editor helper/,n.id.name);guarded++;
 }
 built={bytes:imageRaw.length,change:imageRaw.length-priorRaw.length,realPreview:seen[1],refusedModels,callbacks:{before:flows?runtimeReview(prior).callbacks.modules.flatMap(m=>m.rows).find(r=>r.entry==='rebuildWorkspace').callbacks.length:61,after:row.callbacks.length},functions,changedFunctionsRefused:guarded};
}
const report={type:'prism.workspace-editor.comparison.v1',before:sha(priorRaw),after:early?null:sha(imageRaw),cases:total,reworded:done.reduce((n,d)=>n+d.reworded,0),kinds:sorted(sum('kinds')),outcomes:sorted(sum('outcomes')),rules:{decide:done.reduce((n,d)=>n+d.decide,0),silent},...built};
if(!process.env.CASES)assert.deepEqual(silent,[]);
const evidence='../../docs/evidence/'+(integrated?'proposal-editor':joint?'reader-signing-editor':transaction?'transaction-editor':choices?'editor-choices':setup?'setup-flows-editor':signing?'signing-flows-editor':policy?'editor-policy':flows?'editor-flows':'workspace-editor')+'.json';
if(process.argv.includes('--update'))fs.writeFileSync(evidence,JSON.stringify(report,null,1)+'\n');else if(!early&&!process.env.CASES)assert.deepEqual(report,JSON.parse(fs.readFileSync(evidence)));
console.log(JSON.stringify(report,null,1));
