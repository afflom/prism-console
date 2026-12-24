async function openPersonalAppStage(address,meta=null){
 const {browser,queries,stage:rules,flows}=browse,p=rules.ports,input=String(address||''),uri=p.trim?input.trim():input;
 if(p.skipEmpty&&!uri)return;
 const page=state.browser,route='#'+config.openRoutes[p.route],ticket=openBrowserUri.active={},stage=el(browser.stage);
 let key,options,media,exec,resolved,receipt,reply;
 const steps={
  current(){if(openBrowserUri.active!==ticket)throw ticket},
  select(){page.uri=uri;page.tab=config.display.reader.tabs[p.tab]},
  route(){if(location.hash!==route)location.hash=route},
  address(){if(el(browser.url))el(browser.url).value=uri},
  wait(){stage?.replaceChildren(browseMake('card',browseText(p.wait,{uri})))},
  async key(){({key,options}=await browseKey())},
  async run(){
   const call=(name,record)=>mcpCall(p.method,{name,arguments:browseRecord(record,{uri,rules})},options);
   const [rendered,ran,found]=await Promise.all([
    call(rules.render,p.render),call(rules.run,p.start),
    browseIs(p.reuse,{doc:page.doc,uri})?{[p.resolved]:page.doc}:
     gql(queries[p.resolveQuery],browseRecord(p.resolve,{uri}),options).catch(()=>null)
   ]);
   media=rendered?.[p.content]||rendered;
   exec=ran?.[p.content]||ran;
   resolved=found?.[p.resolved];
  },
  emission(){verifyEmissionBeforeRender(media)},
  body(){browseStep(p.mediaStep,{media});receipt=media[p.receipt]},
  model(){if(browseIs(p.compare,{exec,receipt}))browseStep(p.comparisonStep,{exec,receipt})},
  async confirm(){
   const args=browseRecord(p.confirm,{receipt,body:media[p.body],uri});
   reply=(await gql(queries[p.receiptQuery],args,options))?.[p.verified];
  },
  receipt(){
   try{browseStep(p.verificationStep,{reply})}catch(error){if(rules.commit.clearOnReceiptFailure)page.appStage=null;throw error}
  },
  resolve(){
   if(resolved)page.doc=resolved;
   else if(!browseIs(p.reuse,{doc:page.doc,uri}))page.doc=browseRecord(p.fallback,{uri,rules,exec,meta});
  },
  stage(){
   const initial=rules.initial,name=browseState(exec,initial),body=media[p.body];
   const checked=browseIs(p.checked,{key,reply,receipt,uri,exec,digest:releaseDigest(UOR_TE.encode(body)),staged:stageResult(exec,uri,exec?.modelKappa)});
   page.appStage=browseRecord(p.stage,{checked,uri,body,receipt,exec,initial,name,log:[browseText(p.loaded,{uri,exec,name})]});
  },
  visit(){browseVisit(uri)},
  describe(){txt(browser.pill,browseText(p.pill,{exec}))},
  show:renderBrowserSurface
 };
 await browseFlow(flows.launch,steps);
 try{await browseFlow(flows.check,steps)}catch(error){if(openBrowserUri.active===ticket)stage?.replaceChildren(browseMake('card',browseText(p.error,{error})))}
}
async function stepPersonalAppEvent(event,reset=null){
 const app=state.browser.appStage,{stage:rules,limits,flows}=browse;if(!app?.uri)return;
 const p=rules.ports,{uri,exec:before,stateName:from}=app,rule=reset!=null?rules.commit.reset:rules.commit.advance;
 const args=browseRecord(rule.args,{uri,app,event,reset});
 let key,options,exec,result;
 const navigation=openBrowserUri.active,ticket=stepPersonalAppEvent.active={};
 const current=()=>navigation===openBrowserUri.active&&ticket===stepPersonalAppEvent.active&&app===state.browser.appStage;
 try{await browseFlow(flows.step,{
  current(){if(!current())throw ticket},
  async key(){({key,options}=await browseKey())},
  async run(){
   const answer=await mcpCall(p.method,{name:rules.run,arguments:args},options);
   exec=answer?.[p.content]||answer;
   result=exec?.[p.result]||{};
  },
  apply(){
   const requested=rule.source==='requested';
   app.exec=exec;
   app.currentState=requested?reset:result[rule.state]??app.currentState;
   app.stateName=requested?browseState(exec,reset):result[rule.name]??String(app.currentState);
  },
  log(){app.log=[browseText(rule.message,{from,event,name:app.stateName}),...app.log].slice(0,limits.log)},
  show:renderBrowserSurface,
  observe(){stageAction(app,before,args,key)}
 })}catch(error){if(current())throw error}
}
