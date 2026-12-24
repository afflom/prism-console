function restore(signer){
 const {ready,selection,subject,store,separator}=browse.collection;
 this.pinStore=null;
 state[selection]=[];
 if(!browseIs(ready,signer))return;
 const account=signer[subject],namespace=account.split(separator).slice(0,browse.limits.namespace).join(separator);
 const legacy=browse.stores[store],owner=legacy+':'+account;
 try{
  const scoped=localStorage.getItem(owner);
  const raw=scoped??(account===namespace?localStorage.getItem(legacy):null);
  this.pinStore=owner;
  const keys=JSON.parse(raw??'[]');
  if(!Array.isArray(keys))return;
  for(const id of keys)if(typeof id==='string'&&(scoped!==null||id.startsWith(namespace+separator)))state[selection].push(id);
  if(scoped===null&&state[selection].length)localStorage.setItem(owner,JSON.stringify(state[selection]));
 }catch{}
}
