// Optional publisher binding. Never accept a key, a client registry or a
// consumed-code record from an HTTP header or the public workspace.
const ISSUER=__ISSUER_MODEL__;
const oidcHeader={'cache-control':'no-store','pragma':'no-cache','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
const oidcJson=(value,status=200,extra={})=>new Response(JSON.stringify(value),{status,headers:{...oidcHeader,'content-type':'application/json',...extra}});
const issuerTime=()=>Math.floor(Date.now()/1000);
const issuerEncode=v=>bytesToB64(TE.encode(JSON.stringify(v)),true);
function issuerDecode(v){
 if(typeof v!=='string'||!/^[A-Za-z0-9_-]+$/.test(v))throw Error('Invalid segment');
 const bytes=b64ToBytes(v,true);
 if(bytesToB64(bytes,true)!==v)throw Error('Noncanonical segment');
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
const issuerFailure=(error,status=400)=>oidcJson({error},status);
function issuerClient(registry,id){
 if(!id||typeof id!=='string'||!Array.isArray(registry))return;
 const matches=registry.filter(c=>c?.client_id===id);
 if(matches.length!==1||!ISSUER.discovery.id_token_signing_alg_values_supported.includes(matches[0].algorithm))return;
 const client=matches[0],u=new URL(client.redirect_uri);
 if(u.protocol!=='https:'||u.href!==client.redirect_uri||u.username||u.password||u.href.includes('#')||
   ['code','state','error','iss'].some(k=>u.searchParams.has(k)))return;
 return client;
}
function issuerForm(params,allowed){
 const values=Object.create(null);
 for(const [key,value]of params){
   if(!allowed.includes(key)||Object.hasOwn(values,key)||!value||value.length>2048)return;
   values[key]=value;
 }
 return values;
}
async function issuerKeys(binding){
 const keys=[];
 for(const alg of ISSUER.discovery.id_token_signing_alg_values_supported){
   const pair=binding.keys?.[alg],sign=pair?.privateKey,verify=pair?.publicKey;
   const name=alg==='RS256'?'RSASSA-PKCS1-v1_5':'Ed25519';
   if(sign?.type!=='private'||sign.extractable!==false||verify?.type!=='public'||sign.algorithm.name!==name||
      verify.algorithm.name!==name||!sign.usages.includes('sign')||!verify.usages.includes('verify')||
      (alg==='RS256'&&[sign,verify].some(k=>k.algorithm.modulusLength<2048||k.algorithm.hash.name!=='SHA-256')))throw Error('Issuer key unavailable');
   const jwk=await crypto.subtle.exportKey('jwk',verify);
   const kid='issuer-'+await sha256Hex(await crypto.subtle.exportKey('spki',verify));
   keys.push({alg,kid,name,sign,verify,jwk:{...jwk,alg,kid,use:'sig'}});
 }
 return keys;
}
async function issuerSign(key,typ,claims){
 const data=issuerEncode({alg:key.alg,kid:key.kid,typ})+'.'+issuerEncode(claims);
 const sig=new Uint8Array(await crypto.subtle.sign(key.name,key.sign,TE.encode(data)));
 if(!await crypto.subtle.verify(key.name,key.verify,sig,TE.encode(data)))throw Error('Issuer key mismatch');
 return data+'.'+bytesToB64(sig,true);
}
async function issuerUserInfo(req,keys,actors,clients){
 const denied=()=>oidcJson({error:'invalid_token'},401,{'www-authenticate':'Bearer error="invalid_token"'});
 try{
   const value=req.headers.get('authorization')||'';
   if(!value.startsWith('Bearer ')||value.length>8192)return denied();
   const parts=value.slice(7).split('.');
   if(parts.length!==3)return denied();
   const [header,payload,sig]=parts,head=issuerDecode(header);
   const key=keys.find(k=>k.kid===head.kid&&k.alg===head.alg);
   if(!key||head.typ!=='at+jwt'||!await crypto.subtle.verify(key.name,key.verify,b64ToBytes(sig,true),TE.encode(header+'.'+payload)))return denied();
   const a=issuerDecode(payload),now=issuerTime();
   if(a.iss!==ISSUER.discovery.issuer||a.aud!==ISSUER.discovery.userinfo_endpoint||a.scope!=='openid'||
      !Number.isSafeInteger(a.iat)||!Number.isSafeInteger(a.exp)||a.iat>now||a.exp<=now||a.exp-a.iat>ISSUER.sessionSeconds||
      issuerClient(clients,a.client_id)?.algorithm!==key.alg)return denied();
   for(const actor of actors)if(actor.subject===a.sub&&await sha256Hex(actor.publicKey.raw)===a.cnfKey)return oidcJson({sub:a.sub});
   return denied();
 }catch{return denied()}
}
// Redemption and expiry cleanup share a single durable transaction. Only
// hashes of random authorization identifiers and expiry times are retained.
async function redeemIdentityCode(storage,request,expires){
 const digest='oidc-spent:'+await sha256Hex(request);
 return storage.transaction(async tx=>{
   const now=issuerTime();
   if(now>=expires||await tx.get(digest)!==undefined)return false;
   await tx.put(digest,expires);
   const stale=await tx.list({prefix:'oidc-expiry:',end:'oidc-expiry:'+String(now+1).padStart(12,'0'),limit:32});
   for(const [id,ref] of stale){await tx.delete(id);await tx.delete(ref)}
   await tx.put('oidc-expiry:'+String(expires).padStart(12,'0')+':'+digest,digest);
   return true;
 });
}
async function exchangeIdentityCode(request,actors,keys,binding,claims,directory){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded'||request.headers.has('authorization'))return issuerFailure('invalid_request');
 const body=await request.text();
 if(body.length>16384)return issuerFailure('invalid_request');
 const params=issuerForm(new URLSearchParams(body),['grant_type','client_id','redirect_uri','code','code_verifier']);
 if(!params||!params.code||!params.code_verifier||!/^[a-zA-Z0-9._~-]{43,128}$/.test(params.code_verifier))return issuerFailure('invalid_request');
 if(params.grant_type!=='authorization_code')return issuerFailure('unsupported_grant_type');
 const client=issuerClient(binding.clients,params.client_id);
 if(!client||client.redirect_uri!==params.redirect_uri)return issuerFailure('invalid_client');
 const bad=()=>issuerFailure('invalid_grant');
 const parts=params.code.split('.');
 if(parts.length!==3||parts[0]!=='prism_oidc1')return bad();
 const [prefix,body64,signature]=parts;
 let proof,actor;
 try{
   proof=issuerDecode(body64);
   actor=actors.find(a=>a.publicKey.raw===proof.key);
   if(!actor||actor.subject.length>255||!Number.isSafeInteger(proof.iat)||proof.iat>issuerTime()||
       proof.iat+ISSUER.codeSeconds<=issuerTime()||proof.iss!==ISSUER.discovery.issuer||proof.client_id!==params.client_id||
       proof.redirect_uri!==params.redirect_uri||proof.scope!=='openid'||typeof proof.jti!=='string'||!/^[a-zA-Z0-9_-]{43}$/.test(proof.jti)||
       !(proof.nonce===null||typeof proof.nonce==='string'&&proof.nonce.length>0&&proof.nonce.length<=512)||
       proof.challenge!==bytesToB64(new Uint8Array(await crypto.subtle.digest('SHA-256',TE.encode(params.code_verifier))),true)||
       !await verifyEd25519(proof.key,signature,TE.encode(prefix+'.'+body64),true))return bad();
 }catch{return bad()}
 const iat=issuerTime(),accessId=crypto.randomUUID(),keyDigest=await sha256Hex(proof.key);
 const projected=claims({key:proof.key,issuer:proof.iss,issued:proof.iat,scope:proof.scope,client_id:client.client_id,nonce:proof.nonce,
   now:iat,keyDigest,accessId},directory);
 if(!projected)return bad();
 // Only a verified subject, the registered audience and the two permitted
 // token shapes may reach this signing interface, including on a model edit.
 const {id,access}=projected;
 for(const row of [id,access])if(row?.iss!==ISSUER.discovery.issuer||row.sub!==actor.subject||
   row.iat!==iat||row.exp!==iat+ISSUER.sessionSeconds)return bad();
 if(id.aud!==client.client_id||id.auth_time!==proof.iat||(id.nonce??null)!==proof.nonce||
   Object.keys(id).length!==6+Number(proof.nonce!==null)||access.aud!==ISSUER.discovery.userinfo_endpoint||
   access.client_id!==client.client_id||access.scope!=='openid'||access.jti!==accessId||access.cnfKey!==keyDigest||
   Object.keys(access).length!==9)return bad();
 if(await redeemIdentityCode(binding.storage,proof.key+'.'+proof.jti,proof.iat+ISSUER.codeSeconds)!==true)return bad();
 const key=keys.find(k=>k.alg===client.algorithm);
 const id_token=await issuerSign(key,'JWT',id);
 const access_token=await issuerSign(key,'at+jwt',access);
 return oidcJson({access_token,id_token,token_type:'Bearer',expires_in:ISSUER.sessionSeconds,scope:'openid'});
}
// Runs inside the nonce-protected consent document. Only the selected key
// signs the short-lived proof. The private key stays in browser custody.
async function browserConsent(){
 const form=document.querySelector('form'),choice=form.elements.key,notice=document.querySelector('output');
 const data=JSON.parse(document.getElementById('policy').textContent);
 const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 const redirect=(name,value)=>{
   const target=new URL(data.redirect_uri);
   target.searchParams.set(name,value);
   if(data.state)target.searchParams.set('state',data.state);
   target.searchParams.set('iss',data.iss);
   location.replace(target.href);
 };
 const records=[];
 document.querySelector('strong').textContent=data.client_id;
 document.querySelector('code').textContent=data.redirect_uri;
 form.addEventListener('submit',async event=>{
   event.preventDefault();
   if(!event.isTrusted||!event.submitter)return;
   if(event.submitter.value==='deny'){redirect('error','access_denied');return}
   const record=records[choice.selectedIndex];
   if(!record||event.submitter.value!=='approve'||Date.now()/1000>=data.until){notice.textContent='Start a new sign-in request.';return}
   event.submitter.disabled=true;
   try{
     const {iss,client_id,redirect_uri,challenge,nonce}=data;
     const claims={iss,client_id,redirect_uri,challenge,nonce,scope:'openid',key:record.publicKeyRaw,
       iat:Math.floor(Date.now()/1000),jti:encode(crypto.getRandomValues(new Uint8Array(32)))};
     const encoder=new TextEncoder(),message='prism_oidc1.'+encode(encoder.encode(JSON.stringify(claims)));
     const signature=await crypto.subtle.sign('Ed25519',record.keyPair.privateKey,encoder.encode(message));
     redirect('code',message+'.'+encode(signature));
   }catch{notice.textContent='The selected key could not confirm sign-in.';event.submitter.disabled=false}
 });
 try{
   const read=op=>new Promise((ok,fail)=>{op.onsuccess=()=>ok(op.result);op.onerror=()=>fail(op.error)});
   const opening=indexedDB.open('uor-identity-custody-v1');
   opening.onupgradeneeded=()=>opening.transaction.abort();
   const db=await read(opening),store=db.objectStoreNames[0];
   const entries=await read(db.transaction(store,'readonly').objectStore(store).getAll());db.close();
   for(const item of entries)if(item?.keyPair?.privateKey?.algorithm.name==='Ed25519'&&item.publicKeyRaw&&!records.some(r=>r.publicKeyRaw===item.publicKeyRaw)){
     records.push(item);choice.add(new Option((item.uri||'Key')+' · '+item.publicKeyRaw.slice(0,12)));
   }
   if(records.length){document.getElementById('allow').disabled=false;notice.textContent='';return}
 }catch{}
 notice.textContent='Sign in to your Prism account before continuing.';
}
function consentDocument(url,clients){
 const p=issuerForm(url.searchParams,['client_id','redirect_uri','response_type','scope','nonce','state','code_challenge','code_challenge_method','response_mode','prompt']);
 const client=p&&issuerClient(clients,p.client_id);
 if(!client||p.redirect_uri!==client.redirect_uri||p.response_type!=='code'||p.code_challenge_method!=='S256'||
    !p.code_challenge||!/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge)||p.nonce?.length>512||
    p.response_mode&&p.response_mode!=='query'||p.prompt&&!['consent','none','login'].includes(p.prompt))return issuerFailure('invalid_request');
 if(p.scope!=='openid')return issuerFailure('invalid_scope');
 if(p.prompt==='none'){
   const u=new URL(p.redirect_uri);u.searchParams.set('error','login_required');
   if(p.state)u.searchParams.set('state',p.state);
   u.searchParams.set('iss',ISSUER.discovery.issuer);
   return new Response(null,{status:303,headers:{...oidcHeader,location:u.href}});
 }
 const nonce=bytesToB64(crypto.getRandomValues(new Uint8Array(24)),true);
 const data=JSON.stringify({iss:ISSUER.discovery.issuer,client_id:p.client_id,redirect_uri:p.redirect_uri,challenge:p.code_challenge,
    nonce:p.nonce??null,state:p.state,until:issuerTime()+ISSUER.requestSeconds}).replaceAll('<','\\u003c');
 const page='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in with Prism</title>'+
   '<style nonce="'+nonce+'">body{font:1rem/1.6 system-ui;background:#f3f5f8;color:#182338}main{max-width:30rem;margin:8vh auto;padding:2rem;background:white;border-radius:16px;overflow-wrap:anywhere}small{color:#425474;letter-spacing:.15em}select,button{font:inherit;padding:.55rem .9rem;border:1px solid #64758d;border-radius:8px;background:white;color:inherit}button{margin:1rem .8rem 0 0;cursor:pointer}#allow{background:#174587;color:white}select,output{display:block;margin:.4rem 0;width:100%}button:disabled{opacity:.5}</style></head>'+
   '<body><main><small>PRISM · OPENID CONNECT</small><h1>Confirm sign-in</h1><strong></strong><p>This client will receive your public Prism identity. Access is limited to sign-in.</p>'+
   '<p>Return address<br><code></code></p><form><label>Prism key<select name="key"></select></label><output role="status">Opening your key store…</output>'+
   '<button value="deny">Cancel</button><button id="allow" value="approve" disabled>Sign in</button></form></main>'+
   '<script nonce="'+nonce+'" type="application/json" id="policy">'+data+'</script><script nonce="'+nonce+'">('+browserConsent.toString()+')();</script></body></html>';
 return new Response(page,{headers:{...oidcHeader,'content-type':'text/html;charset=utf-8','x-frame-options':'DENY',
   'content-security-policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'" }});
}
async function identityRequest(kernel,request,url,claims){
 const discovery=ISSUER.discovery,binding=kernel.issuerBinding;
 const path=url.origin+url.pathname;
 const identity=url.pathname.startsWith('/oauth/identity/');
 const metadata=url.pathname==='/.well-known/openid-configuration',jwks=url.pathname==='/.well-known/jwks.json';
 if(!identity&&!metadata&&!jwks)return;
 const unavailable=()=>issuerFailure('temporarily_unavailable',503);
 if(!binding)return identity?unavailable():undefined;
 try{
   if(url.origin!==discovery.issuer||binding.publisher!==ISSUER.publisher||typeof binding.storage?.transaction!=='function'||
      !binding.clients?.length||!binding.clients.every(c=>issuerClient(binding.clients,c?.client_id)))return unavailable();
   const directory=readDirectory(kernel.publisherDirectory);
   const actors=directory.issuedCertificates.map(x=>x.certificate);
   const keys=await issuerKeys(binding);
   if(metadata||jwks){
     if(request.method!=='GET')return issuerFailure('invalid_request',405);
     if(metadata)return oidcJson(discovery);
     const asset=kernel.assets.get('/artifacts/oauth-protocol-model.json');
     const previous=JSON.parse(TD.decode(asset.body)).jwks;
     return oidcJson({keys:[...previous.keys,...keys.map(k=>k.jwk)]});
   }
   if(path===discovery.authorization_endpoint&&request.method==='GET')return consentDocument(url,binding.clients);
   if(path===discovery.token_endpoint&&request.method==='POST'&&!url.search)return await exchangeIdentityCode(request,actors,keys,binding,claims,directory);
   if(path===discovery.userinfo_endpoint&&['GET','POST'].includes(request.method)&&!url.search)return await issuerUserInfo(request,keys,actors,binding.clients);
   return issuerFailure('invalid_request');
 }catch{return unavailable()}
}
