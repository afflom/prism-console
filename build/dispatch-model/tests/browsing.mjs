// Compare the home screen, the app drawer, the explorer and the browser before
// and after their rules moved into the source model.
//   node tests/browsing.mjs [sessions] [--rules] [part/of] [before.json after.json]
// Every session runs one operation of both pages with the same state, answers
// and faults, and compares each call, the whole page, stored values and state.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {sourcePath} from './runtime.mjs';
const args=process.argv.slice(2),N=Number(args.find(a=>/^\d+$/.test(a))??8000),[part,of]=(args.find(a=>/^\d+\/\d+$/.test(a))??'0/1').split('/').map(Number),files=args.filter(a=>a.endsWith('.json'));
const [before,after]=files.length===2?files:['build/combined-setup.json','build/browsing.json'];
const clone=structuredClone,read=file=>JSON.parse(readFileSync(file)),old=read(before),next=read(after),sourceOf=b=>JSON.parse(b.assets[sourcePath].bodyText);
const model=sourceOf(next).runtime.browsing;assert.ok(model&&(files.length===2||!sourceOf(old).runtime.browsing));
const config=JSON.parse(old.assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]);
const operations=['renderHome','renderDockPinned','savePersonalPins','mergePersonalPrisms','syncPersonalPrismsIntoDrawer','renderDrawer','openDrawer','closeDrawer','subscribeSource','renderMediaStage','syncMediaSession','renderExplorer','renderValNode','renderBrowserSurface','openBrowserUri','resolveOmniboxUri','openPersonalAppStage','stepPersonalAppEvent','extractUorUris','mkUorBtn'];
const given=['state','document','location','localStorage','navigator','MediaMetadata','fetch','config','gql','mcpCall','deriveDraftKey','bindRow','renderAccountProgress','renderSettingsFavorites','pushNotification','verifyEmissionBeforeRender','stageAction','Date','Math','releaseDigest'];
const skip=['handoffModel','workspaceGuards','releaseChecks','handoffIdentity','privateHeader','privateUpload','recoveredPrivatePart','committedPrivatePart','confirmedBytes','confirmedHeader','signing','accounts','setup','flowRules'];
function load(bundle,rules){
 const text=bundle.assets['/manager-app.js'].bodyText,all=new Map();
 for(const n of parse(text,{ecmaVersion:'latest',sourceType:'module'}).body){const d=n.declaration??n;all.set(d.id?.name??d.declarations?.[0]?.id?.name,d)}
 const picked=[],queue=[...operations],seen=new Set([...given,...skip]);
 for(const name of queue){if(seen.has(name)||!all.has(name))continue;seen.add(name);const n=all.get(name),code=name==='browse'&&rules?'const browse='+JSON.stringify(rules)+';':text.slice(n.start,n.end);picked.push([n.start,code]);
  for(const id of code.match(/[A-Za-z_$][\w$]*/g))if(all.has(id)&&!seen.has(id)&&/Function|Variable/.test(all.get(id).type))queue.push(id)}
 const code=picked.sort((a,b)=>a[0]-b[0]).map(p=>p[1]).join('\n');
 return new Function(...given,code+'\nreturn {'+operations+',media:()=>activeMediaEl};');
}
// ---- a small page
const reflected={className:'class',type:'type',src:'src',alt:'alt',title:'title',width:'width',height:'height',srcdoc:'srcdoc'};
class Element{
 constructor(tag){this.tag=tag;this.attributes={};this.nodes=[];this.hidden=undefined;this.rows=[]}
 setAttribute(k,v){this.attributes[k]=String(v)} getAttribute(k){return this.attributes[k]??null}
 append(...x){this.nodes.push(...x.map(n=>n instanceof Element?n:String(n)))} replaceChildren(...x){this.nodes=[];this.append(...x)}
 get textContent(){return this.nodes.map(n=>n instanceof Element?n.textContent:n).join('')} set textContent(v){this.nodes=v==null||v===''?[]:[String(v)]}
 set innerHTML(html){const [,h,p]=html.match(/^<div class="card"><h3>(.*?)<\/h3><p class="muted">(.*?)<\/p><\/div>$/),make=(t,c,x)=>{const e=new Element(t);if(c)e.className=c;if(x)e.textContent=x;return e},box=make('div','card');box.append(make('h3','',h),make('p','muted',p));this.nodes=[box]}
 set controls(v){if(v)this.attributes.controls=''} set playsInline(v){if(v)this.attributes.playsinline=''} focus(){this.focused=true} querySelector(){return null}
}
for(const [k,a] of Object.entries(reflected))Object.defineProperty(Element.prototype,k,{set(v){this.attributes[a]=String(v)},get(){return this.attributes[a]??''}});
const show=n=>n instanceof Element?[n.tag,Object.fromEntries(Object.entries(n.attributes).sort()),n.nodes.map(show),n.rows,n.value,n.hidden,n.disabled,n.open,n.focused]:n;

let seed=1;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n)},one=a=>a[rnd(a.length)],often=(x,...rest)=>rnd(4)?x:one(rest),some=(n,f)=>Array.from({length:rnd(n+1)},f);
const U=['uor://uor.foundation','uor://ann/app','uor://b/c','uor://prism/prisms/explorer','uor://x'],many=Array.from({length:12},(_,i)=>'uor://many/'+i);
const words=['Ann app','Zed','ann','{odd}','B&C'];
const item=(d=0)=>{const x={};for(const [k,v] of Object.entries({'@type':['PrismApp','AudioObject','VideoObject','ImageObject','Article','Else'],type:['WebApplication','MusicRecording'],kind:['prism','Prism','x'],id:['i1','i2'],uri:U,url:['uor://url','http://u'],name:words,title:words,route:['#scm'],summary:words,description:['desc'],contentUrl:['blob:1'],mediaUrl:['blob:2'],kappa:['blake3:0123456789abcdef'],category:['Cat']}))if(rnd(3))x[k]=one(v);if(d<1)for(const k of ['embeds','references','attachment'])if(!rnd(3))x[k]=one([[item(1)],[item(1),item(1)],'no']);return x};
const entry=()=>({id:one(['i1','i2']),type:one(['PrismApp','AudioObject','VideoObject','ImageObject','Article']),category:one(['Apps','Media','Reading']),name:one(words),uri:one(U),route:null,summary:one([...words,'']),mediaUrl:one(['blob:1',null]),discoveredVia:'Stream',sourceUri:one(U),kappa:one(['blake3:0123456789abcdef','',null])});
const app=()=>{const personal=rnd(2)===1;return {id:one(['prism-home','prism-studio','uor-scm','prism-profile','other']),name:one(['Prism Home','Ann app','zed','x{y}']),uri:one(U),route:one(['#home','#browser','#scm']),pinned:one([true,false]),...personal?{personal,launchMode:one(['app-stage','route']),group:'personal'}:{},...rnd(3)?{}:{group:one(['apps','tools','core'])}}};
const value=(d=0)=>one([()=>one(U),()=>one(many),()=>one(U)+' | '+one(U)+'|word',()=>'see |'+one(U)+'|word',()=>'text',()=>rnd(100),()=>true,()=>null,()=>undefined,()=>'',...d<2?[()=>some(14,()=>value(d+1)),()=>Object.fromEntries(some(24,()=>one(['g','h','j','k','l','a','b','uor://key','name','title','uri','id','c','d','e','f'])).map(k=>[k,value(d+1)])),()=>({title:'T',uri:one(U)}),()=>({long:'x'.repeat(200)}),()=>[{long:'y'.repeat(200)}]]:[]])();
function doc(){
 const d={};
 for(const [k,f] of Object.entries({kind:()=>one(['Prism','Doc']),'@type':()=>'Typed',title:()=>one(words),name:()=>one(words),prism:()=>'p1',id:()=>'id1',uri:()=>one(U),summary:()=>one([...words,'']),description:()=>'desc',ste100Statement:()=>'ste',purpose:()=>'why',intentContract:()=>one([{purpose:'intent'},{}]),specVersion:()=>'1.2',version:()=>'3',kappa:()=>'blake3:'+'abc123'.repeat(6),facets:()=>one([{uml:{}},{}]),source:()=>'src',adrStandard:()=>'adr'}))if(!rnd(3))d[k]=f();
 if(!rnd(3))for(const k of ['items','orderedItems','entries'])if(rnd(2))d[k]=one([[],some(30,()=>item()),'no']);
 if(!rnd(3))for(const k of ['validatedPatterns','adrs'])if(!rnd(2))d[k]=one([[],some(30,()=>({standard:one([undefined,'std']),pattern:one([undefined,'pat']),title:one([undefined,'t']),id:one([undefined,'pat.x']),uri:one([undefined,...U]),ste100Statement:one([undefined,'s']),summary:one([undefined,'m']),lexleanClaim:one([undefined,'l'])}))]);
 if(!rnd(3))for(const k of ['patternIndex','adrIndex'])if(rnd(2))d[k]=one([[],['pat.one','two']]);
 for(let i=rnd(18);i>0;i--)d['f'+i]=value();
 return d;
}
const receipt=()=>often({target:'uor://ann/app',sourceModelKappa:one(['m1','m1','m1',undefined,'m2']),outputBlake3:often('digest','other')},{target:'x'});
const exec=()=>({status:'executed',uri:'uor://ann/app',runtime:'uor-containers-wasm-sandbox',guestNetworkGrant:'uor.guest-network.zero-egress.v1',modelKappa:often('m1',undefined,'m3'),portableOpcodesOnly:true,wasmBytes:often(55,0),wasmSha256:'ab'.repeat(32),emissionReceipt:{sourceModelKappa:'m1',target:'uor://ann/app'},prism:one([undefined,'ann']),umlStateIndex:one([{Off:0,On:1},{On:1},undefined]),umlEventIndex:one([{go:0,stop:1},undefined]),executionResult:one([undefined,{nextState:1,nextStateName:'On'},{nextState:0},{nextStateName:'Named'}])});
function plan(n){
 seed=n*7919+13;const operation=n%7?operations[n%operations.length]:'openPersonalAppStage',uri=one(U);
 const page={uri:often(uri,null),doc:often(doc(),null),tab:one(['reader','reader','links','source','app']),history:one([[],[uri],['uor://x',uri],['uor://x','uor://b/c',uri]]),cursor:0,appStage:one([null,null])};page.cursor=rnd(Math.max(1,page.history.length));
 const p={operation,hour:rnd(24),state:{profile:{displayName:one(['Ann','Guest','',undefined])},lastWorkspace:one([null,{version:'9.1'},{}]),subscriptions:some(3,()=>({streamTitle:one(words),sourceUri:one(U),entries:some(4,entry)})),places:some(3,()=>({title:one(['P1','']),uri:one(U)})),installedPrisms:some(7,app),personalPins:one([[],['uor://ann/app','uor://x']]),route:one(['home','browser','scm']),explorerCategory:one(['all','all','streams','apps','media','reading']),explorerSearch:one(['','','ann',' ZED ',undefined,'foundation']),
   sessionLocked:often(false,true),custodyUnissued:often(false,true),issuance:often({certificate:{subject:'uor://ann/user/x'}},null),custody:often({keyPair:{privateKey:'p'}},{},null),browser:page},
  absent:one([[],[],[],['browser-url-input'],['browser-stage'],['home-places-strip','noti-media-slot'],['drawer-core-grid','dock-pinned-slot','explorer-items'],['prism-app-drawer','browser-bookmark-btn']]),search:one(['','ann',' ZED ']),hidden:one([true,false]),
  key:often('draft',null,'throw'),fault:one([null,null,null,'gql','mcp','fetch','store','emission','media']),doc:doc(),found:often(true,false),personal:one([undefined,some(5,()=>one([{uri:one(U),title:one(['T',undefined]),prism:one(['pp',undefined]),version:one(['2',undefined]),visibility:one(['public',undefined]),sealed:one([true,undefined])},null,{}]))]),
  body:often('<b>app</b>',''),receipt:receipt(),exec:exec(),verified:often(true,false,undefined),reply:{sourceModelKappa:often('m1','m2'),computedContentBlake3:often('digest','other')},wrap:one([true,false]),meta:one([null,{name:'Meta'}])};
 if(page.tab==='app'&&rnd(3))page.appStage={uri:often(page.uri,'uor://else'),html:one(['<i>x</i>','']),exec:exec(),currentState:one([0,1]),stateName:one(['Off',undefined,'']),log:one([['one','two'],undefined])};
 if(operation==='stepPersonalAppEvent'){page.appStage=often({uri,html:'h',exec:exec(),currentState:0,stateName:'Off',log:Array.from({length:1+rnd(24)},(_,i)=>'l'+i)},null);p.fault=null}
 if(operation==='openPersonalAppStage'&&rnd(4)){p.fault=null;p.receipt={target:'uor://ann/app',sourceModelKappa:'m1',outputBlake3:'digest'};p.exec.modelKappa='m1';p.exec.wasmBytes=5;p.verified=true;p.body='<b>app</b>';p.reply={sourceModelKappa:'m1',computedContentBlake3:'digest'};if(rnd(3)){const f=one([()=>p.receipt.target='x',()=>p.reply.sourceModelKappa='m2',()=>p.reply.computedContentBlake3='other',()=>p.receipt.outputBlake3='other',()=>p.receipt.outputBlake3=p.reply.computedContentBlake3='other',()=>p.exec.status='failed',()=>p.key=null,()=>p.verified='yes',()=>p.receipt.sourceModelKappa='m2',()=>p.body='']);f()}}
 const address=one([...U,' uor://ann/app ','','/feed.json','https://h/x','http://h/x','/catalog/uor-foundation.json','https://h/catalog/uor-foundation.json','ftp://x',null]);
 p.args={mergePersonalPrisms:[p.personal],renderDrawer:[one([undefined,'','ann',' Zed','foundation'])],subscribeSource:[address],renderMediaStage:[{...entry(),...rnd(4)?{}:{mediaUrl:'blob:9'}}],syncMediaSession:[one(['Song','']),'element'],renderValNode:[value()],openBrowserUri:[address,one([undefined,true,false]),one([undefined,null,null,doc()]),one([undefined,true,false])],resolveOmniboxUri:[address],openPersonalAppStage:[often('uor://ann/app',...U,'',null),p.meta],stepPersonalAppEvent:rnd(3)?['go']:[null,one([0,1,7])],extractUorUris:[value()],mkUorBtn:[one(U),one([undefined,'Label',''])]}[operation]??[];
 p.hash=one(['#browser','#home']);
 return p;
}
const plain=x=>JSON.parse(JSON.stringify(x,(k,v)=>v===undefined?'undefined':v instanceof Element?show(v):v)??'null');
async function play(make,p){
 const log=[],say=(...x)=>log.push(plain(x)),shown=()=>say('stage text',nodes.get('browser-stage')?.textContent),state=clone(p.state),nodes=new Map(),el=id=>{if(!id||p.absent.includes(id))return null;if(!nodes.has(id)){const e=new Element('#'+id);if(id==='prism-app-drawer')e.hidden=p.hidden;if(id==='drawer-search-input')e.value=p.search;nodes.set(id,e)}return nodes.get(id)};
 const answer=x=>p.wrap?{structuredContent:x}:x;let hash=p.hash;
 const world={state,config,document:{getElementById:el,createElement:t=>new Element(t),activeElement:{focus:()=>say('returned')}},location:{get hash(){return hash},set hash(v){hash=v;say('hash',v)}},localStorage:{setItem:(...x)=>{say('store',...x);if(p.fault==='store')throw Error('full')}},navigator:p.hidden?{mediaSession:{}}:{},MediaMetadata:class{constructor(x){say('metadata',x)}},
  fetch:async u=>{say('fetch',u);if(p.fault==='fetch')throw Error('Offline {x}');return {ok:true,status:200,json:async()=>p.found?clone(p.doc):null}},
  gql:async(q,v,o)=>{
   if(o?.checkStream){
    assert.equal(p.operation,'subscribeSource');
    assert.deepEqual(Object.keys(o),['checkStream']);
    assert.equal(typeof o.checkStream,'function');
    // The local retry guard is never serialized into a GraphQL request.
    say('gql',q,v,undefined);
   }else say('gql',q,v,o);
   shown();if(p.fault==='gql')throw Error('Refused {x}');return q.includes('namespacePrisms')?{namespacePrisms:{containers:clone(p.personal)}}:q.includes('verifyEmissionReceipt')?{verifyEmissionReceipt:{verified:p.verified,...p.reply}}:{resolveResource:p.found?clone(p.doc):null}},
  mcpCall:async(m,c,o)=>{say('mcp',m,c,o);shown();if(p.fault==='mcp')throw Error('No tool');return c.name==='prism_render_media'?p.fault==='media'?null:answer({bodyText:p.body,emissionReceipt:clone(p.receipt)}):answer(clone(p.exec))},
  deriveDraftKey:async()=>{say('derive');if(p.key==='throw')throw Error('k');return p.key},bindRow:(e,action,row)=>{e.rows.push(plain([action,row]))},
  renderAccountProgress:()=>say('progress'),renderSettingsFavorites:()=>say('favorites'),pushNotification:(...x)=>say('notify',...x),verifyEmissionBeforeRender:m=>{say('emission',m);if(p.fault==='emission')throw Error('Bad emission')},stageAction:(...x)=>say('stage',...x),
  Date:class{getHours(){return p.hour}},Math:{random:()=>.5},releaseDigest:()=>'digest'};
 const run=make(...given.map(k=>world[k]));let result;
 try{result=['done',await run[p.operation](...clone(p.args))];await new Promise(r=>setImmediate(r))}catch(e){result=['failed',e.constructor===Error?e.message:e.constructor.name]}
 return JSON.stringify([plain(result),log,[...nodes].sort((a,b)=>a[0]<b[0]?-1:1).map(([id,n])=>[id,show(n)]).filter(([,n])=>JSON.stringify(n.slice(1))!=='[{},[],[],null,null,null,null,null]'),plain(state),hash,plain(run.media())]);
}
// Count every changed session first. For the owner comparison, additionally
// replay the parent on a page with the prior address's content removed.
// The new trace must agree in full, including reads, faults and effects.
const ownerCheck=args.includes('--reader-owner');
if(ownerCheck){
 assert.deepEqual(files,['build/reader-actions.json','build/reader-owner.json']);
 assert.ok(!args.includes('--rules'));
}
let cleared=0;
const first=load(old),second=load(next);let different=0,sessions=0;const ends={};
for(let n=part;n<N;n+=of){
 sessions++;const x=await play(first,plan(n)),y=await play(second,plan(n)),k=plan(n).operation+' '+JSON.parse(x)[0][0];ends[k]=(ends[k]??0)+1;
 if(ownerCheck&&x!==y){
  const p=plan(n),page=p.state.browser,uri=String(p.args[0]||'').trim();
  if(p.operation==='openPersonalAppStage'&&uri&&page.uri!==uri){
   page.doc=null;page.appStage=null;
   if(await play(first,p)===y){cleared++;continue}
  }
 }
 if(x!==y&&different++<4){let i=0;while(x[i]===y[i])i++;console.log('session',n,plan(n).operation,plan(n).fault,'\n old',x.slice(Math.max(0,i-160),i+260),'\n new',y.slice(Math.max(0,i-160),i+260))}
}
if(ownerCheck){
 console.log({sessions,changed:different+cleared,cleared,unexplained:different});
 if(sessions===8000&&N===8000)assert.equal(cleared,345);
}else console.log({sessions,different});
if(!args.includes('--rules')){console.log(ends);process.exit(different?1:0)}

// ---- change each rule and value in turn
const edits=[];(function visit(x,path){
 if(Array.isArray(x)){x.forEach((v,i)=>{if((path[0]==='steps'&&i)||path[0]==='rules'||path.at(-1)==='when')edits.push([[...path,i].join('.')+' '+v,m=>path.reduce((o,k)=>o[k],m).splice(i,1,'!present nothing')]);else visit(v,[...path,i])});return}
 if(x&&typeof x==='object')return Object.entries(x).forEach(([k,v])=>visit(v,[...path,k]));
 edits.push([path.join('.')+' = '+x,m=>{const into=path.slice(0,-1).reduce((o,k)=>o[k],m),k=path.at(-1);into[k]=typeof x==='boolean'?!x:typeof x==='number'?x+1:k==='when'||/^(!?present|is|same) /.test(x)?'is nothing 1':path[0]==='views'&&k==='id'?x:'~'+x}]);
})(model,[]);
const silent=[],base=[];let tried=0;
for(const [k,[label,edit]] of edits.entries()){
 if(k%of!==part||/\.id = /.test(label)&&label.startsWith('views'))continue;tried++;const m=clone(model);edit(m);const weak=load(next,m);let seen=false;
 for(let n=0;n<Math.min(N,8000)&&!seen;n++){base[n]??=await play(second,plan(n));let y;try{y=await play(weak,plan(n))}catch(e){y=e.message}seen=y!==base[n]}
 if(!seen)silent.push(label);
}
console.log(tried,'changes to rules and values,',silent.length,'never seen:',silent);
