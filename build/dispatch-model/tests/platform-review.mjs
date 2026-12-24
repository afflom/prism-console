// Independent review of the proposal and Studio views. Runs the served
// functions of both images on random queues, schemas and operation lists, and
// compares the whole page, requests, bindings, state and errors. Then it
// changes every value of the model to see which ones decide.
//   node tests/platform-review.mjs [sessions] [--rules] [part/of] [before.json after.json]
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
const args=process.argv.slice(2),N=Number(args.find(a=>/^\d+$/.test(a))??9000),[part,of]=(args.find(a=>/^\d+\/\d+$/.test(a))??'0/1').split('/').map(Number),files=args.filter(a=>a.endsWith('.json'));
const [before,after]=files.length===2?files:['build/issuer-browser-checks.json','build/platform-view.json'];
const clone=structuredClone,read=file=>JSON.parse(readFileSync(file)),old=read(before),next=read(after),configOf=b=>JSON.parse(b.assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]);
const operations=['loadPlatformData','loadSchemaStudio','renderStudioFields'];
const given=['state','document','gql','bindRow','queueControls','refreshScmDrafts','config'];
const skip=['cfgEl','endpoint','workspaceGuards','releaseChecks','handoffIdentity','privateHeader','privateUpload','recoveredPrivatePart','committedPrivatePart','confirmedBytes','confirmedHeader','accounts'];
function load(bundle){
 const text=bundle.assets['/manager-app.js'].bodyText,all=new Map();
 for(const n of parse(text,{ecmaVersion:'latest',sourceType:'module'}).body){const d=n.declaration??n;for(const name of d.id?[d.id.name]:(d.declarations??[]).map(x=>x.id.name))all.set(name,d)}
 const picked=new Map(),queue=[...operations],seen=new Set([...given,...skip]);
 for(const name of queue){if(seen.has(name)||!all.has(name))continue;seen.add(name);const n=all.get(name),code=text.slice(n.start,n.end);picked.set(n.start,code);
  for(const id of code.match(/[A-Za-z_$][\w$]*/g))if(all.has(id)&&!seen.has(id)&&/Function|Variable/.test(all.get(id).type))queue.push(id)}
 return new Function(...given,[...picked].sort((a,b)=>a[0]-b[0]).map(p=>p[1]).join('\n')+'\nreturn {'+operations+',shown:()=>renderedProposals};');
}
class Element{
 constructor(tag){this.tag=tag;this.attributes={};this.nodes=[];this.rows=[];this.current=''}
 setAttribute(k,v){this.attributes[k]=String(v)} append(...x){this.nodes.push(...x)} replaceChildren(...x){this.nodes=x}
 get textContent(){return this.nodes.map(n=>n instanceof Element?n.textContent:n).join('')} set textContent(v){this.nodes=v==null||v===''?[]:[String(v)]}
 get options(){return this.nodes} get selectedIndex(){return this.nodes.findIndex(n=>n.value===this.value)}
 get value(){return this.current} set value(v){this.current=this.menu&&!this.nodes.some(n=>n.value===String(v))?'':String(v)}
}
for(const [k,a] of [['className','class'],['type','type']])Object.defineProperty(Element.prototype,k,{set(v){this.attributes[a]=String(v)},get(){return this.attributes[a]??''}});
const show=n=>n instanceof Element?[n.tag,Object.fromEntries(Object.entries(n.attributes).sort()),n.nodes.map(show),n.value,n.disabled??false,n.rows]:n;
const plain=x=>JSON.parse(JSON.stringify(x,(k,v)=>v===undefined?'undefined':typeof v==='function'?'function':v instanceof Element?show(v):v)??'null');

let seed=1;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n)},one=a=>a[rnd(a.length)],often=(x,...rest)=>rnd(4)?x:one(rest),some=(n,f)=>Array.from({length:rnd(n+1)},f);
const pick=o=>Object.fromEntries(Object.entries(o).filter(()=>rnd(4)).map(([k,f])=>[k,f()]));
const good=()=>({...proposal(),candidateUuid:'u9',status:one(['ready_to_sign','approved_ready_to_promote']),admission:{eligible:true,admissible:true,contradictions:one([[],[],['c']])},expectedRevision:one(['r1','r1','r2']),blockers:[],approvals:one([[],[{approverUri:'uor://a'}]])});
const proposal=()=>pick({targetVersion:()=>one(['1.2.0','{x}']),status:()=>one(['ready_to_sign','approved_ready_to_promote','promoted','blocked','rejected','ready_to_sign','approved_ready_to_promote']),candidateUuid:()=>one(['u1','u2','u3']),admission:()=>one([{scaleInvariant:false,antiPatternHits:2},{antiPatternHits:0},{admissible:true},{admissible:false},null]),stagedArtifacts:()=>one([[],[{path:'/a'}],'x']),operationsCount:()=>one([0,3,null]),operations:()=>one([[{op:'x'}],[],'y']),expectedRevision:()=>one(['r1','r1','r1234567890123','r2','']),candidateRevision:()=>'c1',proposerUri:()=>one(['uor://ann','']),summary:()=>one(['Sum','']),releaseKappa:()=>'k1',logIndex:()=>one([5,0]),rekorLogIndex:()=>7,approvals:()=>one([[],[{approverUri:'uor://a'}],[{approverUri:'uor://a'},{approverUri:'uor://b'}],[{approverUri:'uor://a'},{approverUri:'uor://a'}]]),decision:()=>one([{promotable:true,count:2},{promotable:false,blocked:true},{}]),signingDecision:()=>one([{promotable:true},{blocked:true}]),blockers:()=>one([[],['b']]),promotable:()=>one([true,false]),blocked:()=>one([true,false])});
const deep=(d=0)=>one([()=>'text',()=>rnd(9),()=>true,()=>false,()=>null,()=>'',...d<3?[()=>some(3,()=>deep(d+1)),()=>Object.fromEntries(some(4,()=>one(['id','summary','a','__proto__x','constructor','op'])).map(k=>[k,deep(d+1)])),()=>({})]:[]])();
const vocabulary=()=>one([null,undefined,some(5,()=>one([{op:one(['upsert_adr','create_prism','other','']),required:one([['payload','name'],['id'],[],null,undefined])},null,{op:5}]))]);
function plan(n){
 seed=n*7919+13;const operation=operations[n%3],ops=one([[],some(4,()=>({op:one(['upsert_adr','x',undefined]),...pick({payload:()=>one([deep(),{id:'i',summary:'s',nested:{id:1,list:[1,{a:null}]}}]),id:()=>deep(),name:()=>'n',extra:()=>deep(2)})})),{}]);
 return {operation,config:rnd(4)?null:{initial:one(['first','upsert_adr','missing']),style:one(['compact','full'])},state:{lastWorkspace:one([null,{version:'0.1',revision:'r1'}]),lastProposals:[],lastSchema:one([null,{operationVocabulary:[{op:'x',required:['payload','name','id']},{op:'upsert_adr',required:['payload']}]}]),_studioIdx:one([undefined,0,1,9]),sessionLocked:one([true,false])},
  reply:{workspace:one([null,undefined,{version:'2.0',revision:one(['r1234567890123','r1','r1','',undefined])}]),releaseProposals:one([undefined,'x',some(5,proposal),some(5,good),some(5,good)]),signingDecisionContext:one([undefined,{}]),consoleSchema:one([null,{operationVocabulary:vocabulary(),mandatoryFacets:one([undefined,['a','b']])},{operationVocabulary:[{op:'upsert_adr',required:['payload','id']},{op:'other'}]}])},
  queue:one([{},{},{'scm-validity-filter':'all'},{'scm-validity-filter':'all','scm-sort':'newest'},{'scm-search':'sum'}]),stale:rnd(6)===0,fail:rnd(9)===0,absent:one([[],[],[],['scm-rev-pill'],['scm-proposals-list'],['studio-op-select'],['studio-schema-hint'],['studio-schema-fields'],['studio-payload-input']]),menu:one([[],[],['kept','upsert_adr']]),input:one(['','  ','not json','5',JSON.stringify(ops),JSON.stringify(ops),JSON.stringify(ops),JSON.stringify([{op:'upsert_adr',payload:{id:'a',summary:'b',more:{id:'c'}}},{op:'x'}])]),index:one([undefined,0,1,2,-3,'1','x'])};
}
async function play(make,base,p){
 const log=[],say=(...x)=>log.push(plain(x)),state=clone(p.state),nodes=new Map(),el=id=>{if(p.absent.includes(id))return null;if(!nodes.has(id)){const e=new Element('#'+id);if(id==='studio-op-select'){e.menu=true;for(const v of p.menu){const o=new Element('option');o.value=v;e.append(o)}e.value='upsert_adr'}if(id==='studio-payload-input')e.value=p.input;nodes.set(id,e)}return nodes.get(id)};
 const config=clone(base);if(p.config){config.studio.select.initial=p.config.initial;config.studio.fields.style=p.config.style}
 el('studio-op-select');el('studio-payload-input');
 for(const [id,value] of Object.entries(p.queue))if(el(id))el(id).value=value;
 let first=true;const world={state,config,document:{getElementById:el,createElement:t=>new Element(t)},gql:async(...x)=>{say('gql',...x);const again=p.stale&&first;first=false;if(again)await run.loadPlatformData();if(p.fail)throw Error('Refused {x}');return clone(p.reply)},
  bindRow:(e,action,row)=>{e.rows.push(plain([action,row]));if(row.parse)for(const [raw,value] of [['true',true],['x',false],['5',1],['z',2],['null',null],['[1]',[2]],['{"a":"b"}',{a:1}],['t','s']]){let r;try{r=row.parse(raw,value)}catch(e){r=e.message}e.rows.push(plain(r))}},queueControls:e=>say('controls',e.nodes.length),refreshScmDrafts:async()=>{say('drafts');if(p.fail)throw Error('x')}};
 const run=make(...given.map(k=>world[k]));let result;
 try{result=['done',p.operation==='renderStudioFields'?run.renderStudioFields(p.index):await run[p.operation]()]}catch(e){result=['failed',e.constructor===Error?e.message:e.constructor.name+' '+e.message.slice(0,60)]}
 await new Promise(r=>setImmediate(r));
 return JSON.stringify([plain(result),log,[...nodes].sort((a,b)=>a[0]<b[0]?-1:1).map(([id,n])=>[id,show(n)]).filter(([,n])=>JSON.stringify(n.slice(1))!=='[{},[],"",false,[]]'),plain(state),plain(run.shown())]);
}
const first=load(old),second=load(next),was=configOf(old),is=configOf(next),{platform,...rest}=is.display;
assert.ok(platform);
let different=0,sessions=0;const ends={};
for(let n=part;n<N;n+=of){
 sessions++;const p=plan(n),x=await play(first,was,p),y=await play(second,is,p),r=JSON.parse(x)[0],k=p.operation+' '+(r[0]==='done'?'done':r[1]);ends[k]=(ends[k]??0)+1;
 if(x!==y&&different++<4){let i=0;while(x[i]===y[i])i++;console.log('session',n,p.operation,'\n old',x.slice(Math.max(0,i-160),i+260),'\n new',y.slice(Math.max(0,i-160),i+260))}
}
console.log({sessions,different});
if(!args.includes('--rules')){
 // The release review refuses a changed function, and rules that differ
 // between the source, the published model and the page.
 const {verifyPlatformView}=await import('../verifier/platform-view.mjs');
 const source=JSON.parse(next.assets['/artifacts/prism-workspace-source.json'].bodyText),text=next.assets['/manager-app.js'].bodyText,ui='/artifacts/console-ui-model.json',tree=x=>parse(x,{ecmaVersion:'latest',sourceType:'module'});
 verifyPlatformView(next,source,tree(text),text);let refused=0;
 const refuse=(b,s,t)=>{assert.throws(()=>verifyPlatformView(b,s,tree(t),t),assert.AssertionError);refused++};
 for(const name of operations){const at=text.indexOf('function '+name+'('),i=text.indexOf('{',text.indexOf(')',at))+1;refuse(next,source,text.slice(0,i)+';'+text.slice(i))}
 const other=clone(source);other.models[ui].configuration.display.platform.queue.promote='present decision';refuse(next,other,text);
 const lone=clone(source);delete lone.models[ui].configuration.display.platform;refuse(next,lone,text);
 const served=clone(next);served.assets[ui].bodyText=served.assets[ui].bodyText.replace('is decision.promotable true','present decision');refuse(served,source,text);
 const page=clone(next);page.assets['/index.html'].bodyText=page.assets['/index.html'].bodyText.replace('is decision.promotable true','present decision');refuse(page,source,text);
 console.log(ends,refused,'altered functions and rules refused');process.exit(different?1:0)
}
const edits=[];(function visit(x,path){
 if(Array.isArray(x)&&path.at(-1)==='allowed'){x.forEach((v,i)=>edits.push([[...path,i].join('.')+' '+v,m=>path.reduce((o,k)=>o[k],m).splice(i,1,'!present nothing')]));return}
 if(x&&typeof x==='object')return Object.entries(x).forEach(([k,v])=>visit(v,[...path,k]));
 if(path.at(-1)==='id')return;
 edits.push([path.join('.')+' = '+x,m=>{const into=path.slice(0,-1).reduce((o,k)=>o[k],m),k=path.at(-1);into[k]=k==='when'||k==='promote'?'!present nothing':'~'+x}]);
})(platform,[]);
const silent=[];let tried=0;const base=[];
for(const [k,[label,edit]] of edits.entries()){
 if(k%of!==part)continue;tried++;const m=clone(is);edit(m.display.platform);let seen=false;
 for(let n=0;n<Math.min(N,3000)&&!seen;n++){const p=plan(n);base[n]??=await play(second,is,p);let y;try{y=await play(second,m,p)}catch(e){y=e.message}seen=y!==base[n]}
 if(!seen)silent.push(label);
}
console.log(tried,'changes to the model,',silent.length,'never seen:',silent);
