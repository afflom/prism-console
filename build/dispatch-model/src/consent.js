// Platform adapter for the consent projection. All client-supplied strings
// enter the DOM as text. No code, HTML or key material comes from the client.
async function runConsentDialog(){
 const dialog=JSON.parse(document.querySelector('#model').textContent);
 const {claims,fields,actions,until}=dialog;
 const form=document.querySelector('form'),keys=form.elements.key,status=document.querySelector('output');
 const rows=document.querySelector('dl'),options=[],controls=[];
 document.querySelector('h1').textContent=dialog.title;
 for(const [name,label] of fields){
   const dt=document.createElement('dt'),dd=document.createElement('dd');
   dt.textContent=label;dd.textContent=claims[name];rows.append(dt,dd);
 }
 const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 const encoder=new TextEncoder();
 const bytes=value=>encoder.encode(JSON.stringify(value));
 const sign=async(key,message)=>encode(await crypto.subtle.sign('Ed25519',key,encoder.encode(message)));
 let busy=false;
 async function dispatch(event){
   if(busy||!event.isTrusted)return;
   const action=actions.find(row=>row.target===event.currentTarget.id&&row.event===event.type);
   if(!action)return;
   busy=true;
   const target=new URL(claims.redirect_uri);
   if(claims.state)target.searchParams.set('state',claims.state);
   if(action.decision==='deny'){
     target.searchParams.set('error','access_denied');
     location.replace(target.href);return;
   }
   try{
     if(action.decision!=='approve'||Date.now()/1000>=until)throw Error();
     const {record,subject}=options[keys.selectedIndex];
     const {publicKeyRaw,keyPair}=record;
     const iat=Math.floor(Date.now()/1000);
     const {resource,client_id,redirect_uri,scope,code_challenge}=claims;
     const payload=encode(bytes({sub:subject,jti:encode(crypto.getRandomValues(new Uint8Array(24))),publicKeyRaw,aud:resource,client_id,redirect_uri,scope,iat,
       exp:iat+dialog.accessSeconds,refresh_exp:iat+dialog.refreshSeconds,pkce_s256:code_challenge}));
     const signature=await sign(keyPair.privateKey,'uor1.'+payload);
     target.searchParams.set('code','uor_code1.'+payload+'.'+signature);
     location.replace(target.href);
   }catch{status.textContent='Start a new authorization request.';busy=false}
 }
 for(const action of actions){
   const control=document.createElement('button');
   control.id=action.target;control.type='button';control.textContent=action.label;
   control.disabled=action.decision==='approve';
   control.addEventListener(action.event,dispatch);form.append(control);controls.push(control);
 }
 try{
   const read=op=>new Promise((ok,fail)=>{op.onsuccess=()=>ok(op.result);op.onerror=()=>fail(op.error)});
   const opening=indexedDB.open('uor-identity-custody-v1');
   opening.onupgradeneeded=()=>opening.transaction.abort();
   const db=await read(opening);
   const entries=await read(db.transaction(db.objectStoreNames[0],'readonly').objectStore(db.objectStoreNames[0]).getAll());
   db.close();
   for(const record of entries){
     const {publicKeyRaw,keyPair}=record??{};
     if(!publicKeyRaw||keyPair?.privateKey?.algorithm?.name!=='Ed25519'||options.some(x=>x.record.publicKeyRaw===publicKeyRaw))continue;
     try{
       const message='uor1.'+encode(bytes({publicKeyRaw,iat:Math.floor(Date.now()/1000)}));
       const authorization='Bearer '+message+'.'+await sign(keyPair.privateKey,message);
       const response=await fetch('/graphql',{method:'POST',credentials:'omit',redirect:'error',headers:{authorization,'content-type':'application/json'},
         body:JSON.stringify({query:'{ whoAmI }'})});
       const identity=(await response.json()).data?.whoAmI;
       if(!identity?.authenticated||!identity.uri)continue;
       options.push({record,subject:identity.uri});
       keys.add(new Option(identity.uri+' · '+publicKeyRaw.slice(0,12)));
     }catch{}
   }
   if(options.length){
     for(const control of controls)control.disabled=false;
     status.textContent='Check the permissions and return address before authorizing.';return;
   }
 }catch{}
 status.textContent='Sign in to Prism with an enrolled account before continuing.';
}
function renderConsent(dialog){
 try{
   const {claims}=dialog;
   const uri=new URL(claims.redirect_uri);
   if(uri.username||uri.password||uri.hash||uri.href.includes('#')||
       !(uri.protocol==='https:'||uri.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(uri.hostname)))return issuerFailure('invalid_redirect_uri');
   const nonce=bytesToB64(crypto.getRandomValues(new Uint8Array(24)),true);
   const data=JSON.stringify({...dialog,until:issuerTime()+ISSUER.requestSeconds}).replaceAll('<','\\u003c');
   const page='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
     '<title>Prism · Authorize access</title><style nonce="'+nonce+'">body{font:1rem/1.5 system-ui;color:#182338;background:#f3f5f8;margin:0}main{max-width:32rem;margin:6vh auto;padding:2rem;border-radius:1rem;background:white;overflow-wrap:anywhere}h1{font-size:1.45rem}small,dt{color:#435777;font-weight:600}dt{font-size:.88rem}dd{margin:0 0 .65rem}select,button{font:inherit;color:inherit;background:white;border:1px solid #64758d;border-radius:.5rem;padding:.6rem}select,output{display:block;width:100%;margin:.5rem 0}button{cursor:pointer;margin:.8rem .8rem 0 0;padding-inline:1.1rem}#ok{color:white;background:#174587}button:disabled{opacity:.5}</style></head>'+
     '<body><main><small>PRISM · MCP</small><h1></h1><dl></dl><form><label>Prism account<select name="key" id="ksel"></select></label><output role="status">Checking accounts…</output></form></main>'+
     '<script nonce="'+nonce+'" type="application/json" id="model">'+data+'</script><script nonce="'+nonce+'">('+runConsentDialog.toString()+')();</script></body></html>';
   return new Response(page,{headers:{...oidcHeader,'content-type':'text/html;charset=utf-8','x-frame-options':'DENY',
     'content-security-policy':"default-src 'none'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'" }});
 }catch{return issuerFailure('invalid_request')}
}

// Only digests and expiry times are stored. The same transaction compares
// the old credential and replaces both digests, including after a restart.
async function transactGrant(kernel,project,key,receipt){
 const binding=kernel.issuerBinding;
 if(binding?.publisher!==ISSUER.publisher||typeof binding.storage?.transaction!=='function')throw Error('Missing publisher storage');
 const id='oauth-session:'+await sha256Hex(key);
 return binding.storage.transaction(async tx=>{
   const raw=await tx.get(id);
   const result=project(receipt,raw===undefined?null:JSON.parse(raw));
   if(!result||receipt.use==='present')return result;
   if(raw!==undefined)await tx.delete(id);
   await tx.put(id,JSON.stringify(result));
   const prefix='oauth-expiry:';
   const old=await tx.list({prefix,end:prefix+String(issuerTime()+1).padStart(12,'0'),limit:32});
   for(const [name,session] of old){await tx.delete(name);await tx.delete(session)}
   if(raw===undefined)await tx.put(prefix+String(result.ends).padStart(12,'0')+':'+id,id);
   return result;
 });
}
async function openGrant(kernel,project,req,permits){
 const denied=()=>issuerFailure('invalid_token',401);
 const authorization=req.headers.authorization||'';
 if(/^Bearer\s+uor1\./i.test(authorization)){
   const raw=authorization.slice(7);
   let claims;
   const parts=raw.split('.');
   try{claims=issuerDecode(parts[1])}catch{return denied()}
   if(claims?.pkce_s256){
     if(parts.length!==5||!/^Bearer uor1\./.test(authorization)||!/^[-_a-zA-Z0-9]{43}$/.test(parts[4]))return denied();
     try{
       const decision=await transactGrant(kernel,project,parts[1],{use:'present',presented:await sha256Hex(raw)});
       if(decision?.active!==true)return denied();
     }catch{return issuerFailure('temporarily_unavailable',503)}
     if(req.pathname!=='/mcp')return issuerFailure('invalid_target',403);
     if(req.method==='POST'){
       let rpc;
       try{
         rpc=JSON.parse(req.bodyText);
         if(typeof rpc?.params?.arguments==='string')rpc.params.arguments=JSON.parse(rpc.params.arguments);
       }catch{return issuerFailure('invalid_request')}
       if(permits(claims.scope,rpc)!==true)return issuerFailure('insufficient_scope',403);
     }else if(!['GET','DELETE'].includes(req.method))return issuerFailure('invalid_request');
     return {header:'Bearer '+parts.slice(0,4).join('.')};
   }
 }
 if(req.pathname!=='/oauth/token'||req.method!=='POST')return;
 if(req.headers['content-type']?.split(';')[0]?.trim().toLowerCase()!=='application/x-www-form-urlencoded'||
    req.bodyText.length>16384||authorization)return issuerFailure('invalid_request');
 const form=new URLSearchParams(req.bodyText);
 const names=new Set();
 for(const [key] of form){
   if(names.has(key))return issuerFailure('invalid_request');
   names.add(key);
 }
 if(['client_secret','client_assertion','client_assertion_type'].some(name=>names.has(name)))return issuerFailure('invalid_client');
 if(!form.get("grant_type"))return issuerFailure("invalid_request");
 if(form.get('grant_type')==='refresh_token'){
   const raw=form.get('refresh_token')||'';
   const parts=raw.split('.');
   if(parts.length!==5||parts[0]!=='uor_rt1'||!/^[-_a-zA-Z0-9]{43}$/.test(parts[4]))return issuerFailure('invalid_grant');
   try{
     const decoded=b64ToBytes(parts[3],true);
     if(bytesToB64(decoded,true)!==parts[3])return issuerFailure('invalid_grant');
     form.set('refresh_token',parts.slice(0,3).join('.')+'.'+new TextDecoder('utf-8',{fatal:true}).decode(decoded));
     req.bodyText=form.toString();
   }catch{return issuerFailure('invalid_grant')}
   return {use:'rotate',presented:await sha256Hex(raw)};
 }
 return {use:'code'};
}
async function finishGrant(kernel,project,grant,eff){
 try{
   const result=JSON.parse(eff.body),parts=result.access_token.split('.');
   if(parts[0]!=='uor1'||parts.length<4)return issuerFailure('invalid_grant');
   const payload=parts[1],claims=issuerDecode(payload),{iat,exp,refresh_exp}=claims;
   const verifier=bytesToB64(TE.encode(parts.slice(3).join('.')),true);
   const issue=prefix=>[prefix,payload,parts[2],verifier,bytesToB64(crypto.getRandomValues(new Uint8Array(32)),true)].join('.');
   const access_token=issue('uor1'),refresh_token=issue('uor_rt1');
   const receipt={...grant,iat,exp,refresh_exp,access:await sha256Hex(access_token),refresh:await sha256Hex(refresh_token)};
   const row=await transactGrant(kernel,project,payload,receipt);
   if(!row)return issuerFailure('invalid_grant');
   return oidcJson({...result,access_token,refresh_token,expires_in:row.expires-issuerTime()});
 }catch{return issuerFailure('temporarily_unavailable',503)}
}
