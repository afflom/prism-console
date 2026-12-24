async function openPersonalAppStage(address,meta=null){
 const uri=String(address||'').trim(),{browser,queries,stage:rules,flows}=browse,page=state.browser,route='#'+config.openRoutes.application;if(!uri)return;
 const ticket=openBrowserUri.active={},stage=el(browser.stage);let key,options,media,exec,resolved,receipt,reply;
 const steps={
  current(){if(openBrowserUri.active!==ticket)throw ticket},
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
  async confirm(){
   reply=(await gql(queries.receipt,{r:receipt,c:media.bodyText,t:uri},options))?.verifyEmissionReceipt;
  },
  receipt(){
   try{browseStep('receipt',{reply})}catch(error){if(rules.commit.clearOnReceiptFailure)page.appStage=null;throw error}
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
 try{await browseFlow(flows.check,steps)}catch(error){if(openBrowserUri.active===ticket)stage?.replaceChildren(browseMake('card',browseText('appError',{error})))}
}
async function stepPersonalAppEvent(event,reset=null){
 const app=state.browser.appStage,{stage:rules,limits,flows}=browse;if(!app?.uri)return;
 const back=reset!=null,{uri,exec:before,stateName:from}=app,args=back?{uri,state:reset}:{uri,state:app.currentState,event};let key,options,exec,result;
 const navigation=openBrowserUri.active,ticket=stepPersonalAppEvent.active={},rule=back?rules.commit.reset:rules.commit.advance;
 const current=()=>navigation===openBrowserUri.active&&ticket===stepPersonalAppEvent.active&&app===state.browser.appStage;
 try{await browseFlow(flows.step,{
  current(){if(!current())throw ticket},
  async key(){({key,options}=await browseKey())},
  async run(){const answer=await mcpCall('tools/call',{name:rules.run,arguments:args},options);exec=answer?.structuredContent||answer;result=exec?.executionResult||{}},
  apply(){app.exec=exec;app.currentState=back?reset:result[rule.state]??app.currentState;app.stateName=back?browseState(exec,reset):result[rule.name]??String(app.currentState)},
  log(){app.log=[browseText(rule.message,{from,event,name:app.stateName}),...app.log].slice(0,limits.log)},
  show:renderBrowserSurface,
  observe(){stageAction(app,before,args,key)}
 })}catch(error){if(current())throw error}
}
