// Publisher-pinned public keys and grant-aware readers are private deployment
// bindings. A caller cannot choose a peer, a subject or a trust anchor.
const INTEROP=__INTEROP_MODEL__;
async function projectionActor(kernel,cidPath,authorization){
 const url=new URL('/graphql',INTEROP.audience);
 async function read(query,variables={}){
   const request=new Request(url,{method:'POST',headers:{authorization,'content-type':'application/json'},
     body:JSON.stringify({query,variables})});
   const response=await runKernelRequest(kernel,cidPath,request,url,true);
   if(!response.ok)throw Error();
   const {data,errors}=await response.json();
   if(errors?.length)throw Error();
   return data;
 }
 const actor=(await read('{ whoAmI }')).whoAmI;
 if(actor?.authenticated!==true||!actor.uri)throw Error();
 const account=(await read('{ userAccount }')).userAccount?.account;
 if(account?.subject!==actor.uri||(account.revoked!==undefined&&account.revoked!==false)||!account.publicKeyRaw)throw Error();
 const uri=actor.uri+'/profile',profile=(await read('query($u:String!){resolveResource(uri:$u)}',{u:uri})).resolveResource;
 if(profile?.uri!==uri||profile.subject!==actor.uri||profile.publicKeyRaw!==account.publicKeyRaw||profile.revoked)throw Error();
 return {subject:actor.uri,key:account.publicKeyRaw};
}
function projectionBytes(text,size){
 if(typeof text!=='string'||text.length!==Math.ceil(size*4/3)||!/^[A-Za-z0-9_-]+$/.test(text))return false;
 const bytes=b64ToBytes(text,true);
 return bytes.length===size&&bytesToB64(bytes,true)===text;
}
async function projectionRequest(kernel,cidPath,request,url){
 const incomplete=missing=>({error:'PROJECTION_INCOMPLETE',verdict:'incomplete',missing});
 const reply=(status,data={error:'PROJECTION_UNVERIFIED',verdict:'failed'})=>new Response(JSON.stringify(data),{
   status,headers:{'content-type':'application/json','cache-control':'private, no-store'}});
 const auth=request.headers.get('authorization'),source=kernel.identityPeer;
 if(url.origin!==INTEROP.audience||url.search||request.method!=='POST'||request.headers.get('content-type')!=='application/json')return reply(400);
 if(!auth?.startsWith('Bearer uor1.'))return reply(401);
 if(!source||source.publisher!==INTEROP.publisher)return reply(503,incomplete('binding'));
 try{
   const text=await request.text();
   if(text.length>96)return reply(400);
   const input=JSON.parse(text),nonce=input.nonce;
   if(Object.keys(input).length!==1||!projectionBytes(nonce,32))return reply(400);
   const peer=source.peer?.uri;
   if(typeof peer!=='string'||!/^uor:\/\/[a-z0-9][a-z0-9.-]{0,127}\/(?:prisms\/)?user$/.test(peer)||
      peer.split('/')[2]===INTEROP.local.split('/')[2])return reply(503,incomplete('peer'));
   const roles=[...new Set(INTEROP.observations)];
   const anchors=roles.map(role=>source[role].key);
   if(new Set(anchors).size!==roles.length||!anchors.every(key=>projectionBytes(key,32)))return reply(503,incomplete('anchors'));
   const actor=await projectionActor(kernel,cidPath,auth);
   const started=Math.floor(Date.now()/1000),challenge=bytesToB64(crypto.getRandomValues(new Uint8Array(32)),true);
   const principal=await sha256Hex(JSON.stringify([nonce,challenge,actor.subject,actor.key]));
   const statements=[];
   let revision;
   for(const [step,role] of INTEROP.observations.entries()){
     const uri=role==='peer'?peer:INTEROP[role],key=anchors[roles.indexOf(role)];
     let record;
     try{record=await source[role].resolve({subject:actor.subject,nonce,challenge,step,audience:INTEROP.audience})}
     catch{return reply(503,incomplete(role))}
     const {payload,signature}=record,now=Math.floor(Date.now()/1000);
     if(!Array.isArray(payload)||payload.length!==12||!projectionBytes(signature,64))throw Error();
     const [type,audience,namespace,provider,index,client,server,holder,version,status,issued,expires]=payload;
     if(type!==INTEROP.type||audience!==INTEROP.audience||namespace!==INTEROP.namespace||provider!==uri||
        index!==step||client!==nonce||server!==challenge||holder!==principal||status!=='active'||
        typeof version!=='string'||!/^[a-f0-9]{64}$/.test(version)||(step&&version!==revision)||
        !Number.isSafeInteger(issued)||issued<started||issued>now||!Number.isSafeInteger(expires)||expires<=now||
        expires-issued>INTEROP.maxAgeSeconds||!await verifyEd25519(key,signature,TE.encode(JSON.stringify(payload)),true))throw Error();
     revision=version;
     statements.push({payload,signature});
   }
   const current=await projectionActor(kernel,cidPath,auth);
   const verifiedAt=Math.floor(Date.now()/1000);
   if(current.subject!==actor.subject||current.key!==actor.key||statements.some(({payload})=>payload[11]<=verifiedAt)||
       roles.some((role,i)=>anchors[i]!==source[role].key)||source.peer.uri!==peer)throw Error();
   return reply(200,{verdict:'verified',nonce,challenge,peer,principal,revision,statements,verifiedAt});
 }catch{return reply(403)}
}
