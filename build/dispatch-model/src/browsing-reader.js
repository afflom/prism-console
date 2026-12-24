function renderValNode(value){
 const {scheme,separator,limits}=browse,linked=x=>typeof x==='string'&&x.startsWith(scheme);
 if(linked(value))return mkUorBtn(value);
 if(typeof value==='string'&&value.includes(separator+scheme)){
  const box=mkEl('div','inline-row');
  for(const part of value.split(separator).map(x=>x.trim()).filter(Boolean))box.append(linked(part)?mkUorBtn(part):mkEl('span','pill',part));
  return box;
 }
 if(Array.isArray(value)){
  const box=mkEl('div','reader-list');
  for(const part of value.slice(0,limits.list)){
   const row=mkEl('div','reader-list-item');
   if(linked(part))row.append(mkUorBtn(part));
   else if(part&&typeof part==='object'){
    row.textContent=String(part.title||part.name||part.id||part.uri||JSON.stringify(part).slice(0,limits.listText));
    if(part.uri&&linked(String(part.uri)))row.append(' ',mkUorBtn(part.uri,browse.texts.open));
   }else row.textContent=String(part);
   box.append(row);
  }
  if(value.length>limits.list)box.append(mkEl('span','muted',browseText('more',{count:value.length-limits.list})));
  return box;
 }
 if(value&&typeof value==='object'){
  const box=mkEl('div','kv-nested');
  for(const [name,part] of Object.entries(value).slice(0,limits.pairs)){
   const row=mkEl('div','kv-subrow');
   row.append(mkEl('strong','',browseText('pair',{name})),linked(part)?mkUorBtn(part):mkEl('span','',typeof part==='object'?JSON.stringify(part).slice(0,limits.pairText):String(part)));
   box.append(row);
  }
  return box;
 }
 return mkEl('span','',String(value??''));
}
function browseVisit(uri){
 const page=state.browser;
 if(page.history[page.cursor]===uri)return;
 page.history=[...page.history.slice(0,page.cursor+1),uri];page.cursor=page.history.length-1;
}
function browseLinks(name,uris,uri,facts={}){
 const slots={},view=browseView(name,uri,facts,slots);
 slots.links.append(...uris.map(link=>mkUorBtn(link)));
 return view;
}
function browseCards(view,rows,names,kind,title=''){
 const grid=mkEl('div','reader-grid');
 for(const row of rows.slice(0,config.display.reader.limit)){
  const slots={},card=browseView(view,row.uri,{kind:browseFirst(names.kind,row,kind),title:browseFirst(names.title,row,title),summary:browseFirst(names.summary,row)},slots);
  if(row.uri)slots.card.append(mkUorBtn(row.uri));
  grid.append(...card);
 }
 return grid;
}
function browseSpecs(doc){
 const {lists,indexes}=browse;
 if(![...lists,...indexes.map(([name])=>name)].some(name=>Array.isArray(doc[name])))return null;
 const [first,second]=indexes.map(([name,base,start])=>()=>(doc[name]||[]).map(id=>({id,uri:base+(start?id.replace(start,''):id)})));
 const rows=browseFirst(lists,doc,null)||first();
 return rows.length?rows:second();
}
function renderBrowserSurface(){
 const {browser,limits,words}=browse,stage=el(browser.stage),{reader}=config.display,{tabs}=reader;
 if(!stage)return;
 const page=state.browser,{uri,doc,tab}=page,save=el(browser.save);
 if(el(browser.url)&&uri)el(browser.url).value=uri;
 if(el(browser.back))el(browser.back).disabled=page.cursor<=0;
 if(el(browser.forward))el(browser.forward).disabled=page.cursor>=page.history.length-1;
 if(save){
  const saved=Boolean(uri&&state.places.some(place=>place.uri===uri));
  save.textContent=browseText('saved',{saved});save.setAttribute('aria-pressed',String(saved));
 }
 for(const [id,name] of browser.tabs)el(id)?.setAttribute('aria-pressed',String(tab===name));
 if(!uri||!doc){stage.replaceChildren(...browseLinks('start',browser.starts));return;}
 if(tab===tabs.app){
  const app=page.appStage;
  if(app?.uri!==uri){void openPersonalAppStage(uri,doc);return;}
  const slots={},view=browseView('app',uri,{stage:app,log:(app.log||[]).join('\n')},slots);
  slots.events.append(...Object.keys(app.exec?.umlEventIndex||{}).flatMap(name=>browseView('event',uri,{name})));
  stage.replaceChildren(...view);
  return;
 }
 if(tab===tabs.source){stage.replaceChildren(...browseView('source',uri,{json:JSON.stringify(doc,null,2)}));return;}
 const links=extractUorUris(doc).filter(link=>link!==uri),count=links.length;
 if(tab===tabs.links){stage.replaceChildren(...browseLinks('links',links,uri,{count}));return;}
 const names=browse.reader,facts={doc,reader};
 const parts=browseView('hero',uri,{doc,kind:browseFirst(names.kind,doc,words.kind),title:browseFirst(names.title,doc,uri),summary:browseFirst(names.summary,doc),version:browseFirst(names.version,doc),app:['application','modeled','named'].some(rule=>browseIs(rule,facts))});
 const rows=reader.collections.map(name=>doc[name]).find(Array.isArray),specs=rows?.length?null:browseSpecs(doc);
 if(rows?.length)parts.push(browseCards('item',rows,browse.items,words.item,words.itemTitle));
 else if(specs)parts.push(browseCards('spec',specs,browse.specs,words.spec));
 const fields=Object.entries(doc).filter(([name,value])=>!reader.skip.includes(name)&&value!=null&&value!=='');
 if(fields.length){
  const grid=mkEl('div','kv-grid');
  for(const [name,value] of fields.slice(0,limits.fields)){const slots={},view=browseView('field',uri,{name},slots);slots.card.append(renderValNode(value));grid.append(...view);}
  parts.push(grid);
 }
 if(count)parts.push(...browseLinks('related',links.slice(0,limits.related),uri,{count}));
 stage.replaceChildren(...parts);
}
async function openBrowserUri(address,remember=true,given=null,move=true){
 const uri=String(address||'').trim(),{browser,foundation,missing}=browse,page=state.browser,route='#'+config.openRoutes.uri;
 if(!uri)return;
 if(move&&location.hash!==route)location.hash=route;
 page.uri=uri;page.tab=config.display.reader.tabs.default;
 if(page.appStage?.uri!==uri)page.appStage=null;
 if(el(browser.url))el(browser.url).value=uri;
 el(browser.stage)?.replaceChildren(mkEl('div','reader-card',browseText('resolving',{uri})));
 try{
  let doc=given;
  if(!doc){
   doc=(await gql(browse.queries.resolve,{u:uri},(await browseKey()).options))?.resolveResource;
   if(!doc&&uri===foundation.uri)doc=await fetch(foundation.file).then(file=>file.json());
  }
  page.doc=doc||{uri,...missing};
  if(remember)browseVisit(uri);
  txt(browser.pill,browseText('resolvedPill',{doc}));
  txt(browser.proof,JSON.stringify({uri,kind:doc?.kind,kappa:doc?.kappa,standard:doc?.source||doc?.adrStandard||browser.standard},null,2));
  renderBrowserSurface();
 }catch(error){page.doc={uri,kind:browse.failed,summary:error.message};renderBrowserSurface();}
}
function resolveOmniboxUri(address){return openBrowserUri(address,true,null,true);}
async function openPersonalAppStage(address,meta=null){
 const uri=String(address||'').trim(),{browser,queries,stage:rules}=browse,page=state.browser,route='#'+config.openRoutes.application;
 if(!uri)return;
 page.uri=uri;page.tab=config.display.reader.tabs.app;
 if(location.hash!==route)location.hash=route;
 if(el(browser.url))el(browser.url).value=uri;
 const stage=el(browser.stage);
 stage?.replaceChildren(mkEl('div','reader-card',browseText('launching',{uri})));
 try{
  const {key,options}=await browseKey(),call=(name,args)=>mcpCall('tools/call',{name,arguments:args},options);
  const [rendered,ran,resolved]=await Promise.all([call(rules.render,{prismUri:uri,accept:rules.accept}),call(rules.run,{uri}),
   page.doc?.uri===uri?{resolveResource:page.doc}:gql(queries.resolve,{u:uri},options).catch(()=>null)]);
  const media=rendered?.structuredContent||rendered,exec=ran?.structuredContent||ran;
  verifyEmissionBeforeRender(media);
  browseStep('body',{media});
  const receipt=media.emissionReceipt;
  if(browseIs('compared',{exec,receipt}))browseStep('model',{exec,receipt});
  const reply=(await gql(queries.receipt,{r:receipt,c:media.bodyText,t:uri},options))?.verifyEmissionReceipt;
  try{browseStep('receipt',{reply});}catch(error){page.appStage=null;throw error;}
  if(resolved?.resolveResource)page.doc=resolved.resolveResource;
  else if(page.doc?.uri!==uri)page.doc={uri,kind:rules.kind,prism:exec?.prism||meta?.name||uri,modelKappa:exec?.modelKappa};
  const currentState=rules.initial,stateName=browseState(exec,currentState);
  page.appStage={checkedMedia:browseIs('checked',{key,reply,receipt,uri,exec,digest:releaseDigest(UOR_TE.encode(media.bodyText)),staged:stageResult(exec,uri,exec?.modelKappa)}),
   uri,html:media.bodyText,receipt,exec,currentState,stateName,log:[browseText('loaded',{uri,exec,name:stateName})]};
  browseVisit(uri);
  txt(browser.pill,browseText('appPill',{exec}));renderBrowserSurface();
 }catch(error){stage?.replaceChildren(mkEl('div','reader-card',browseText('appError',{error})));}
}
function browseState(exec,index){return Object.entries(exec?.umlStateIndex||{}).find(([,value])=>value===index)?.[0]||String(index);}
async function stepPersonalAppEvent(event,reset=null){
 const app=state.browser.appStage,{stage:rules,limits}=browse;
 if(!app?.uri)return;
 const {key,options}=await browseKey(),{uri,exec:before,stateName:from}=app,back=reset!=null;
 const args=back?{uri,state:reset}:{uri,state:app.currentState,event};
 const answer=await mcpCall('tools/call',{name:rules.run,arguments:args},options),exec=answer?.structuredContent||answer,result=exec?.executionResult||{};
 app.exec=exec;app.currentState=back?reset:result.nextState??app.currentState;
 app.stateName=back?browseState(exec,reset):result.nextStateName??String(app.currentState);
 app.log=[browseText(back?'reset':'stepped',{from,event,name:app.stateName}),...app.log].slice(0,limits.log);
 renderBrowserSurface();stageAction(app,before,args,key);
}
