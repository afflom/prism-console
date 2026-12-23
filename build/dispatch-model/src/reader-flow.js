async function openBrowserUri(address,visit=true,given=null,move=true){
 const {browser,foundation,missing,flows,reader}=browse,rules=reader.navigation;
 const input=String(address||''),uri=rules.trim?input.trim():input;
 if(rules.skipEmpty&&!uri)return;
 const page=state.browser,route='#'+config.openRoutes[rules.route],ticket=openBrowserUri.active={};
 let doc=given;
 const steps={
  route(){if(move&&location.hash!==route)location.hash=route},
  select(){
   page.uri=uri;
   page.tab=config.display.reader.tabs[reader.tabs.start];
   if(browseIs(rules.clear,{app:page.appStage,uri}))page.appStage=null;
  },
  address(){if(el(browser.url))el(browser.url).value=uri},
  wait(){el(browser.stage)?.replaceChildren(browseMake('card',browseText('resolving',{uri})))},
  current(){if(openBrowserUri.active!==ticket)throw ticket},
  resolve(){
   if(!browseIs(rules.lookup,{doc,uri}))return;
   return (async()=>{doc=(await gql(browse.queries[rules.query],{[rules.variable]:uri},(await browseKey()).options))?.[rules.field]})();
  },
  local(){
   if(!browseIs(rules.fallback,{doc,uri,foundation}))return;
   return fetch(foundation.file).then(r=>r.json()).then(value=>{doc=value});
  },
  keep(){page.doc=doc||{uri,...missing}},
  visit(){if(visit)browseVisit(uri)},
  describe(){txt(browser.pill,browseText('resolvedPill',{doc}));txt(browser.proof,JSON.stringify(browseRecord('proof',{uri,doc,standard:browser.standard}),null,2))},
  show:renderBrowserSurface
 };
 await browseFlow(flows.open,steps);
 try{await browseFlow(flows.resolve,steps)}catch(error){
  if(openBrowserUri.active!==ticket)return;
  page.doc={uri,kind:browse.failed,summary:error.message};renderBrowserSurface();
 }
}
function resolveOmniboxUri(address){
 const {visit,move}=browse.reader.navigation.omnibox;
 return openBrowserUri(address,visit,null,move);
}
