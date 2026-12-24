// Run only the emitted display readers and their rendering dependencies.
// Row bindings are recorded. No launcher, signer, installer or transport runs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {chromium} from 'playwright';

const readers=['renderHome','renderDockPinned','mkDrawerCard','browseSpecs','renderMediaStage','browseState'];
const dependencies=['browseFirst','browseText','browseView','browseNode','journeyView','journeyText',
 'journeyIs','handoffRule','sameRecord','canonJsonStr','graphValue','drawerCapability','drawerJourney','bindButtonData'];
function inspect(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const {assets}=JSON.parse(raw);
 const html=assets['/index.html'].bodyText;
 const {display,openRoutes}=JSON.parse(html.match(/id="uor-model"[^>]*>([^<]+)/)[1]);
 const {greeting,homeExclude,dockExclude,streams}=display;
 const {browsing:browse}=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
 const text=assets['/manager-app.js'].bodyText;
 assert.ok(text.includes('const browse='+JSON.stringify(browse)+';'));
 assert.ok(text.includes('const streamTypes=config.display.streams;'));
 const {body}=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const code=[...readers,...dependencies].map(name=>{
   const hits=body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name===name);
   assert.equal(hits.length,1,name);
   return text.slice(hits[0].start,hits[0].end);
 }).join('\n');
 return {html,input:{readers,code,browse,config:{display:{greeting,homeExclude,dockExclude,streams},openRoutes}}};
}
const base=inspect('browser-probes','b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708');
const account=inspect('combined-account-views','5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8');
assert.deepEqual(account.input,base.input);
const transport=inspect('account-transport','d9ba3c6fff5b801f009492400f43cf9b8ea8f0416109d1c65023471b6b1f3e2d');
assert.deepEqual(transport.input,base.input);
const readback=inspect('journey-readback','15a11c4a67960ac1aac53370b2c70d5e242188c40bab9ddb74c69fc7d39edde0');
assert.deepEqual(readback.input,base.input);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const requests=[],errors=[];
 await page.route('**/*',r=>{requests.push(r.request().url());return r.abort()});
 page.on('pageerror',e=>errors.push(e.message));
 for(const build of [base,account,transport,readback])await page.evaluate(({html,input:{readers,code,browse,config}})=>{
   const check=(actual,expected)=>{
     if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error(JSON.stringify({actual,expected}));
   };
   const doc=new DOMParser().parseFromString(html,'text/html');
   const {home,browser:panel}=browse;
   const ids=[...Object.values(home.ids),home.apps,home.links,home.dock,panel.stage,panel.url,panel.pill,panel.proof];
   document.body.replaceChildren(...ids.map(id=>doc.getElementById(id).cloneNode(false)));
   const el=id=>document.getElementById(id),txt=(id,v)=>{el(id).textContent=v};
   const apps=['one','two','three','prism-account'].map((id,i)=>({
     id,uri:'uor://'+id,name:i?'App '+i:'<b>One</b>',route:'#'+id,pinned:i!==2,
     launchMode:i?'reader':'app-stage',personal:i===0
   }));
   const state={browser:{},route:'one',profile:{},places:[{uri:'uor://sample'}],
     installedPrisms:apps,subscriptions:[{entries:[1,2]},{entries:[3]}]};
   let hour=11,progress=0;
   const env={state,browse,config,el,txt,Date:class {getHours(){return hour}},
     renderAccountProgress:()=>progress++,bindRow:(node,row)=>node.dataset.bound=row};
   const api=new Function('env',`
     "use strict";
     const {state,browse,config,el,txt,Date,renderAccountProgress,bindRow}=env;
     const streamTypes=config.display.streams;
     ${code}
     return {${readers.join(',')}};
   `)(env);
   const text=id=>el(id).textContent;
   const names=id=>[...el(id).querySelectorAll('[data-bound]')].map(b=>b.textContent);
   for(const [time,label] of [[11,'Good morning'],[12,'Good afternoon'],[18,'Good evening']]){
     hour=time;api.renderHome();
     check(text(home.ids.greeting),label+', Guest');
     check(text(home.ids.feed),'3 discovered');
     check(text(home.ids.summary),'2 streams · 3 indexed items');
     check(text(home.ids.places),'1 saved');
     check(names(home.links),['uor://sample']);
     check(names(home.apps),['Open <b>One</b>','Open App 1']);
     check(el(home.apps).querySelector('b'),null);
   }
   check(progress,3);
   api.renderDockPinned();
   check(names(home.dock),['<b>One</b>','App 1']);
   check(el(home.dock).querySelector('[aria-current="page"]').textContent,'<b>One</b>');
   state.profile.displayName='Chris';
   state.lastWorkspace={version:'2.0.0'};
   config.display.homeExclude=['one'];
   config.display.dockExclude=['two'];
   config.display.greeting=[{until:24,text:'Hello'}];
   browse.texts.greeting='{name} / {greeting}';
   api.renderHome();api.renderDockPinned();
   check(text(home.ids.greeting),'Chris / Hello');
   check(text(home.ids.net),'Online · v2.0.0');
   check(names(home.apps),['Open App 1','Open App 3']);
   check(names(home.dock),['<b>One</b>','App 3']);
   state.places=[];state.subscriptions=[];state.installedPrisms=[];
   api.renderHome();api.renderDockPinned();
   check([names(home.links),names(home.apps),names(home.dock)],[[],[],[]]);
   check(text(home.ids.feed),'0 discovered');
   for(const app of [...apps,{...apps[0],personal:false},{...apps[1],personal:true}]){
     const card=api.mkDrawerCard(app);
     const button=card.querySelector('[data-bound="drawerApp"]');
     check(button.getAttribute('data-uor-mcp'),app.launchMode==='app-stage'?'prism_render_media|prism_run_app':'none');
     check(button.getAttribute('data-uor-journey'),app.launchMode==='app-stage'?'J-28-personal-prism-app-launch':'J-03-hiding-app-drawer');
     check(Boolean(card.querySelector('[data-bound="drawerPin"]')),app.personal);
     check(card.querySelector('strong').textContent,app.name);
   }
   check(api.browseSpecs({}),null);
   check(api.browseSpecs({adrs:[1],patternIndex:['pat.A']}),[1]);
   check(api.browseSpecs({patternIndex:['pat.A']}),[{id:'pat.A',uri:'uor://uor/patterns/validated/A'}]);
   check(api.browseSpecs({patternIndex:[],adrIndex:['B']}),[{id:'B',uri:'uor://uor/adrs/B'}]);
   browse.lists=['rows'];browse.indexes=[['first','example://one/','key.'],['second','example://two/']];
   check(api.browseSpecs({patternIndex:['pat.A']}),null);
   check(api.browseSpecs({first:['key.C']}),[{id:'key.C',uri:'example://one/C'}]);
   check(api.browseSpecs({second:['D']}),[{id:'D',uri:'example://two/D'}]);
   check(api.browseSpecs({rows:[2]}),[2]);
   check(api.browseState({umlStateIndex:{First:1,Second:2}},2),'Second');
   check(api.browseState({umlStateIndex:{First:1}},'1'),'1');
   check(api.browseState(null,0),'0');
   const item={uri:'uor://sample',discoveredVia:'test',kappa:'abcdefghijklmnop',name:'Title',summary:'Details'};
   for(const [type,tag] of [['AudioObject','audio'],['VideoObject','video'],['ImageObject','img'],['Article',null]]){
     const doc={...item,type,mediaUrl:'data:,'};
     api.renderMediaStage(doc);
     const node=el(panel.stage).querySelector('img,audio,video');
     check(node?.localName??null,tag);
     if(tag)check(node.getAttribute('src'),doc.mediaUrl);
     if(tag==='img')check(node.alt,item.name);
     check(text(panel.pill),'Reported digest · abcdefghijklmn');
     check(JSON.parse(text(panel.proof)),{uri:item.uri,discoveredVia:'test',kappa:item.kappa,type});
     check(state.browser.doc===doc,true);
     check([state.browser.uri,el(panel.url).value,location.hash],[item.uri,item.uri,'#browser']);
   }
   config.display.streams.image=['Photo'];config.openRoutes.media='preview';
   browse.media.proof=['name'];browse.texts.mediaPill='Item {item.name}';
   api.renderMediaStage({...item,type:'Photo',mediaUrl:'data:,'});
   check(el(panel.stage).querySelector('img').alt,'Title');
   check([JSON.parse(text(panel.proof)),text(panel.pill),location.hash],[{name:'Title'},'Item Title','#preview']);
   browse.media.kinds=[];
   api.renderMediaStage({...item,type:'Photo',mediaUrl:'data:,'});
   check(el(panel.stage).querySelector('img'),null);
 },build);
 assert.deepEqual(errors,[]);
 assert.deepEqual(requests,[]);
 console.log('Checked home, dock, drawer, resource indexes, media and state labels on four images');
}finally{await browser.close()}
