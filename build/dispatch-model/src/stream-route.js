async function subscribeSource(address){
 const rules=browse.stream,input=String(address||''),uri=rules.trim?input.trim():input;
 if(rules.skipEmpty&&!uri)return;
 const pending=subscribeSource.pending??=new Map(),ticket={};
 if(rules.latest)pending.set(uri,ticket);
 let doc=null,stream;
 try{
  await browseFlow(browse.flows.subscribe,{
   async read(){
    for(const route of rules.routes){
     if(route.prefix&&!uri.startsWith(browse[route.prefix]))continue;
     if(route.via==='file'){
      const file=browseSource(uri);
      if(!file)continue;
      doc=await(await fetch(file)).json();
     }else if(route.via==='query'){
      const result=await gql(browse.queries[rules.query],{[route.variable]:uri});
      doc=result?.[rules.field];
      if(!doc&&rules.missing)doc=browseRecord(rules.missing,{uri});
     }else throw Error(route.via);
     return;
    }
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
