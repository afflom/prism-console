function savePersonalPins(){
 const {items,selection,key,keep,retain,credential}=browse.collection;
 const owner=drawerRequest.pinStore;
 if(!owner||!sameRecord(drawerRequest.signer,browseSigner())||drawerRequest.key!==(state.custody?.[credential]||state.custody))return;
 const keys=new Set(state[selection]);
 for(const app of state[items]){
  if(journeyIs(retain,app))continue;
  if(browseIs(keep,{app}))keys.add(app[key]);
  else keys.delete(app[key]);
 }
 state[selection]=[...keys];
 try{localStorage.setItem(owner,JSON.stringify(state[selection]))}catch{}
}
const drawerRequest={
 next:0,merged:0,
 enter(){
  const {credential,scope}=browse.collection,signer=browseSigner(),key=state.custody?.[credential]||state.custody;
  const changed=this.signer&&(!sameRecord(this.signer,signer)||this.key!==key);
  if(!this.signer||changed)this.restore(signer);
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
 },
 restore(signer){
  const {ready,selection,subject,store,separator}=browse.collection;
  this.pinStore=null;
  state[selection]=[];
  if(!browseIs(ready,signer))return;
  const account=signer[subject],prefix=account.split(separator).slice(0,browse.limits.namespace).join(separator)+separator;
  const legacy=browse.stores[store],owner=legacy+':'+account;
  try{
   const scoped=localStorage.getItem(owner),claim=legacy+':migration:'+prefix;
   const keys=JSON.parse(scoped??(localStorage.getItem(claim)===null?localStorage.getItem(legacy):null)??'[]');
   if(!Array.isArray(keys))return;
   for(const id of keys)if(typeof id==='string'&&(scoped!==null||id.startsWith(prefix)))state[selection].push(id);
   if(scoped===null&&state[selection].length){
    localStorage.setItem(owner,JSON.stringify(state[selection]));
    localStorage.setItem(claim,account);
   }
   this.pinStore=owner;
  }catch{}
 },
 session(locked){
  if(locked)this.enter();
  else if(this.signer?.locked){syncPersonalPrismsIntoDrawer().catch(()=>{});void refreshPersonalNamespacePrisms()}
 }
};
