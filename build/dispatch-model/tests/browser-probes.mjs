// Compare the in-page self-test before and after its rules moved into the
// model. Runs the served functions of both images on random replies, pages and
// models, and compares requests, page, storage, state, result and errors. Then
// it changes every value of the model to see which ones decide.
//   node tests/browser-probes.mjs [sessions] [--rules] [part/of] [before.json after.json]
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {reviewBrowserProbes} from '../verifier/browser-probes.mjs';
const args=process.argv.slice(2),N=Number(args.find(a=>/^\d+$/.test(a))??6000),[part,of]=(args.find(a=>/^\d+\/\d+$/.test(a))??'0/1').split('/').map(Number),files=args.filter(a=>a.endsWith('.json'));
const [before,after]=files.length===2?files:['build/combined-response.json','build/browser-probes.json'];
const clone=structuredClone,read=file=>JSON.parse(readFileSync(file)),old=read(before),next=read(after),ui='/artifacts/console-ui-model.json';
const configOf=b=>JSON.parse(b.assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]),config=configOf(old),full=JSON.parse(old.assets[ui].bodyText);
// The independent report reviewer must still reject a changed UI even when
// the caller repeats the original model digest in all three inputs.
assert.throws(()=>reviewBrowserProbes({...full,userJourneys:[]},
 {modelKappa:full.modelKappa},{ui:full.modelKappa}),{name:'AssertionError',expected:full.modelKappa});
// Only what the self-test reads.
const model=Object.fromEntries(['userJourneys','builtInPrisms','elementBindings','browserMeasurements','controlPlaneSpecVersion','modelKappa'].map(k=>[k,full[k]]));
const {browserProbes}=JSON.parse(next.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
const operations=['browserSamples','evaluateBrowserProbe','applyIntentFaults','runInPrismTestnet'];
const given=['fetch','gql','state','config','document','localStorage','crypto','navigator','getComputedStyle','globalThis','compileLiveBundlesInPrism','workspaceRequest','runCrossOsUserInteropCheck','openBrowserUri','loadSchemaStudio','extractStreamEntities','pushNotification','observeJourney','evaluateDiagnostic','releaseDigest','installedInteractions','rowControls','cfgEl'];
// Once the run is a flow in the model, the shared interpreter plays it. It can
// reach most of the page, so follow only the names that the self-test needs.
const player=['deskRun','deskPut','deskWays','deskValue','deskAct','setupValue','setupAct','probeValue','probeAct','sameRecord','journeyIs'];
const reached=[...player,'probes','graphValue','journeyText','canonJsonStr','UOR_TE','OP_TEMPLATES','el','txt','browserSamples','evaluateBrowserProbe','summarizeJourneys'];
const skip=['endpoint','workspaceGuards','releaseChecks','handoffIdentity','privateHeader','privateUpload','recoveredPrivatePart','committedPrivatePart','confirmedBytes','confirmedHeader','accounts'];
function load(bundle,probes){
 const text=bundle.assets['/manager-app.js'].bodyText,all=new Map();
 for(const n of parse(text,{ecmaVersion:'latest',sourceType:'module'}).body){const d=n.declaration??n;for(const name of d.id?[d.id.name]:(d.declarations??[]).map(x=>x.id.name))all.set(name,d)}
 const played=all.has('probeAct'),names=operations.map(name=>all.has(name)?name:'deskRun');
 const picked=new Map(),queue=[...new Set(names)],seen=new Set([...given,...skip]);
 for(const name of queue){if(seen.has(name)||!all.has(name))continue;seen.add(name);const n=all.get(name);
  const code=name==='probes'&&probes?'const probes='+JSON.stringify(probes)+';':text.slice(n.start,n.end);picked.set(n.start,code);
  if(name!=='probes')for(const id of code.match(/[A-Za-z_$][\w$]*/g))if(all.has(id)&&!seen.has(id)&&(!played||!player.includes(name)||reached.includes(id))&&/Function|Variable/.test(all.get(id).type))queue.push(id)}
 return new Function(...given,[...picked].sort((a,b)=>a[0]-b[0]).map(p=>p[1]).join('\n')+(played?['editor','desk','setup','reviewProtocol'].filter(name=>!picked.has(all.get(name).start)).map(name=>'\nconst '+name+'={};').join('')+"\nconst applyIntentFaults=(model,rows)=>{const facts={model,rows};return deskRun('intents',facts,probes).then(()=>facts.rows)};":'')+'\nreturn {'+operations+'};');
}
let seed=1;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n)},one=a=>a[rnd(a.length)],some=(n,f)=>Array.from({length:rnd(n+1)},f),odd=(x,...rest)=>rnd(5)?x:one(rest);
const digest=x=>'blake3:'+createHash('sha256').update(x).digest('hex');
const plain=x=>JSON.parse(JSON.stringify(x,(k,v)=>v===undefined?'undefined':typeof v==='function'?'function':v)??'null');
const sorted=x=>Array.isArray(x)?x.map(sorted):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sorted(x[k])])):x;
// Replies by address. Most are what a working installation answers.
const snapshot=()=>[{name:'one',version:odd('1.2.0','1.34.0')}],grant=()=>one([{isError:true,structuredContent:{code:'NO'}},{structuredContent:{ok:true}},{content:[]},undefined]);
const replies={
 '/catalog/uor-foundation.json':()=>({items:odd([{id:'a',kappa:digest('a'),fieldNotes:'x'},{id:'uor://uor/scm',kappa:one([digest('b'),'none'])}],[],null,undefined)}),
 '/.well-known/oauth-protected-resource/mcp':()=>odd({resource:one(['https://prism.uor.foundation/mcp','x']),scopes:['a']},{},{resource:null}),
 '/.well-known/oauth-authorization-server':()=>odd({client_id_metadata_document_supported:one([true,false]),registration_endpoint:one([undefined,'x'])},{}),
 '/manifest.webmanifest':()=>odd({display:one(['standalone','browser'])},{},null),
 '/artifacts/uorc-rule-table-v1.json':()=>({ranks:odd(some(24,()=>({rank:rnd(30),name:one(['witness','registration_endpoint','other']),field:one(['registration_endpoint','x'])})),[],undefined)}),
 '/oauth/client-metadata.json':()=>odd({client_id:one(['https://prism.uor.foundation/oauth/client-metadata.json','x'])},{}),
 '/.well-known/jwks.json':()=>odd({keys:some(3,()=>({kty:'OKP',crv:one(['Ed25519','P-256']),kid:one(['k','uor://holder'])}))},{},{keys:null}),
 '/mcp-snapshot.json':()=>odd({prismSummaries:snapshot()},{},null)
};
const tools={99:()=>odd({structuredContent:{allPassed:one([true,false]),ranks:some(25,()=>1),rankCount:rnd(30),total:3}},undefined,{}),102:grant,103:()=>odd({structuredContent:{data:{prismSummaries:snapshot()}}},{structuredContent:{errors:[1]}},undefined)};
function plan(n){
 seed=n*7919+31;
 const operation=operations[[0,0,1,2,3,3][n%6]];
 const probe={checks:one([[],null,some(3,()=>one([['a','equals',one([1,true,'x'])],['b','minimum',one([1,2,'x'])],['c','other',1],['element.home','equals',one([true,false])],['a','equals'],['missing','equals',1],5]))]),description:one([['OK'],['n=',{measure:one(['a','missing','element.home'])},' of ',{measure:'b'}]])};
 return {n,operation,name:one(Object.keys(model.browserMeasurements)),probe,values:{a:one([1,true,'x',null]),b:one([0,2,3,1.5])},
  results:some(4,()=>({id:one(model.userJourneys).id,pass:one([true,false]),detail:'d'})),intents:rnd(3),
  model:rnd(4)?'same':one(['changed','unnamed','other']),absent:one([[],[],[],['browser-stage'],['noti-profile-btn'],['studio-schema-fields'],['prism-favorites-dock']]),
  fail:odd(null,'gql','fetch','peer','compile','open','form','storage','text'),status:one([200,200,200,401,410,500]),limited:odd(false,true),short:rnd(2)===0,fresh:rnd(1e6)};
}
async function play(make,p){
 seed=p.fresh+1;const log=[],say=(...x)=>log.push(sorted(plain(x))),fail=k=>{if(p.fail===k)throw Error('Refused '+k+' {x}')};
 // The same question gets the same answer, in whatever order it is asked.
 const answer=(key,f)=>{let h=p.fresh;for(const c of key)h=(h*31+c.charCodeAt(0))%2147483648;const kept=seed;seed=h;const v=f();seed=kept;return v};
 const texts=new Map(),nodes=new Map(),store=new Map();
 const el=id=>{if(p.absent.includes(id))return null;if(!nodes.has(id))nodes.set(id,{id,getAttribute:a=>{say('attribute',id,a);return answer(id+a,()=>one(['prism-profile-drawer','x',null]))},querySelector:q=>{say('query',id,q);return answer(id+q,()=>one([{},null]))},querySelectorAll:q=>({length:answer(id+q,()=>rnd(4))}),set textContent(v){say('text',id,v);texts.set(id,String(v))},get textContent(){return texts.get(id)??''},set innerText(v){texts.set(id,String(v))}});return nodes.get(id)};
 const ui=clone(model);
 if(p.intents)for(const g of ui.builtInPrisms.slice(0,4)){const c=g.intentContract??={};c.actions={...c.actions,extra:one(['0f23f011','12345678'])};if(p.intents===2)c.rowActions={...c.rowActions,save:one(['aaaaaaaa','bbbbbbbb']),gone:'ffffffff'}}
 // A Prism without a contract, and a row action with no control behind it whose digest is that of nothing.
 if(p.fresh%5===0)delete ui.builtInPrisms.at(-1).intentContract;
 const bindings=Object.entries(ui.elementBindings).slice(0,30).map(([target,b],i)=>[target,{binding:{operation:one(['extra','testnet','save',...Object.keys(ui.builtInPrisms[i%ui.builtInPrisms.length].intentContract?.actions??{})]),target},flow:{i:i%3}}]);
 // Some declared intents match what is bound, so a match has to be recognized.
 if(p.intents&&p.fresh%2)for(const g of ui.builtInPrisms){const c=g.intentContract??{};for(const k of Object.keys(c.actions??{})){const rows=bindings.map(([,b])=>b).filter(b=>b.binding.operation===k);c.actions[k]=digest(JSON.stringify(sorted({bindings:rows.map(b=>b.binding),flow:rows.length?rows[0].flow:null}))).slice(7,15)}
  for(const k of Object.keys(c.rowActions??{}))c.rowActions[k]=digest(k==='gone'?'null':JSON.stringify(sorted({a:1}))).slice(7,15)}
 // A short list of journeys can pass in full.
 if(p.short){const compile=ui.userJourneys.filter(j=>j.probe?.sample.includes('compile'));ui.userJourneys=[...compile,...ui.userJourneys.filter(j=>!j.probe).slice(0,rnd(3)),...ui.userJourneys.filter(j=>j.probe&&!j.probe.sample.length).slice(0,rnd(3))]}
 if(p.fresh%7===0)ui.userJourneys.push({id:'J-lost',probe:{sample:['nowhere'],checks:[['a','equals',1]],description:['']}});
 if(p.model==='changed')ui.controlPlaneSpecVersion='9';
 const {modelKappa,...body}=ui,sign=()=>digest(JSON.stringify(sorted(body)));
 ui.modelKappa=p.model==='unnamed'?undefined:p.model==='other'?digest('x'):sign();
 const settings={...config};settings.modelKappa=p.model==='changed'?digest('y'):ui.modelKappa??settings.modelKappa;
 const response=(status,value,raw)=>({status,ok:status>=200&&status<300,json:async()=>{fail('text');return clone(value)},text:async()=>raw??JSON.stringify(value)});
 const world={state:{installedPrisms:answer('installed',()=>one([some(12,()=>({})),null]))},config:settings,cfgEl:null,
  fetch:async(path,init={})=>{say('fetch',path,{...init,body:init.body===undefined?null:init.body});fail('fetch');
   if(path==='/artifacts/console-ui-model.json')return response(200,ui);
   if(replies[path])return response(200,answer(path,replies[path]));
   const data=init.body?JSON.parse(init.body):{};
   return answer(path+(data.id??''),()=>{const status=p.limited?p.status:data.id===103?200:p.status;const v={jsonrpc:'2.0',id:data.id,result:tools[data.id]?.(),error:one([undefined,{code:1}])};return response(status,v,data.id===103?JSON.stringify(v)+(rnd(6)?'':'1.34.0'):undefined)})},
  gql:async(...x)=>{while(x.length&&x.at(-1)===undefined)x.pop();say('gql',...x);fail('gql');return answer('gql'+JSON.stringify(x),()=>odd({resolveResource:odd({specVersion:'1.0',uri:'u',status:'ok'},null),evaluateGraphDelta:odd({admissible:one([true,false]),eligible:one([true,false]),contradictions:some(3,()=>({code:one(['STUB','X']),rank:rnd(20)}))},null)},null,undefined))},
  document:{getElementById:el,documentElement:'root',body:{innerHTML:answer('page',()=>one(['createContainer importOrganization','','createCatalogEntity','importStandardsAuthority createCatalogEntity createContainer importOrganization']))},querySelectorAll:q=>{say('all',q);return answer('all',()=>some(5,()=>one(['Open->X',null]))).map(v=>({getAttribute:a=>{say('get',a);return v}}))}},
  localStorage:{setItem:(k,v)=>{say('set',k,v);fail('storage');store.set(k,p.limited?v+'x':v)},getItem:k=>{say('get',k);return store.get(k)??null},removeItem:k=>{say('remove',k);store.delete(k)}},
  crypto:{randomUUID:()=>'id-1'},navigator:answer('nav',()=>one([{serviceWorker:{}},{}])),getComputedStyle:r=>{say('style',r);return{getPropertyValue:k=>{say('property',k);return answer(k,()=>one([' #000 ','44px','']))}}},
  globalThis:answer('global',()=>one([{indexedDB:1},{}])),
  compileLiveBundlesInPrism:async()=>{say('compile');fail('compile');return answer('compile',()=>({source:'src',bundleBlake3:'b',uorKernelBundle:one([{},null]),prismAppBundle:one([{},undefined])}))},
  workspaceRequest:async x=>{say('workspace',x);return answer('workspace',()=>{const cases=some(3,()=>({pass:odd(true,false),expected:1,observed:odd(1,2)}));return{parentRevision:odd('r1',undefined),transitionsPassed:odd(true,false),failed:odd(0,1),cases:odd(cases,null),total:odd(cases.length,9)}})},
  runCrossOsUserInteropCheck:async()=>{say('peer');fail('peer');return answer('peer',()=>odd({samePrincipal:one([true,false]),subject:'s',pass:true},undefined))},
  openBrowserUri:async(...x)=>{say('open',...x);fail('open')},loadSchemaStudio:async()=>{say('form');fail('form')},
  extractStreamEntities:(...x)=>{say('entities',...x);return answer('entities',()=>({entries:some(4,()=>({uri:one(['uor://uor/scm','x']),name:'n',fieldNotes:one([true,undefined])}))}))},
  pushNotification:(...x)=>say('notice',...x),
  observeJourney:async(j,t)=>{say('observe',j.id,t);return answer('o'+j.id,()=>odd({id:j.id,pass:one([true,true,true,false]),detail:'o'},null))},
  evaluateDiagnostic:(m,j,rows)=>{say('diagnostic',j.id,rows.length,m.modelKappa);return{id:j.id,pass:true,detail:'x'}},
  releaseDigest:x=>digest(Buffer.from(x).toString()),
  installedInteractions:new Map(bindings),rowControls:{save:{a:1},copy:{b:2}}};
 // The real functions hash the canonical text, so sign the served model the same way.
 const run=make(...given.map(k=>world[k]));let result;const job={};
 try{
  if(p.operation==='browserSamples'){const all=run.browserSamples(ui,job);say(Object.keys(all));result=await all[p.name]()}
  else if(p.operation==='evaluateBrowserProbe')result=run.evaluateBrowserProbe({id:'j',probe:p.probe},p.values,el);
  else if(p.operation==='applyIntentFaults'){result=clone(p.results);result=await run.applyIntentFaults(ui,result)??result}
  else result=await run.runInPrismTestnet();
  result=['done',result];
 }catch(e){result=['failed',e.constructor===Error?e.message:e.constructor.name+' '+e.message.replace(/\(reading.*/,'')]}
 await new Promise(r=>setImmediate(r));
 return JSON.stringify([sorted(plain(result)),log,[...texts].sort(),[...store],sorted(plain(job))]);
}
const first=load(old),second=load(next);
let different=0,sessions=0;const ends={},passes={};
for(let n=part;n<N;n+=of){
 sessions++;const p=plan(n),x=await play(first,p),y=await play(second,p),r=JSON.parse(x)[0],k=p.operation+' '+(r[0]==='done'?'done':r[1]);ends[k]=(ends[k]??0)+1;
 if(p.operation==='runInPrismTestnet'&&r[0]==='done'){const at=r[1].expectedJourneys?'run '+(r[1].allPassed?'all passed':'some failed'):'stopped: '+r[1].results.at(-1).detail;passes[at]=(passes[at]??0)+1}
 if(x!==y&&different++<4){let i=0;while(x[i]===y[i])i++;console.log('session',n,p.operation,p.name,'\n old',x.slice(Math.max(0,i-200),i+300),'\n new',y.slice(Math.max(0,i-200),i+300))}
}
console.log({sessions,different});
if(!args.includes('--rules')){console.log(ends,passes);process.exit(different?1:0)}
const edits=[];(function visit(x,path){
 if(x&&typeof x==='object')return Object.entries(x).forEach(([k,v])=>visit(v,[...path,k]));
 edits.push([path.join('.')+' = '+x,m=>{const into=path.slice(0,-1).reduce((o,k)=>o[k],m),k=path.at(-1);into[k]=k==='when'?'!present nothing':typeof x==='number'?x+1:'~'+x}]);
})(browserProbes,[]);
const silent=[];let tried=0;const base=[];
for(const [k,[label,edit]] of edits.entries()){
 if(k%of!==part)continue;tried++;const m=clone(browserProbes);edit(m);let seen=false,make;
 make=load(next,m);
 for(let n=0;n<Math.min(N,2400)&&!seen;n++){const p=plan(n);base[n]??=await play(second,p);let y;try{y=await play(make,p)}catch(e){y=e.message}seen=y!==base[n]}
 if(!seen)silent.push(label);
}
console.log(tried,'changes to the model,',silent.length,'never seen:',silent);
