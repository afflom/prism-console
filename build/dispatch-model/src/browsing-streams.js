function normalizeTypedItem(row,stream,source){
 const type=String(row?.['@type']||row?.type||streamTypes.defaultType),{item}=browse;
 const category=APP_STREAM_TYPES.has(type)||row?.kind===streamTypes.appKind?streamTypes.appCategory:MEDIA_STREAM_TYPES.has(type)?streamTypes.mediaCategory:streamTypes.defaultCategory;
 return{id:row?.id||row?.uri||String(Math.random()),type,category,name:row?.name||row?.title||row?.uri||item.name,uri:row?.uri||row?.url||source,route:row?.route||null,summary:row?.summary||row?.description||'',mediaUrl:row?.contentUrl||row?.mediaUrl||null,discoveredVia:stream,sourceUri:source,kappa:row?.kappa||item.kappa};
}
function extractStreamEntities(doc,source){
 const streamTitle=doc?.title||doc?.name||source,rows=[doc?.items,doc?.orderedItems].find(Array.isArray)??[];
 const entries=rows.flatMap(row=>[row,...browse.nested.flatMap(name=>Array.isArray(row?.[name])?row[name]:[])]).map(row=>normalizeTypedItem(row,streamTitle,source));
 return{streamTitle,sourceUri:source,entries};
}
async function subscribeSource(address){
 const uri=String(address||'').trim(),{foundation,fetched,queries}=browse;
 if(!uri)return;
 const file=uri===foundation.uri||uri.endsWith(foundation.file)?foundation.file:fetched.some(start=>uri.startsWith(start))?uri:null;
 let doc=null;
 if(file)doc=await(await fetch(file)).json();
 else if(uri.startsWith(browse.scheme))doc=(await gql(queries.resolve,{u:uri}))?.resolveResource||{title:uri,items:[]};
 browseStep('stream',{doc,uri});
 const stream=extractStreamEntities(doc,uri);
 state.subscriptions=[stream,...state.subscriptions.filter(row=>row.sourceUri!==uri)];
 browseStore('streams',state.subscriptions);
 pushNotification('stream',browseText('subscribed',{stream}));renderExplorer();
 return stream;
}
function renderMediaStage(item){
 const {media,browser}=browse,stage=el(browser.stage);
 if(!stage)return;
 const kind=item.mediaUrl&&media.kinds.find(name=>streamTypes[name].includes(item.type))||undefined;
 stage.replaceChildren(...browseView('media',item.uri,{item,kind,summary:item.summary||JSON.stringify(item)}));
 state.browser.uri=item.uri;state.browser.doc=item;
 if(el(browser.url))el(browser.url).value=item.uri;
 txt(browser.pill,browseText('mediaPill',{item}));
 el(browser.proof).textContent=JSON.stringify(Object.fromEntries(media.proof.map(name=>[name,item[name]])),null,2);
 location.hash='#'+config.openRoutes.media;
}
let activeMediaEl=null;
function syncMediaSession(name,element){
 const {slot,label}=browse.media;
 activeMediaEl=element;
 if(el(slot))el(slot).hidden=false;
 txt(label,browseText('playing',{name}));
 try{if('mediaSession'in navigator)navigator.mediaSession.metadata=new MediaMetadata({title:name});}catch{}
}
function renderExplorer(){
 const {explorer}=browse,list=el(explorer.list),{subscriptions,explorerCategory:chosen}=state;
 if(!list)return;
 const search=String(state.explorerSearch||'').trim().toLowerCase();
 if(!subscriptions.length)list.replaceChildren(...browseView('noStreams'));
 else if(chosen===explorer.streams)list.replaceChildren(...subscriptions.flatMap(stream=>browseView('stream',stream.sourceUri,{stream})));
 else{
  const rows=subscriptions.flatMap(stream=>stream.entries).filter(item=>(chosen===explorer.all||item.category.toLowerCase()===chosen)&&(!search||explorer.fields.some(field=>item[field].toLowerCase().includes(search))));
  list.replaceChildren(...rows.length?rows.flatMap(item=>browseView('entry',item.uri,{item,app:item.category===streamTypes.appCategory,installed:state.installedPrisms.some(app=>app.uri===item.uri)})):browseView('noMatches'));
 }
}
function extractUorUris(value,found=new Set()){
 const {scheme,separator}=browse;
 if(typeof value==='string'){
  for(const part of value.split(separator)){const uri=part.trim();if(uri.startsWith(scheme))found.add(uri);}
 }else if(Array.isArray(value))for(const part of value)extractUorUris(part,found);
 else if(value&&typeof value==='object')for(const [key,part] of Object.entries(value)){extractUorUris(key,found);extractUorUris(part,found);}
 return[...found];
}
function mkUorBtn(uri,label){return browseView('link',uri,{label})[0];}
