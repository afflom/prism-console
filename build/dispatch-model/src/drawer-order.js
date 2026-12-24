function savePersonalPins(){
 const {items,selection,key,keep,store}=browse.collection,keys=[];
 for(const app of state[items])if(browseIs(keep,{app}))keys.push(app[key]);
 state[selection]=keys;
 browseStore(store,keys);
}
const drawerRequest={
 next:0,merged:0,
 enter(){
  const {credential,scope}=browse.collection,signer=browseSigner(),key=state.custody?.[credential]||state.custody;
  const changed=this.signer&&(!sameRecord(this.signer,signer)||this.key!==key);
  this.signer=signer;
  this.key=key;
  if(changed){
   this.page=null;
   el(scope.list)?.replaceChildren();
   const status=el(scope.status);
   if(status)status.textContent='';
   mergePersonalPrisms([]);
  }
  return ++this.next;
 }
};
function mergePersonalPrisms(rows,refresh=browse.flows[browse.collection.refresh],request=++drawerRequest.next){
 if(request<=drawerRequest.merged||browse.collection.order!=='success'&&request!==drawerRequest.next)return;
 const {items,key,retain,record,flag,selection,separator}=browse.collection;
 const found=new Map(),current=new Map(),kept=[];
 for(const row of state[items]){
  if(!current.has(row[key]))current.set(row[key],row);
  if(journeyIs(retain,row))kept.push(row);
 }
 for(const app of rows||[]){
  const id=app?.[key];
  if(!id)continue;
  const prior=current.get(id),known=prior&&{[flag]:Boolean(prior[flag])};
  found.set(id,browseRecord(record,{app,known,stored:state[selection].includes(id),segment:id.split(separator).pop()}));
 }
 drawerRequest.merged=request;
 state[items]=[...kept,...found.values()];
 browseFlow(refresh,{drawer(){renderDrawer(el(browse.drawer.search)?.value||'')},dock:renderDockPinned,home:renderHome,favorites:renderSettingsFavorites});
}
async function syncPersonalPrismsIntoDrawer(){
 const request=drawerRequest.enter(),signer=browseSigner(),custody=state.custody,field=browse.collection.credential,raw=custody?.[field];
 const {ready,subject,separator,query,variables:[address,credential],result,clear}=browse.collection;
 if(!browseIs(ready,signer)){mergePersonalPrisms([],clear,request);return[];}
 const current=()=>request>drawerRequest.merged&&(raw?state.custody?.[field]===raw:state.custody===custody)&&sameRecord(browseSigner(),signer);
 const ns=signer[subject].split(separator).slice(0,browse.limits.namespace).join(separator),{key,options}=await browseKey();
 if(!current())return[];
 const answer=await gql(browse.queries[query],{[address]:ns,[credential]:key},{...options,requireAuth:true});
 if(!current())return[];
 const values=graphValue(answer,result),rows=Array.isArray(values)?values:[];
 mergePersonalPrisms(rows,undefined,request);
 return rows;
}
