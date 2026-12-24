function renderHome(){
 const hour=new Date().getHours(),{home}=browse,{display}=config,{subscriptions}=state;
 const greeting=display.greeting.find(row=>hour<row.until).text;
 renderAccountProgress();
 const facts={greeting,name:state.profile.displayName||home.name,version:state.lastWorkspace?.version,streams:subscriptions.length,total:subscriptions.reduce((sum,stream)=>sum+stream.entries.length,0),places:state.places.length};
 for(const [name,id] of Object.entries(home.ids))txt(id,browseText(name,facts));
 el(home.links)?.replaceChildren(...state.places.flatMap(place=>browseView('homeLink',place.uri,{place})));
 el(home.apps)?.replaceChildren(...state.installedPrisms.filter(app=>app.pinned&&!display.homeExclude.includes(app.id)).flatMap(app=>browseView('homeApp',app.uri,{app})));
}
function renderDockPinned(){
 el(browse.home.dock)?.replaceChildren(...state.installedPrisms.filter(app=>app.pinned&&!config.display.dockExclude.includes(app.id)).flatMap(app=>browseView('dockApp',app.uri,{app,route:'#'+state.route})));
}
function savePersonalPins(){
 state.personalPins=state.installedPrisms.filter(app=>app.personal&&app.pinned).map(app=>app.uri);
 browseStore('pins',state.personalPins);
}
function mergePersonalPrisms(rows){
 const found=new Map(),{personal}=browse;
 for(const row of rows||[]){
  const uri=row?.uri;
  if(!uri)continue;
  const known=state.installedPrisms.find(app=>app.uri===uri);
  found.set(uri,{id:journeyText(personal.id,{uri}),name:browseFirst(personal.name,row,uri.split('/').pop()),uri,version:row.version||personal.version,visibility:row.visibility||personal.visibility,sealed:Boolean(row.sealed),route:personal.route,launchMode:personal.launchMode,personal:true,group:personal.group,pinned:known?Boolean(known.pinned):state.personalPins.includes(uri),builtIn:false});
 }
 state.installedPrisms=[...state.installedPrisms.filter(app=>!app.personal),...found.values()];
 renderDrawer(el(browse.drawer.search)?.value||'');renderDockPinned();renderHome();renderSettingsFavorites();
}
async function syncPersonalPrismsIntoDrawer(){
 const signer=browseSigner();
 if(!browseIs('member',signer)){
  state.installedPrisms=state.installedPrisms.filter(app=>!app.personal);
  renderDrawer(el(browse.drawer.search)?.value||'');
  return[];
 }
 const ns=signer.subject.split('/').slice(0,3).join('/'),{key,options}=await browseKey();
 const answer=await gql(browse.queries.personal,{ns,dk:key},{...options,requireAuth:true}),rows=answer?.namespacePrisms?.containers;
 const list=Array.isArray(rows)?rows:[];
 mergePersonalPrisms(list);
 return list;
}
function mkDrawerCard(app){
 return browseView('drawerApp',app.uri,{app,badge:app.name.slice(0,2).toUpperCase(),capability:drawerCapability(app.launchMode),journey:drawerJourney(app.launchMode)})[0];
}
function renderDrawer(search=''){
 const {drawer}=browse,wanted=search.trim().toLowerCase(),[box,group]=drawer.details;
 const apps=state.installedPrisms.filter(app=>!wanted||drawer.fields.some(field=>app[field].toLowerCase().includes(wanted)));
 const of=name=>apps.filter(app=>prismGroupOf(app)===name);
 for(const [id,name,empty] of drawer.groups){
  const rows=of(name);
  el(id)?.replaceChildren(...rows.length||!empty?rows.map(mkDrawerCard):browseView(empty));
 }
 if(el(box))el(box).open=Boolean(wanted&&of(group).length);
}
function openDrawer(){
 const {panel,toggle,search}=browse.drawer,drawer=el(panel);
 if(!drawer)return;
 state.drawerReturnFocus=document.activeElement;drawer.hidden=false;
 el(toggle)?.setAttribute('aria-expanded','true');renderDrawer(el(search)?.value||'');
 syncPersonalPrismsIntoDrawer().catch(()=>{});el(search)?.focus();
}
function closeDrawer(){
 const {panel,toggle}=browse.drawer,drawer=el(panel);
 if(!drawer||drawer.hidden)return;
 drawer.hidden=true;el(toggle)?.setAttribute('aria-expanded','false');state.drawerReturnFocus?.focus?.();
}
function browseText(name,facts){return journeyText(browse.texts[name],facts);}
function browseIs(name,facts){return journeyIs(browse.rules[name],facts);}
function browseStep(name,facts){
 const [why,...rules]=browse.steps[name];
 requireMatch(rules.length&&journeyIs(rules,facts),journeyText(why,facts));
}
function browseFirst(paths,row,other=''){
 for(const path of paths){const value=graphValue(row,path);if(value)return value;}
 return other;
}
function browseNode(node){
 const [line,...rest]=[node].flat(),more=rest[0]&&rest[0].constructor===Object?rest.shift():{},[head,...text]=line.split('|'),[tag,className]=head.split('.');
 return [tag,{...tag==='button'?{type:'button'}:{},...className?{className}:{},...text.length?{text:text.join('|')}:{},...more},...rest.map(browseNode)];
}
function browseView(name,uri,facts,slots={}){
 const view=browse.views[name],{nodes=view,set=[]}=view,all={...facts,uri};
 const built=nodes.flatMap(node=>journeyView(browseNode(node),all,slots));
 for(const [slot,attribute,text,when] of set)if(!when||journeyIs(when,all))slots[slot].setAttribute(attribute,journeyText(text,all));
 for(const [line,button] of Object.entries(slots)){
  const [goal,step,pattern,capability,journey]=line.split(' ').map(text=>journeyText(text,all));
  if(step)bindButtonData(button,goal,step,uri,browse.patterns+pattern,capability,journey);
 }
 return built;
}
function browseStore(key,value){try{localStorage.setItem(browse.stores[key],JSON.stringify(value));}catch{}}
function browseSigner(){return {locked:Boolean(state.sessionLocked),unissued:Boolean(state.custodyUnissued),subject:state.issuance?.certificate?.subject,signer:Boolean(state.custody?.keyPair?.privateKey)};}
async function browseKey(){
 const key=browseIs('signer',browseSigner())?await deriveDraftKey().catch(()=>null):null;
 return {key,options:{requireAuth:Boolean(key),headers:key?{[browse.draftHeader]:key}:{}}};
}
