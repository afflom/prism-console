function extractStreamEntities(doc,uri){
 const rules=browse.stream,title=browseFirst(rules.title,doc,uri);
 const rows=rules.lists.map(name=>doc?.[name]).find(Array.isArray)??[];
 const entries=rows.flatMap(row=>rules.groups.flatMap(key=>key===null?[row]:Array.isArray(row?.[key])?row[key]:[]))
  .map(row=>normalizeTypedItem(row,title,uri));
 return browseRecord(rules.record,{title,uri,entries});
}
async function subscribeSource(address){
 const uri=String(address||'').trim();
 if(!uri)return;
 const rules=browse.stream,pending=subscribeSource.pending??=new Map(),ticket={};
 if(rules.latest)pending.set(uri,ticket);
 let doc=null,stream;
 try{
  await browseFlow(browse.flows.subscribe,{
   async read(){
    const file=browseSource(uri);
    if(file)doc=await(await fetch(file)).json();
    else if(uri.startsWith(browse.scheme))doc=(await gql(browse.queries[rules.query],{u:uri}))?.[rules.field]||browseRecord(rules.missing,{uri});
   },
   check(){
    if(rules.latest&&pending.get(uri)!==ticket)throw ticket;
    browseStep(rules.check,{doc,uri});
   },
   keep(){
    stream=extractStreamEntities(doc,uri);
    const next=state[rules.items].filter(old=>old[rules.key]!==stream[rules.key]);
    if(rules.position==="first")next.unshift(stream);else next.push(stream);
    state[rules.items]=next;
   },
   store(){browseStore(rules.storage,state[rules.items])},
   tell(){pushNotification(rules.event,browseText(rules.message,{stream}))},
   show:renderExplorer
  });
  return stream;
 }catch(error){
  if(error!==ticket)throw error;
 }finally{
  if(pending.get(uri)===ticket)pending.delete(uri);
 }
}
