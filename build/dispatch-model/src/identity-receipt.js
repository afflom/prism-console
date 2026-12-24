// The authenticated, same-origin worker verifies authority signatures.
// Bind its reply to this request and the installed observation policy.
function identityReceipt(r,nonce,hash){
 const p=identityPolicy,t=r.verifiedAt,now=Math.floor(Date.now()/1000);
 const bytes=(s,n)=>typeof s==='string'&&s.length===Math.ceil(n*4/3)&&b64u(b64uD(s))===s;
 if(r.nonce!==nonce||r.principal!==hash||!bytes(r.challenge,32)||!Number.isSafeInteger(t)||t>now||
    !/^[a-f0-9]{64}$/.test(r.revision)||typeof r.revision!=='string'||
    typeof r.peer!=='string'||!/^uor:\/\/[a-z0-9][a-z0-9.-]{0,127}\/(?:prisms\/)?user$/.test(r.peer)||
    r.peer.split('/')[2]===p.local.split('/')[2]||!Array.isArray(r.statements)||r.statements.length!==p.observations.length)return false;
 return p.observations.every((role,i)=>{
   const item=r.statements[i],a=item.payload;
   if(!Array.isArray(a)||a.length!==12||!bytes(item.signature,64))return false;
   const [type,aud,ns,uri,step,q,c,k,v,status,start,end]=a;
   return type===p.type&&aud===p.audience&&ns===p.namespace&&uri===(role==='peer'?r.peer:p[role])&&
     step===i&&q===nonce&&c===r.challenge&&k===hash&&v===r.revision&&status==='active'&&
     Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start<=t&&end>now&&end-start<=p.maxAgeSeconds;
 });
}
