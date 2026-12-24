// Run installed stream functions against controlled I/O.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {sourcePath} from './runtime.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const path='/manager-app.js';
export function load(name,pin){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(sha(bytes),pin);
 const bundle=JSON.parse(bytes),{assets}=bundle;
 const text=assets[path].bodyText,tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const source=JSON.parse(assets[sourcePath].bodyText);
 const config=JSON.parse(assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]);
 const pick=n=>n.id?.name??n.declarations?.[0].id.name;
 const names=['graphValue','handoffRule','journeyIs','journeyText','browseFlow','browseRecord','browseFirst',
   'browseText','browseStep','browseStore','browseSource','streamTypes','APP_STREAM_TYPES','MEDIA_STREAM_TYPES',
   'normalizeTypedItem','extractStreamEntities','subscribeSource'];
 const session=!!source.runtime.browsing.collection?.policy;
 if(session)names.push('drawerRequest','browseSigner','browseIs','sameRecord','canonJsonStr');
 const code=names.map(name=>{
  const hits=tree.body.filter(n=>pick(n)===name);
  assert.equal(hits.length,1,name);
  return text.slice(hits[0].start,hits[0].end);
 }).join('\n');
 const model=source.runtime.browsing;
 function open(browse=model,{fetch,transport=false}={}){
  const events=[],state={subscriptions:[]},pending=[];
  function receive(...request){
   const p=Promise.withResolvers();
   pending.push({...p,request});
   return p.promise;
  }
  const env={config,browse,state,requireMatch:(ok,why)=>{if(!ok)throw Error(why)},
   gql:receive,fetch:fetch??(async uri=>({ok:true,status:200,json:()=>receive(uri)})),
   openBrowserUri(){},el:()=>null,mergePersonalPrisms(){},syncPersonalPrismsIntoDrawer:async()=>{},refreshPersonalNamespacePrisms(){},
   localStorage:{getItem:()=>null,setItem:(key,raw)=>events.push(['store',key,JSON.parse(raw)])},
   pushNotification:(...args)=>events.push(['notify',...args]),renderExplorer:()=>events.push(['render'])};
  let program=code;
  if(transport){
   delete env.gql;
   Object.assign(env,{endpoint:'/mcp',replayLedgers:new WeakMap(),buildBearer:async()=>'test',
    renderCustodySummary:()=>drawer.enter()});
   for(const name of ['gql','gqlFull','mcpCall']){
    const hits=tree.body.filter(n=>pick(n)===name);
    assert.equal(hits.length,1,name);
    program+='\n'+text.slice(hits[0].start,hits[0].end);
   }
  }
  const result=session?'[subscribeSource,drawerRequest'+(transport?',mcpCall]':']'):'[subscribeSource]';
  const [run,drawer,call]=Function(...Object.keys(env),program+'\nreturn '+result)(...Object.values(env));
  return {events,state,pending,run,drawer,call};
 }
 return {open,source,bundle,model,text,tree,pick};
}
