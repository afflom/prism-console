// Isolate the display callbacks emitted by the combined compiler. Change the
// vocabulary, grouping and bindings outside Prism; no installation or grants.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {chromium} from 'playwright';
const names=['renderDrawer','closeDrawer','syncMediaSession','renderExplorer',
 'extractUorUris','mkUorBtn','browseVisit','browseLinks','browseCards'];
function readers(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const code=JSON.parse(raw).assets['/manager-app.js'].bodyText;
 const {body}=parse(code,{ecmaVersion:'latest',sourceType:'module'});
 return names.map(name=>{
   const declarations=body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name===name);
   assert.equal(declarations.length,1,name);
   return code.slice(declarations[0].start,declarations[0].end);
 });
}
const code=readers('combined-live','6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be');
assert.deepEqual(code,readers('browsing-paths','a31e6353237ac27ccd84557dc5b9f09c432d57f215bb8ca8fd305901b01459e7'));
if(process.argv[2]==='--browser-probes'){
 assert.deepEqual(code,readers('combined-response','515d805dd84e15a9c847812a1dc30bbca80bd7c26a8c1a9afe200f41d53b0e7e'));
 assert.deepEqual(code,readers('browser-probes','b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708'));
}else assert.equal(process.argv.length,2);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const requests=[];
 await page.route('**/*',route=>{requests.push(route.request().url());return route.abort()});
 const completed=await page.evaluate(({code,names})=>{
   const check=(x,y)=>{if(JSON.stringify(x)!==JSON.stringify(y))throw Error(JSON.stringify({x,y}))};
   const create=new Function('env',`"use strict";
     const {state,browse,config,streamTypes,navigator,MediaMetadata,el,txt,mkEl,browseFirst,browseText,
       browseView,prismGroupOf,mkDrawerCard}=env;
     let activeMediaEl;
     ${code.join('\n')}
     return {${names.join(',')},active:()=>activeMediaEl};`);
   for(let i=0;i<64;i++){
     const scheme='s'+i+':',separator=i%2?' / ':'|',field='f'+i,key='k'+i,one=scheme+'1',two=scheme+'2';
     const mkEl=(tag,style,text='')=>{
       const n=document.createElement(tag);n.className=style;n.textContent=text;return n;
     };
     const nodes=new Map();
     const make=name=>{
       const n=mkEl('button','');nodes.set(name+i,n);document.body.append(n);return name+i;
     };
     const el=id=>nodes.get(id),panel=make('panel'),toggle=make('toggle'),focus=make('focus');
     const list=make('list'),group=make('group'),empty=make('empty'),details=make('details');
     const slot=make('slot'),label=make('label'),text='<b>Å '+i+'</b>';
     const a={uri:one,category:'Alpha',[field]:text,[key]:'s1'},b={uri:two,category:'Beta',[field]:'Other',[key]:'s2'};
     const state={installedPrisms:[a,b],drawerReturnFocus:el(focus),browser:{cursor:1,history:['x','y','z']},
       subscriptions:[],explorerCategory:'all'+i,explorerSearch:''};
     const browse={scheme,separator,drawer:{panel,toggle,details:[details,'s1'],fields:[field],
        groups:[[group,'s1',null],[empty,'unused','absent'+i]]},media:{slot,label},
        explorer:{list,all:'all'+i,streams:'streams'+i,fields:[field]}};
     const mediaSession={};
     const config={display:{reader:{limit:i%3}}};
     const calls=[];
     const env={state,browse,config,streamTypes:{appCategory:'Alpha'},el,mkEl,
       navigator:i&1?{mediaSession}:{},MediaMetadata:class {constructor(fields){if(i&2)throw Error();this.title=fields.title}},
       txt:(id,value)=>{el(id).textContent=value},browseText:(k,{name})=>k+name,
       mkDrawerCard:item=>mkEl('span','',item[field]),prismGroupOf:item=>item[key],
       browseFirst:(fields,item,other='')=>item[fields[0]]||other,
       browseView:(name,uri,facts={},slots={})=>{
         calls.push([name,uri,facts]);
         const node=mkEl('div',name,uri);slots.links=slots.card=node;return [node];
       }};
     const api=create(env);
     api.renderDrawer(' å ');
     check([el(group).textContent,el(group).children.length,el(details).open,el(empty).firstChild.className],[text,1,true,'absent'+i]);
     check(el(group).querySelector('b'),null);
     api.renderDrawer('other');check([el(group).childNodes.length,el(details).open],[0,false]);
     el(panel).focus();api.closeDrawer();
     check([el(panel).hidden,el(toggle).getAttribute('aria-expanded'),document.activeElement===el(focus)],[true,'false',true]);
     el(toggle).focus();api.closeDrawer();check(document.activeElement===el(toggle),true);
     el(slot).hidden=true;
     api.syncMediaSession(text,el(group));
     check([api.active()===el(group),el(slot).hidden,el(label).textContent,mediaSession.metadata?.title],
       [true,false,'playing'+text,(i&3)===1?text:undefined]);
     api.renderExplorer();check(el(list).firstChild.className,'noStreams');
     const stream={sourceUri:'src'+i,entries:[a,b]};state.subscriptions=[stream];
     state.explorerCategory=browse.explorer.streams;api.renderExplorer();
     check(calls.at(-1),['stream',stream.sourceUri,{stream}]);
     state.explorerCategory=browse.explorer.all;calls.length=0;api.renderExplorer();
     check(calls,[['entry',one,{item:a,app:true,installed:true}],['entry',two,{item:b,app:false,installed:true}]]);
     state.installedPrisms=[];state.explorerSearch=' å ';api.renderExplorer();
     check([el(list).childNodes.length,calls.at(-1)],[1,['entry',one,{item:a,app:true,installed:false}]]);
     state.explorerCategory='beta';api.renderExplorer();check(el(list).firstChild.className,'noMatches');
     state.explorerSearch='';api.renderExplorer();check(el(list).textContent,two);
     check(api.extractUorUris({[one]:[null,{v:' '+two+separator+one},'uor://ignore']}),[one,two]);
     api.browseVisit('y');check(state.browser,{cursor:1,history:['x','y','z']});
     api.browseVisit(two);check(state.browser,{cursor:2,history:['x','y',two]});
     const [links]=api.browseLinks('view'+i,[two,one],'page',{i});
     check([...links.children].map(n=>[n.className,n.textContent]),[['link',two],['link',one]]);
     check(calls.at(-3),['view'+i,'page',{i}]);
     check(api.mkUorBtn(two,text).textContent,two);check(calls.at(-1),['link',two,{label:text}]);
     const grid=api.browseCards('row'+i,[a,b],{kind:[key],title:[field],summary:['missing']},'fallback');
     check([...grid.children].map(n=>n.firstChild.nextSibling.textContent),[one,two].slice(0,i%3));
     if(i%3)check(calls.at(-2),['row'+i,(i%3===1?a:b).uri,{kind:i%3===1?'s1':'s2',title:i%3===1?text:'Other',summary:''}]);
     document.body.replaceChildren();
   }
   return 64;
 },{code,names});
 assert.equal(completed,64);
 assert.deepEqual(requests,[]);
 console.log(completed,'display sessions,',names.length,'owners, no requests');
}finally{await browser.close()}
