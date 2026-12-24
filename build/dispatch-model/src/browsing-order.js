// The orders, field lists and element names that the browser still wrote out.
// Each list is in runtime.browsing. The functions below run or read them.
// Run the named steps in turn. A step that waits holds the ones after it.
function browseFlow(steps,parts,next=0){while(next<steps.length){const wait=parts[steps[next++]]();if(wait?.then)return wait.then(()=>browseFlow(steps,parts,next));}}
// Make one record. A field is a text, a plain value, a flag, or the first of its fields that isn't empty.
function browseRecord(name,facts){
 return Object.fromEntries(Object.entries(browse.records[name]).map(([field,{text,value,flag,from,other=null}])=>[field,
  text?journeyText(text,facts):value?graphValue(facts,value):flag?Boolean(flag.map(path=>graphValue(facts,path)).find(x=>x!=null)):from?browseFirst(from,facts,other):other]));
}
// The first row that fits an address says which file holds it.
function browseSource(uri){for(const [how,part,file=uri] of browse.sources)if(how==='same'?uri===part:how==='ends'?uri.endsWith(part):how==='starts'&&uri.startsWith(part))return file;return null;}
function browseMake(name,text){const [tag,style='']=browse.value.parts[name].split('.');return mkEl(tag,style,text);}
function savePersonalPins(){state.personalPins=state.installedPrisms.filter(app=>browseIs('kept',{app})).map(app=>app.uri);browseStore('pins',state.personalPins);}
function mergePersonalPrisms(list){
 const found=new Map();
 for(const app of list||[]){
  const uri=app?.uri;if(!uri)continue;
  const known=state.installedPrisms.find(p=>p.uri===uri);
  found.set(uri,browseRecord('personal',{app,known:known&&{pinned:Boolean(known.pinned)},stored:state.personalPins.includes(uri),segment:uri.split('/').pop()}));
 }
 state.installedPrisms=[...state.installedPrisms.filter(p=>!p.personal),...found.values()];
 browseFlow(browse.flows.merged,{drawer(){renderDrawer(el(browse.drawer.search)?.value||'')},dock:renderDockPinned,home:renderHome,favorites:renderSettingsFavorites});
}
async function syncPersonalPrismsIntoDrawer(){
 const signer=browseSigner();
 if(!browseIs('member',signer)){state.installedPrisms=state.installedPrisms.filter(p=>!p.personal);renderDrawer(el(browse.drawer.search)?.value||'');return[];}
 const ns=signer.subject.split('/').slice(0,browse.limits.namespace).join('/'),{key,options}=await browseKey();
 const reply=await gql(browse.queries.personal,{ns,dk:key},{...options,requireAuth:true}),list=reply?.namespacePrisms?.containers,rows=Array.isArray(list)?list:[];
 mergePersonalPrisms(rows);return rows;
}
function normalizeTypedItem(item,stream,source){
 const rules=browse.item,type=String(browseFirst(rules.type,item,streamTypes.defaultType));
 const facts={item,stream,source,type,types:streamTypes,random:String(Math.random()),app:APP_STREAM_TYPES.has(type),media:MEDIA_STREAM_TYPES.has(type)};
 facts.category=streamTypes[rules.categories.find(([rule])=>journeyIs(rule,facts))?.[1]??rules.category];
 return browseRecord('item',facts);
}
function extractStreamEntities(doc,uri){
 const {title,lists}=browse.stream,streamTitle=browseFirst(title,doc,uri),rows=lists.map(name=>doc?.[name]).find(Array.isArray)??[];
 const entries=rows.flatMap(row=>[row,...browse.nested.flatMap(name=>Array.isArray(row?.[name])?row[name]:[])]).map(row=>normalizeTypedItem(row,streamTitle,uri));
 return{streamTitle,sourceUri:uri,entries};
}
async function subscribeSource(address){
 const uri=String(address||'').trim();if(!uri)return;
 let doc=null,stream;
 await browseFlow(browse.flows.subscribe,{
  async read(){const file=browseSource(uri);if(file)doc=await(await fetch(file)).json();else if(uri.startsWith(browse.scheme))doc=(await gql(browse.queries.resolve,{u:uri}))?.resolveResource||{title:uri,items:[]};},
  check(){browseStep('stream',{doc,uri})},
  keep(){stream=extractStreamEntities(doc,uri);state.subscriptions=[stream,...state.subscriptions.filter(old=>old.sourceUri!==uri)];},
  store(){browseStore('streams',state.subscriptions)},
  tell(){pushNotification('stream',browseText('subscribed',{stream}))},
  show:renderExplorer
 });
 return stream;
}
function renderValNode(value){
 const {scheme,separator,limits}=browse,rules=browse.value,isAddress=x=>typeof x==='string'&&x.startsWith(scheme);
 if(isAddress(value))return mkUorBtn(value);
 if(typeof value==='string'&&value.includes(separator+scheme)){const row=browseMake('words');for(const word of value.split(separator).map(x=>x.trim()).filter(Boolean))row.append(isAddress(word)?mkUorBtn(word):browseMake('word',word));return row;}
 if(Array.isArray(value)){
  const list=browseMake('list');
  for(const entry of value.slice(0,limits.list)){
   const row=browseMake('entry');
   if(isAddress(entry))row.append(mkUorBtn(entry));
   else if(entry&&typeof entry==='object'){
    row.textContent=String(browseFirst(rules.label,entry,JSON.stringify(entry).slice(0,limits.listText)));
    const uri=browseFirst(rules.address,entry);if(uri&&isAddress(String(uri)))row.append(' ',mkUorBtn(uri,browse.texts.open));
   }else row.textContent=String(entry);
   list.append(row);
  }
  if(value.length>limits.list)list.append(browseMake('more',browseText('more',{count:value.length-limits.list})));
  return list;
 }
 if(value&&typeof value==='object'){
  const list=browseMake('pairs');
  for(const [name,part] of Object.entries(value).slice(0,limits.pairs)){
   const row=browseMake('pair');
   row.append(browseMake('name',browseText('pair',{name})),isAddress(part)?mkUorBtn(part):browseMake('text',typeof part==='object'?JSON.stringify(part).slice(0,limits.pairText):String(part)));
   list.append(row);
  }
  return list;
 }
 return browseMake('text',String(value??''));
}
function renderBrowserSurface(){
 const {browser,limits,words,reader:rules}=browse,stage=el(browser.stage),{reader}=config.display,{tabs}=reader;
 if(!stage)return;
 const page=state.browser,{uri,doc,tab}=page,save=el(browser.save);
 if(el(browser.url)&&uri)el(browser.url).value=uri;
 if(el(browser.back))el(browser.back).disabled=page.cursor<=0;
 if(el(browser.forward))el(browser.forward).disabled=page.cursor>=page.history.length-1;
 if(save){const saved=Boolean(uri&&state.places.some(p=>p.uri===uri));save.textContent=browseText('saved',{saved});save.setAttribute('aria-pressed',String(saved));}
 for(const [id,name] of browser.tabs)el(id)?.setAttribute('aria-pressed',String(tab===name));
 if(!uri||!doc){stage.replaceChildren(...browseLinks('start',browser.starts));return;}
 if(tab===tabs.app){
  const app=page.appStage;if(app?.uri!==uri){void openPersonalAppStage(uri,doc);return;}
  const made={},view=browseView('app',uri,{stage:app,log:(app.log||[]).join('\n')},made);
  made.events.append(...Object.keys(app.exec?.umlEventIndex||{}).flatMap(name=>browseView('event',uri,{name})));
  stage.replaceChildren(...view);return;
 }
 if(tab===tabs.source){stage.replaceChildren(...browseView('source',uri,{json:JSON.stringify(doc,null,2)}));return;}
 const links=extractUorUris(doc).filter(x=>x!==uri),count=links.length;
 if(tab===tabs.links){stage.replaceChildren(...browseLinks('links',links,uri,{count}));return;}
 const facts={doc,reader},sections={
  hero:()=>browseView('hero',uri,{doc,kind:browseFirst(rules.kind,doc,words.kind),title:browseFirst(rules.title,doc,uri),summary:browseFirst(rules.summary,doc),version:browseFirst(rules.version,doc),app:rules.app.some(name=>browseIs(name,facts))}),
  entries(){
   const rows=reader.collections.map(name=>doc[name]).find(Array.isArray);if(rows?.length)return [browseCards('item',rows,browse.items,words.item,words.itemTitle)];
   const specs=browseSpecs(doc);return specs?[browseCards('spec',specs,browse.specs,words.spec)]:[];
  },
  fields(){
   const rows=Object.entries(doc).filter(([name,value])=>!reader.skip.includes(name)&&value!=null&&value!=='');if(!rows.length)return [];
   const grid=browseMake('grid');for(const [name,value] of rows.slice(0,limits.fields)){const made={},view=browseView('field',uri,{name},made);made.card.append(renderValNode(value));grid.append(...view);}
   return [grid];
  },
  related:()=>count?browseLinks('related',links.slice(0,limits.related),uri,{count}):[]
 };
 stage.replaceChildren(...rules.sections.flatMap(name=>sections[name]()));
}
async function openBrowserUri(address,visit=true,given=null,move=true){
 const uri=String(address||'').trim(),{browser,foundation,missing,flows}=browse,page=state.browser,route='#'+config.openRoutes.uri;if(!uri)return;
 let doc=given;
 const steps={
  route(){if(move&&location.hash!==route)location.hash=route},
  select(){page.uri=uri;page.tab=config.display.reader.tabs.default;if(page.appStage?.uri!==uri)page.appStage=null},
  address(){if(el(browser.url))el(browser.url).value=uri},
  wait(){el(browser.stage)?.replaceChildren(browseMake('card',browseText('resolving',{uri})))},
  resolve(){return doc?null:(async()=>{doc=(await gql(browse.queries.resolve,{u:uri},(await browseKey()).options))?.resolveResource})()},
  local(){return !doc&&uri===foundation.uri?fetch(foundation.file).then(r=>r.json()).then(x=>{doc=x}):null},
  keep(){page.doc=doc||{uri,...missing}},
  visit(){if(visit)browseVisit(uri)},
  describe(){txt(browser.pill,browseText('resolvedPill',{doc}));txt(browser.proof,JSON.stringify(browseRecord('proof',{uri,doc,standard:browser.standard}),null,2))},
  show:renderBrowserSurface
 };
 await browseFlow(flows.open,steps);
 try{await browseFlow(flows.resolve,steps)}catch(error){page.doc={uri,kind:browse.failed,summary:error.message};renderBrowserSurface();}
}
async function openPersonalAppStage(address,meta=null){
 const uri=String(address||'').trim(),{browser,queries,stage:rules,flows}=browse,page=state.browser,route='#'+config.openRoutes.application;if(!uri)return;
 const stage=el(browser.stage);let key,options,media,exec,resolved,receipt,reply;
 const steps={
  select(){page.uri=uri;page.tab=config.display.reader.tabs.app},
  route(){if(location.hash!==route)location.hash=route},
  address(){if(el(browser.url))el(browser.url).value=uri},
  wait(){stage?.replaceChildren(browseMake('card',browseText('launching',{uri})))},
  async key(){({key,options}=await browseKey())},
  async run(){
   const call=(name,args)=>mcpCall('tools/call',{name,arguments:args},options);
   const [rendered,ran,found]=await Promise.all([call(rules.render,{prismUri:uri,accept:rules.accept}),call(rules.run,{uri}),page.doc?.uri===uri?{resolveResource:page.doc}:gql(queries.resolve,{u:uri},options).catch(()=>null)]);
   media=rendered?.structuredContent||rendered;exec=ran?.structuredContent||ran;resolved=found?.resolveResource;
  },
  emission(){verifyEmissionBeforeRender(media)},
  body(){browseStep('body',{media});receipt=media.emissionReceipt},
  model(){if(browseIs('compared',{exec,receipt}))browseStep('model',{exec,receipt})},
  async receipt(){
   reply=(await gql(queries.receipt,{r:receipt,c:media.bodyText,t:uri},options))?.verifyEmissionReceipt;
   try{browseStep('receipt',{reply})}catch(error){page.appStage=null;throw error}
  },
  resolve(){if(resolved)page.doc=resolved;else if(page.doc?.uri!==uri)page.doc={uri,kind:rules.kind,prism:exec?.prism||meta?.name||uri,modelKappa:exec?.modelKappa}},
  stage(){
   const currentState=rules.initial,stateName=browseState(exec,currentState);
   page.appStage={checkedMedia:browseIs('checked',{key,reply,receipt,uri,exec,digest:releaseDigest(UOR_TE.encode(media.bodyText)),staged:stageResult(exec,uri,exec?.modelKappa)}),uri,html:media.bodyText,receipt,exec,currentState,stateName,log:[browseText('loaded',{uri,exec,name:stateName})]};
  },
  visit(){browseVisit(uri)},
  describe(){txt(browser.pill,browseText('appPill',{exec}))},
  show:renderBrowserSurface
 };
 await browseFlow(flows.launch,steps);
 try{await browseFlow(flows.check,steps)}catch(error){stage?.replaceChildren(browseMake('card',browseText('appError',{error})))}
}
async function stepPersonalAppEvent(event,reset=null){
 const app=state.browser.appStage,{stage:rules,limits,flows}=browse;if(!app?.uri)return;
 const back=reset!=null,{uri,exec:before,stateName:from}=app,args=back?{uri,state:reset}:{uri,state:app.currentState,event};let key,options,exec,result;
 await browseFlow(flows.step,{
  async key(){({key,options}=await browseKey())},
  async run(){const answer=await mcpCall('tools/call',{name:rules.run,arguments:args},options);exec=answer?.structuredContent||answer;result=exec?.executionResult||{}},
  apply(){app.exec=exec;app.currentState=back?reset:result.nextState??app.currentState;app.stateName=back?browseState(exec,reset):result.nextStateName??String(app.currentState)},
  log(){app.log=[browseText(back?'reset':'stepped',{from,event,name:app.stateName}),...app.log].slice(0,limits.log)},
  show:renderBrowserSurface,
  observe(){stageAction(app,before,args,key)}
 });
}
