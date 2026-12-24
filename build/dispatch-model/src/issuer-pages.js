// The sign-in page, the consent page and the grant rules of the issuer. Their
// texts, styles, limits and accepted values come from ISSUER.algorithms,
// ISSUER.grants and ISSUER.pages. The token formats stay in the code.
function issuerText(value){return value.replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';')}
// One page with one script. The data can't close its element, and only the two
// elements that carry the nonce run.
function issuerDocument(page,id,data,script,content){
 const nonce=bytesToB64(crypto.getRandomValues(new Uint8Array(24)),true),own='<script nonce="'+nonce+'"';
 const model=JSON.stringify({...data,text:page.script,until:issuerTime()+ISSUER.requestSeconds}).replaceAll('<','\\u003c');
 return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+issuerText(page.title)+
  '</title><style nonce="'+nonce+'">'+page.style+'</style></head><body><main><small>'+issuerText(page.brand)+'</small>'+content+'</main>'+
  own+' type="application/json" id="'+id+'">'+model+'</script>'+own+'>('+script.toString()+')();</script></body></html>',
  {headers:{...oidcHeader,'content-type':'text/html;charset=utf-8','x-frame-options':'DENY',
   'content-security-policy':page.policy+"; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'"}});
}
async function issuerKeys(binding){
 const rows=[];
 for(const alg of ISSUER.discovery.id_token_signing_alg_values_supported){
  const rule=ISSUER.algorithms[alg],pair=binding.keys?.[alg],sign=pair?.privateKey,verify=pair?.publicKey;
  if(!rule||sign?.type!=='private'||sign.extractable!==false||verify?.type!=='public'||sign.algorithm.name!==rule.name||
   verify.algorithm.name!==rule.name||!sign.usages.includes('sign')||!verify.usages.includes('verify')||
   (rule.minBits&&[sign,verify].some(k=>!(k.algorithm.modulusLength>=rule.minBits)||k.algorithm.hash.name!==rule.hash)))throw Error('Issuer key unavailable');
  const jwk=await crypto.subtle.exportKey('jwk',verify);
  const kid='issuer-'+await sha256Hex(await crypto.subtle.exportKey('spki',verify));
  rows.push({alg,kid,name:rule.name,sign,verify,jwk:{...jwk,alg,kid,use:'sig'}});
 }
 return rows;
}
async function browserConsent(){
 const form=document.querySelector('form'),choice=form.elements.key,notice=document.querySelector('output');
 const data=JSON.parse(document.getElementById('policy').textContent),text=data.text;
 const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 const redirect=(name,value)=>{const target=new URL(data.redirect_uri);target.searchParams.set(name,value);if(data.state)target.searchParams.set('state',data.state);target.searchParams.set('iss',data.iss);location.replace(target.href);};
 const records=[];
 document.querySelector('strong').textContent=data.client_id;document.querySelector('code').textContent=data.redirect_uri;
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!event.isTrusted||!event.submitter)return;
  if(event.submitter.value==='deny'){redirect('error','access_denied');return}
  const record=records[choice.selectedIndex];
  if(!record||event.submitter.value!=='approve'||Date.now()/1000>=data.until){notice.textContent=text.expired;return}
  event.submitter.disabled=true;
  try{
   const{iss,client_id,redirect_uri,challenge,nonce}=data;
   const claims={iss,client_id,redirect_uri,challenge,nonce,scope:'openid',key:record.publicKeyRaw,iat:Math.floor(Date.now()/1000),jti:encode(crypto.getRandomValues(new Uint8Array(32)))};
   const encoder=new TextEncoder(),message='prism_oidc1.'+encode(encoder.encode(JSON.stringify(claims)));
   const signature=await crypto.subtle.sign('Ed25519',record.keyPair.privateKey,encoder.encode(message));
   redirect('code',message+'.'+encode(signature));
  }catch{notice.textContent=text.failed;event.submitter.disabled=false}
 });
 try{
  const read=op=>new Promise((ok,fail)=>{op.onsuccess=()=>ok(op.result);op.onerror=()=>fail(op.error)});
  const opening=indexedDB.open(text.store);opening.onupgradeneeded=()=>opening.transaction.abort();
  const db=await read(opening),store=db.objectStoreNames[0];
  const entries=await read(db.transaction(store,'readonly').objectStore(store).getAll());db.close();
  for(const item of entries)if(item?.keyPair?.privateKey?.algorithm.name==='Ed25519'&&item.publicKeyRaw&&!records.some(r=>r.publicKeyRaw===item.publicKeyRaw)){records.push(item);choice.add(new Option((item.uri||text.unnamed)+text.between+item.publicKeyRaw.slice(0,text.digits)));}
  if(records.length){document.getElementById('allow').disabled=false;notice.textContent='';return}
 }catch{}
 notice.textContent=text.missing;
}
function consentDocument(url,clients){
 const {discovery:known,requests:rules,pages:{signIn:page}}=ISSUER;
 const p=issuerForm(url.searchParams,rules.authorize),client=p&&issuerClient(clients,p.client_id);
 if(!client||p.redirect_uri!==client.redirect_uri||p.response_type!==known.response_types_supported[0]||
  p.code_challenge_method!==known.code_challenge_methods_supported[0]||!p.code_challenge||!/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge)||
  p.nonce?.length>rules.maxNonce||p.response_mode&&p.response_mode!==known.response_modes_supported[0]||
  p.prompt&&!rules.prompts.includes(p.prompt))return issuerFailure('invalid_request');
 if(p.scope!==known.scopes_supported[0])return issuerFailure('invalid_scope');
 if(p.prompt==='none'){
  const target=new URL(p.redirect_uri);target.searchParams.set('error','login_required');
  if(p.state)target.searchParams.set('state',p.state);
  target.searchParams.set('iss',known.issuer);
  return new Response(null,{status:303,headers:{...oidcHeader,location:target.href}});
 }
 return issuerDocument(page,'policy',{iss:known.issuer,client_id:p.client_id,redirect_uri:p.redirect_uri,challenge:p.code_challenge,nonce:p.nonce??null,state:p.state},browserConsent,
  '<h1>'+issuerText(page.heading)+'</h1><strong></strong><p>'+issuerText(page.notice)+'</p><p>'+issuerText(page.address)+'<br><code></code></p><form><label>'+issuerText(page.choice)+
  '<select name="key"></select></label><output role="status">'+issuerText(page.opening)+'</output><button value="deny">'+issuerText(page.deny)+
  '</button><button id="allow" value="approve" disabled>'+issuerText(page.approve)+'</button></form>');
}
async function runConsentDialog(){
 const dialog=JSON.parse(document.querySelector('#model').textContent);
 const{claims,fields,actions,until,text}=dialog;
 const form=document.querySelector('form'),keys=form.elements.key,status=document.querySelector('output');
 const rows=document.querySelector('dl'),options=[],controls=[];
 document.querySelector('h1').textContent=dialog.title;
 for(const[name,label]of fields){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=claims[name];rows.append(dt,dd);}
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
  if(action.decision==='deny'){target.searchParams.set('error','access_denied');location.replace(target.href);return;}
  try{
   if(action.decision!=='approve'||Date.now()/1000>=until)throw Error();
   const{record,subject}=options[keys.selectedIndex];
   const{publicKeyRaw,keyPair}=record;
   const iat=Math.floor(Date.now()/1000);
   const{resource,client_id,redirect_uri,scope,code_challenge}=claims;
   const payload=encode(bytes({sub:subject,jti:encode(crypto.getRandomValues(new Uint8Array(24))),publicKeyRaw,aud:resource,client_id,redirect_uri,scope,iat,exp:iat+dialog.accessSeconds,refresh_exp:iat+dialog.refreshSeconds,pkce_s256:code_challenge}));
   const signature=await sign(keyPair.privateKey,'uor1.'+payload);
   target.searchParams.set('code','uor_code1.'+payload+'.'+signature);location.replace(target.href);
  }catch{status.textContent=text.expired;busy=false}
 }
 for(const action of actions){const control=document.createElement('button');control.id=action.target;control.type='button';control.textContent=action.label;control.disabled=action.decision==='approve';control.addEventListener(action.event,dispatch);form.append(control);controls.push(control);}
 try{
  const read=op=>new Promise((ok,fail)=>{op.onsuccess=()=>ok(op.result);op.onerror=()=>fail(op.error)});
  const opening=indexedDB.open(text.store);opening.onupgradeneeded=()=>opening.transaction.abort();
  const db=await read(opening);
  const entries=await read(db.transaction(db.objectStoreNames[0],'readonly').objectStore(db.objectStoreNames[0]).getAll());db.close();
  for(const record of entries){
   const{publicKeyRaw,keyPair}=record??{};
   if(!publicKeyRaw||keyPair?.privateKey?.algorithm?.name!=='Ed25519'||options.some(x=>x.record.publicKeyRaw===publicKeyRaw))continue;
   try{
    const message='uor1.'+encode(bytes({publicKeyRaw,iat:Math.floor(Date.now()/1000)}));
    const authorization='Bearer '+message+'.'+await sign(keyPair.privateKey,message);
    const response=await fetch(text.endpoint,{method:'POST',credentials:'omit',redirect:'error',headers:{authorization,'content-type':'application/json'},body:JSON.stringify({query:text.query})});
    const identity=(await response.json()).data?.whoAmI;
    if(!identity?.authenticated||!identity.uri)continue;
    options.push({record,subject:identity.uri});keys.add(new Option(identity.uri+text.between+publicKeyRaw.slice(0,text.digits)));
   }catch{}
  }
  if(options.length){for(const control of controls)control.disabled=false;status.textContent=text.ready;return;}
 }catch{}
 status.textContent=text.missing;
}
function renderConsent(dialog){
 try{
  const target=new URL(dialog.claims.redirect_uri),page=ISSUER.pages.consent;
  if(target.username||target.password||target.hash||target.href.includes('#')||
   !(target.protocol==='https:'||target.protocol==='http:'&&ISSUER.grants.loopback.includes(target.hostname)))return issuerFailure('invalid_redirect_uri');
  return issuerDocument(page,'model',dialog,runConsentDialog,'<h1></h1><dl></dl><form><label>'+issuerText(page.choice)+
   '<select name="key" id="ksel"></select></label><output role="status">'+issuerText(page.opening)+'</output></form>');
 }catch{return issuerFailure('invalid_request')}
}
async function openGrant(d,e,req,f){
 const rules=ISSUER.grants,denied=()=>issuerFailure('invalid_token',401);
 const b=req.headers.authorization||'';
 if(/^Bearer\s+uor1\./i.test(b)){
  const raw=b.slice(7);let claims;const parts=raw.split('.');
  try{claims=issuerDecode(parts[1])}catch{return denied()}
  if(claims?.pkce_s256){
   if(parts.length!==5||!/^Bearer uor1\./.test(b)||!/^[-_a-zA-Z0-9]{43}$/.test(parts[4]))return denied();
   try{const decision=await transactGrant(d,e,parts[1],{use:'present',presented:await sha256Hex(raw)});if(decision?.active!==true)return denied();}
   catch{return issuerFailure('temporarily_unavailable',503)}
   if(req.pathname!==rules.resource)return issuerFailure('invalid_target',403);
   if(req.method==='POST'){
    let rpc;try{rpc=JSON.parse(req.bodyText);if(typeof rpc?.params?.arguments==='string')rpc.params.arguments=JSON.parse(rpc.params.arguments);}catch{return issuerFailure('invalid_request')}
    if(f(claims.scope,rpc)!==true)return issuerFailure('insufficient_scope',403);
   }else if(!rules.methods.includes(req.method))return issuerFailure('invalid_request');
   return{header:'Bearer '+parts.slice(0,4).join('.')};
  }
 }
 if(req.pathname!==rules.endpoint||req.method!=='POST')return;
 if(req.headers['content-type']?.split(';')[0]?.trim().toLowerCase()!==rules.contentType||req.bodyText.length>rules.maxBody||b)return issuerFailure('invalid_request');
 const a=new URLSearchParams(req.bodyText);
 const c=new Set();
 for(const[key]of a){if(c.has(key))return issuerFailure('invalid_request');c.add(key);}
 if(rules.clientSecrets.some(name=>c.has(name)))return issuerFailure('invalid_client');
 if(!a.get('grant_type'))return issuerFailure('invalid_request');
 if(a.get('grant_type')==='refresh_token'){
  const raw=a.get('refresh_token')||'';const parts=raw.split('.');
  if(parts.length!==5||parts[0]!=='uor_rt1'||!/^[-_a-zA-Z0-9]{43}$/.test(parts[4]))return issuerFailure('invalid_grant');
  try{const decoded=b64ToBytes(parts[3],true);if(bytesToB64(decoded,true)!==parts[3])return issuerFailure('invalid_grant');
   a.set('refresh_token',parts.slice(0,3).join('.')+'.'+new TextDecoder('utf-8',{fatal:true}).decode(decoded));req.bodyText=a.toString();
  }catch{return issuerFailure('invalid_grant')}
  return{use:'rotate',presented:await sha256Hex(raw)};
 }
 return{use:'code'};
}
