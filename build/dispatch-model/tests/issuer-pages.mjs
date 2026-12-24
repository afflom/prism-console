// Compare the issuer's pages and grant rules with the parent image in random
// sessions, and check that each value in the model decides something.
//   node tests/issuer-pages.mjs [sessions] [--rules] [--transport]
import assert from 'node:assert/strict';
import {createHash,verify,KeyObject} from 'node:crypto';
import {issuerExchangeImage,sharedEnrollmentImage} from '../verifier/signing-journey.mjs';
import {readFileSync} from 'node:fs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
const args=process.argv.slice(2),joined=args.includes('--transport'),rules=args.includes('--rules'),count=Number(args.find(a=>/^\d+$/.test(a))??6000);
const edge='/artifacts/edge-translator-shim.js',b64=x=>Buffer.from(x).toString('base64url'),sha=x=>createHash('sha256').update(x).digest('hex');
const grants=args.includes('--grant-policy');
import {recoveryPolicyImage,sharedExchangeImage} from '../verifier/proposal-decisions.mjs';
const shared=args.includes('--shared-exchange');
const exchange=shared||args.includes('--issuer-exchange');
if(exchange)assert.ok(!rules&&!grants&&!joined);
const beforeRaw=readFileSync(shared?'build/recovery-policy.json':exchange||grants?'build/shared-enrollment.json':joined?'build/account-transport.json':'build/combined-account-views.json');
const before=JSON.parse(beforeRaw).assets[edge].bodyText;
const raw=readFileSync(shared?'build/shared-exchange.json':exchange?'build/issuer-exchange.json':grants?'build/grant-policy.json':joined?'build/issuer-transport.json':'build/issuer-pages.json'),after=JSON.parse(raw).assets[edge].bodyText;
if(exchange){
 assert.equal(sha(beforeRaw),shared?recoveryPolicyImage:sharedEnrollmentImage);
 assert.equal(sha(raw),shared?sharedExchangeImage:issuerExchangeImage);
}
const names=['issuerKeys','consentDocument','renderConsent','openGrant','finishGrant','transactGrant','exchangeIdentityCode','redeemIdentityCode','issuerUserInfo','identityRequest'];
const load=text=>loadHost(text+'\nexport {ISSUER,'+names.join(',')+'};');
const real={now:Date.now,random:crypto.getRandomValues.bind(crypto)},start=1766500000;
let seed=1;
const next=()=>{seed=(Math.imul(seed^seed>>>15,seed|1)+0x6d2b79f5)|0;let t=seed;t=Math.imul(t^t>>>7,t|61)^t;return ((t^t>>>14)>>>0)/4294967296};
const pick=(...x)=>x[Math.floor(next()*x.length)],chance=p=>next()<p,digits=n=>Array.from({length:n},()=>pick(...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_')).join('');
crypto.getRandomValues=a=>{for(let i=0;i<a.length;i++)a[i]=Math.floor(next()*256);return a};
let clock=start;Date.now=()=>clock*1000;
// Real keys. The faulty ones each break one rule.
const make=(algorithm,extractable=false,uses=['sign','verify'])=>crypto.subtle.generateKey(algorithm,extractable,uses);
const rsa=(modulusLength,hash,name='RSASSA-PKCS1-v1_5')=>({name,modulusLength,hash,publicExponent:new Uint8Array([1,0,1])});
const ed=[],accounts=[];for(let i=0;i<4;i++)ed.push(await make('Ed25519'));
for(let i=0;i<5;i++){const keyPair=await make('Ed25519');accounts.push({keyPair,publicKeyRaw:b64(await crypto.subtle.exportKey('raw',keyPair.publicKey))})}
const good={RS256:await make(rsa(2048,'SHA-256')),EdDSA:ed[0]};
const large=await make(rsa(3072,'SHA-256')),bad=[await make(rsa(1024,'SHA-256')),await make(rsa(2040,'SHA-256')),await make(rsa(2048,'SHA-1')),await make(rsa(2048,'SHA-512')),await make(rsa(2048,'SHA-256','RSA-PSS')),await make(rsa(2048,'SHA-256'),true)];
const plain=x=>x===undefined?null:x;
async function answer(response){return response instanceof Response?{status:response.status,headers:[...response.headers],body:await response.text()}:plain(response)}
function store(){
 const rows=new Map(),writes=[];let failing=false;
 return {rows,writes,fail(){failing=true},storage:{async transaction(work){if(failing)throw Error('offline');return work({
  get:async k=>rows.get(k),put:async(k,v)=>{writes.push(['put',k,v]);rows.set(k,v)},delete:async k=>{writes.push(['delete',k]);rows.delete(k)},
  list:async({prefix,end,limit})=>{writes.push(['list',prefix,end,limit]);return new Map([...rows].filter(([k])=>k>=prefix&&k<end).sort().slice(0,limit))}})}}};
}
// The page: only what the two scripts use, and every use is recorded.
async function page(html,scenario){
 const log=[],scripts=[...html.matchAll(/<script nonce="([^"]+)"([^>]*)>([^]*?)<\/script>/g)];
 assert.equal(scripts.length,2);
 const element=(tag,attributes={})=>({tag,...attributes,children:[],handlers:{},disabled:attributes.disabled??false,
  append(...c){this.children.push(...c)},add(o){this.children.push(o)},addEventListener(type,f){this.handlers[type]=f},get selectedIndex(){return scenario.selected}});
 const id=scripts[0][2].match(/id="(\w+)"/)[1],data={textContent:scripts[0][3]};
 const select=element('select'),form=element('form'),output=element('output'),parts={form,output,strong:element('strong'),code:element('code'),dl:element('dl'),h1:element('h1'),['#'+id]:data};
 form.elements={key:select};const allow=element('button',{disabled:true}),made=[];
 const document={querySelector:q=>{assert.ok(parts[q],q);return parts[q]},getElementById:i=>i===id?data:i==='allow'?allow:assert.fail(i),createElement:t=>{const e=element(t);made.push(e);return e}};
 const location={replace:u=>log.push(['go',u])};
 const indexedDB={open(name){
  log.push(['open',name]);const op={transaction:{abort(){log.push(['abort'])}}};
  const later=(o,result)=>{queueMicrotask(()=>{o.result=result;o.onsuccess()});return o};
  if(scenario.store==='missing'){queueMicrotask(()=>{op.onupgradeneeded?.();op.error=Error('aborted');op.onerror()});return op}
  return later(op,{objectStoreNames:['vault'],close(){log.push(['close'])},transaction:(s,mode)=>{log.push(['read',s,mode]);return {objectStore:n=>({getAll:()=>later({},scenario.records)})}}});
 }};
 const fetcher=async(url,o)=>{log.push(['fetch',url,JSON.stringify(o)]);const a=scenario.answers.shift();if(a==='offline')throw Error('offline');return {json:async()=>a}};
 const Option=function(text){this.text=text};
 const run=new Function('document','location','indexedDB','fetch','Option','crypto','return '+scripts[1][3].replace(/;$/,''));
 const subtle={sign:async(...a)=>{log.push(['sign',a[0]]);if(scenario.locked)throw Error('locked');return crypto.subtle.sign(...a)}};
 await run(document,location,indexedDB,fetcher,Option,{getRandomValues:a=>crypto.getRandomValues(a),subtle});
 const seen=()=>JSON.stringify([select.children.map(o=>o.text),output.textContent,allow.disabled,parts.strong.textContent,parts.code.textContent,parts.h1.textContent,parts.dl.children.map(e=>[e.tag,e.textContent]),form.children.map(e=>[e.id,e.type,e.textContent,e.disabled])]);
 log.push(seen());
 for(const act of scenario.acts){
  clock+=act.wait;
  if(form.handlers.submit){const submitter=act.none?null:{value:act.value,disabled:false};await form.handlers.submit({preventDefault(){log.push(['prevent'])},isTrusted:act.trusted,submitter});log.push([submitter?.disabled])}
  else for(const control of form.children)if(control.textContent&&control.id===act.id)await control.handlers[act.type]?.({isTrusted:act.trusted,currentTarget:control,type:act.type});
  log.push(seen());
 }
 return log;
}
// The new page also carries its texts as data, and its script reads them.
function shown(answered){
 if(answered?.status!==200||!answered.body.includes('<script'))return answered;
 let part=0;
 const body=answered.body.replace(/(<script nonce="[^"]+"[^>]*>)([^]*?)(<\/script>)/g,(all,open,text,close)=>{
  if(part++)return open+close;const {text:dropped,...data}=JSON.parse(text);assert.ok(!text.includes('<'));return open+JSON.stringify(data)+close});
 return {...answered,body};
}
const clients=[{client_id:'first',redirect_uri:'https://client.example.test/one',algorithm:'RS256'},{client_id:'second',redirect_uri:'https://client.example.test/two?kept=1',algorithm:'EdDSA'}];
const verifier=()=>digits(pick(43,64,128,42)),challenge=v=>createHash('sha256').update(v).digest('base64url');
function scenario(){
 const records=[];for(let i=Math.floor(next()*4);i>0;i--){const a=pick(...accounts);records.push(pick(a,a,a,{...a,uri:'uor://users/'+digits(4)},null,{publicKeyRaw:'x'},{...a,publicKeyRaw:''},{...a,keyPair:good.RS256}))}
 return {store:chance(.1)?'missing':'vault',records,selected:pick(0,0,0,1,-1),locked:chance(.1),
  answers:Array.from({length:4},()=>pick({data:{whoAmI:{authenticated:true,uri:'uor://users/'+digits(5)}}},{data:{whoAmI:{authenticated:true,uri:'uor://users/'+digits(5)}}},{data:{whoAmI:{authenticated:false,uri:'uor://x'}}},{data:null},'offline')),
  acts:Array.from({length:1+Math.floor(next()*3)},()=>({wait:pick(0,1,298,299,300,301),trusted:chance(.9),none:chance(.1),value:pick('approve','approve','deny','other'),id:pick('ok','ok','no'),type:pick('click','click','keydown')}))};
}
const parts={
 async keys(h){
  const some=()=>({RS256:chance(.6)?pick(good.RS256,large):pick(...bad,good.EdDSA,undefined),EdDSA:chance(.7)?pick(...ed):pick(good.RS256,undefined,{privateKey:good.EdDSA.publicKey,publicKey:good.EdDSA.publicKey},{privateKey:good.EdDSA.privateKey,publicKey:good.EdDSA.privateKey})});
  const rows=await h.issuerKeys({keys:some()});return rows.map(({sign,verify,...r})=>r);
 },
 async signIn(h){
  const v=verifier(),client=pick(...clients),q={client_id:client.client_id,redirect_uri:client.redirect_uri,response_type:'code',scope:'openid',code_challenge_method:'S256',code_challenge:challenge(v)};
  if(chance(.7))q.nonce=digits(pick(3,20,512,513));if(chance(.7))q.state=pick('s</script><b>','a b&c',digits(8));if(chance(.3))q.response_mode=pick('query','fragment');if(chance(.4))q.prompt=pick('consent','login','none','create');
  if(chance(.25))q[pick(...Object.keys(q))]=pick('other','',digits(43),digits(2049));
  const url=new URL('https://prism.uor.foundation/oauth/identity/authorize?'+new URLSearchParams(q)+(chance(.05)?'&nonce=again':''));
  const r=await answer(h.consentDocument(url,clients)),out=[shown(r)];
  if(r.status===200)out.push(await page(r.body,scenario()));return out;
 },
 async consent(h){
  const redirect_uri=pick('https://client.example.test/back','http://localhost:9/cb','http://127.0.0.1/cb','http://[::1]:7/cb','http://example.test/cb','http://localhost.example.test/','https://u:p@example.test/','https://example.test/#x','https://example.test/#','not a url','javascript:alert(1)');
  const claims={client_id:pick('mcp-client','<b>client'),redirect_uri,resource:'https://prism.uor.foundation/mcp',scope:pick('mcp:read','mcp:read mcp:write'),code_challenge:challenge(digits(43)),state:pick('',digits(6),'</script>')};
  const dialog={op:'consent',title:'Authorize <client>',claims,fields:[['client_id','Client'],['redirect_uri','Return address'],['scope','Permissions']],
   actions:[{target:'ok',event:'click',decision:'approve',label:'Authorize'},{target:'no',event:'click',decision:'deny',label:'Cancel'}],accessSeconds:86400,refreshSeconds:2592000};
  const r=await answer(h.renderConsent(dialog)),out=[shown(r)];
  if(r.status===200)out.push(await page(r.body,scenario()));return out;
 },
 async grant(h){
  const s=store(),binding={issuerBinding:{publisher:chance(.03)?'other':'uor://uor.foundation',storage:s.storage}},calls=[];
  const session=(receipt,prior)=>{calls.push([receipt,prior]);return pick({active:true,ends:clock+pick(-1,60),expires:clock+60},{active:true,ends:clock+60,expires:clock+60},{active:false,ends:clock+1,expires:clock},null)};
  if(chance(.05))s.fail();for(let i=pick(0,3,40);i>0;i--)s.rows.set('oauth-expiry:'+String(clock-i).padStart(12,'0')+':k'+i,'k'+i);
  const claims={scope:'mcp:read',...(chance(.8)?{pkce_s256:'x'}:{})},decoded=b64(JSON.stringify(claims)),tail=digits(pick(43,43,43,42));
  const token=[pick('uor1','uor1','uor1','UOR1'),chance(.1)?'!':decoded,digits(8),digits(10),tail].slice(0,pick(5,5,5,4)).join('.');
  const refresh=['uor_rt1',decoded,digits(8),pick(b64('one.two'),b64('one.two'),'/',b64([255])),tail].slice(0,pick(5,5,4));if(chance(.1))refresh[0]='uor_rt2';
  const form=new URLSearchParams(pick({grant_type:'refresh_token',refresh_token:refresh.join('.')},{grant_type:'authorization_code',code:'c'},{code:'c'}));
  if(chance(.15))form.append(pick('client_secret','client_assertion','client_assertion_type','grant_type','resource'),'v');
  const access=chance(.6);let bodyText=access?JSON.stringify({method:'tools/call',params:pick({arguments:'{"a":1}'},{arguments:{a:2}},{arguments:'{'},undefined)}):form.toString();
  if(chance(.1))bodyText=bodyText.padEnd(pick(16384,16385),access?' ':'x');
  const headers={};if(access)headers.authorization=pick('Bearer ','Bearer ','Bearer ','bearer ')+token;else if(chance(.05))headers.authorization='Basic x';
  if(!access)headers['content-type']=pick('application/x-www-form-urlencoded','application/x-www-form-urlencoded; charset=utf-8','Application/X-WWW-Form-Urlencoded','application/json',undefined);
  const req={headers,pathname:access?pick('/mcp','/mcp','/mcp','/graphql'):pick('/oauth/token','/oauth/token','/oauth/token','/token'),method:access?pick('POST','POST','GET','DELETE','PUT'):pick('POST','POST','POST','GET'),bodyText};
  const allowed=pick(true,true,false,'yes'),r=await answer(await h.openGrant(binding,session,req,(...a)=>{calls.push(a);return allowed}));
  return [r,req.bodyText,calls,s.writes];
 },
 async exchange(h){
  const s=store();if(chance(.04))s.fail();for(let i=pick(0,3,40);i>0;i--)s.rows.set('oidc-expiry:'+String(clock-i).padStart(12,'0')+':k'+i,'k'+i);
  const account=accounts[0],client=pick(...clients),v=verifier(),subject='uor://'+'s'.repeat(pick(5,249,249,250));
  const claims={iss:'https://prism.uor.foundation',client_id:client.client_id,redirect_uri:client.redirect_uri,challenge:challenge(v),nonce:pick(null,digits(8),digits(512),digits(513)),scope:'openid',key:account.publicKeyRaw,iat:clock-pick(0,30,59,60),jti:digits(43)};
  if(chance(.15))claims[pick(...Object.keys(claims))]=pick('other',null,5);
  const message=pick('prism_oidc1','prism_oidc1','prism_oidc1','prism_oidc1','prism_oidc2')+'.'+b64(JSON.stringify(claims)),signature=b64(await crypto.subtle.sign('Ed25519',(chance(.9)?account:accounts[1]).keyPair.privateKey,Buffer.from(message)));
  const body=new URLSearchParams({grant_type:'authorization_code',client_id:client.client_id,redirect_uri:client.redirect_uri,code:message+'.'+signature,code_verifier:v});
  if(chance(.1))body.append(pick('code','client_secret','grant_type'),'x');
  const send=()=>new Request('https://prism.uor.foundation/oauth/identity/token',{method:'POST',body});
  const directory=[{subject,publicKey:{raw:account.publicKeyRaw}}],keys=await h.issuerKeys({keys:good}),bent=chance(.1)&&pick('sub','exp','jti','aud');
  const issue=(facts,person)=>{
   const id={iss:facts.issuer,sub:subject,aud:facts.client_id,iat:facts.now,exp:facts.now+300,auth_time:facts.issued,...(facts.nonce===null?{}:{nonce:facts.nonce})};
   const token={iss:facts.issuer,sub:subject,aud:'https://prism.uor.foundation/oauth/identity/userinfo',client_id:facts.client_id,scope:'openid',iat:facts.now,exp:facts.now+300,jti:facts.accessId,cnfKey:facts.keyDigest};
   if(bent)token[bent]='bent';return {id,access:token};
  };
  // The identifier of one token comes from randomUUID. Fix it as well.
  const uuid=crypto.randomUUID,binding={clients,storage:s.storage,keys:good};crypto.randomUUID=()=>'00000000-0000-4000-8000-000000000000';
  try{
   const first=await answer(await h.exchangeIdentityCode(send(),directory,keys,binding,issue,{}).catch(e=>e.message)),again=chance(.3)?await answer(await h.exchangeIdentityCode(send(),directory,keys,binding,issue,{}).catch(e=>e.message)):null;
   return [first,again,s.writes];
  }finally{crypto.randomUUID=uuid}
 }
,
 async route(h){
  const subject='uor://route',token={iss:'https://prism.uor.foundation',sub:subject,aud:'https://prism.uor.foundation/oauth/identity/userinfo',client_id:'second',scope:'openid',iat:clock-1,exp:clock+pick(0,100,299,300),jti:'j',cnfKey:sha(accounts[0].publicKeyRaw)};
  const kid='issuer-'+sha(new Uint8Array(await crypto.subtle.exportKey('spki',good.EdDSA.publicKey))),signed=b64(JSON.stringify({alg:'EdDSA',kid,typ:pick('at+jwt','at+jwt','JWT')}))+'.'+b64(JSON.stringify(token));
  const bearer=signed+'.'+b64(await crypto.subtle.sign('Ed25519',good.EdDSA.privateKey,Buffer.from(signed)));
  const binding={publisher:pick('uor://uor.foundation','uor://uor.foundation','uor://uor.foundation','other'),storage:store().storage,keys:good,clients:pick(clients,clients,clients,[],[...clients,clients[0]])};
  const env={assets:new Map([['/artifacts/oauth-protocol-model.json',{body:Buffer.from(JSON.stringify({jwks:{keys:[{kid:'published'}]}}))}]]),
   publisherDirectory:fixtureDirectory({subject,publicKey:{raw:accounts[0].publicKeyRaw},revoked:chance(.1)}),issuerBinding:chance(.1)?undefined:binding};
  const url=new URL(pick('https://prism.uor.foundation','https://prism.uor.foundation','https://prism.uor.foundation','https://other.example.test')+pick('/.well-known/openid-configuration','/.well-known/jwks.json','/oauth/identity/userinfo','/oauth/identity/userinfo','/oauth/identity/token','/oauth/identity/authorize','/oauth/identity/other','/oauth/identity','/oauth/token','/')+pick('','','','?a=1'));
  const method=pick('GET','GET','POST','PUT');
  return answer(await h.identityRequest(env,new Request(url,{method,headers:{authorization:'Bearer '+bearer},...(method==='GET'?{}:{body:'x'})}),url,()=>null));
 }
};
// Presentation does not write rows. Exercise issuance and a missing
// binding separately so each storage rule has an observable effect.
if(grants)parts.storage=async h=>{
 const s=store(),binding={issuerBinding:{publisher:h.ISSUER.publisher,storage:s.storage}};
 const decide=()=>({active:true,ends:clock+60});
 await h.transactGrant(binding,decide,'fixture',{use:'code'});
 let message;
 try{await h.transactGrant({},decide,'fixture',{use:'code'})}catch(e){message=e.message}
 return [s.writes,message];
};
const kinds=exchange?['exchange','route']:grants?['grant']:Object.keys(parts);
async function session(host,n,kind=kinds[n%kinds.length]){
 seed=n*2654435761|1;clock=start+n;next();
 try{return JSON.stringify([kind,await parts[kind](host)])}catch(e){return JSON.stringify([kind,'error',e.message])}
}
const now=await load(after);
if(!rules){
 const old=await load(before),seen={};
 // Check token bytes independently of the worker that issued them.
 const verified={EdDSA:0,RS256:0};
 let repeats=0;
 function verifyPair(result){
  const [first,again]=result;
  const issued=JSON.parse(first.body);
  assert.equal(issued.scope,'openid');
  assert.equal(issued.token_type,'Bearer');
  const claims=[];
  for(const [key,type] of [['id_token','JWT'],['access_token','at+jwt']]){
   const parts=issued[key].split('.');
   assert.equal(parts.length,3);
   const [header,payload,signature]=parts;
   const {alg,typ}=JSON.parse(Buffer.from(header,'base64url'));
   assert.equal(typ,type);
   assert.ok(Object.hasOwn(verified,alg));
   const publicKey=KeyObject.from(good[alg].publicKey);
   assert.ok(verify(alg==='EdDSA'?null:'sha256',Buffer.from(header+'.'+payload),publicKey,Buffer.from(signature,'base64url')));
   verified[alg]++;
   claims.push(JSON.parse(Buffer.from(payload,'base64url')));
  }
  const [id,access]=claims;
  assert.equal(id.sub,access.sub);
  assert.equal(id.aud,access.client_id);
  assert.equal(access.aud,now.ISSUER.discovery.userinfo_endpoint);
  assert.equal(id.iss,now.ISSUER.discovery.issuer);
  if(again){
   assert.equal(again.status,400);
   assert.equal(JSON.parse(again.body).error,'invalid_grant');
   repeats++;
  }
 }
 for(let n=0;n<count;n++){
  const a=await session(old,n),b=await session(now,n);assert.equal(b,a,'Session '+n);
  const kind=kinds[n%kinds.length],r=JSON.parse(a),status=r[1]==='error'?r[2]:kind==='keys'?'accepted':kind==='route'?r[1]?.status??'passed on':r[1][0]?.status??(r[1][0]?JSON.stringify(Object.keys(r[1][0])):'passed on');
  if(exchange){
   assert.notEqual(r[1],'error');
   if(kind==='exchange'){
    if(status===200)verifyPair(JSON.parse(b)[1]);
    else if(status!==400)assert.equal(r[1][0],'offline');
   }
  }
  const row=kind+' '+(exchange&&kind==='exchange'&&r[1][0]==='offline'?'offline':status);seen[row]=(seen[row]??0)+1;
 }
 if(exchange){
  console.log('Verified signatures',verified,'spent codes refused',repeats);
  if(count>=2000){
   assert.ok(verified.EdDSA&&verified.RS256&&repeats);
   for(const status of [200,400,405,503])assert.ok(seen['route '+status],String(status));
  }
 }
 console.log(count,'sessions equal on',sha(raw).slice(0,8),JSON.stringify(seen));
}else{
 // Change one value of the model at a time. Some session must differ.
 const at=after.indexOf('const ISSUER=')+13,end=after.indexOf('};',at)+1,policy=JSON.parse(after.slice(at,end)),base=new Map();
 const leaves=[];(function walk(x,path){if(x&&typeof x==='object'){for(const k of Object.keys(x))walk(x[k],[...path,k])}else leaves.push([path,x])})(grants?{grants:{session:policy.grants.session}}:Object.fromEntries(['algorithms','grants','pages'].map(k=>[k,policy[k]])),[]);
 const missed=[];
 for(const [path,value] of leaves){
  const edited=structuredClone(policy);let o=edited;for(const k of path.slice(0,-1))o=o[k];
  o[path.at(-1)]=typeof value==='number'?value+(path.at(-1)==='minBits'?512:path.at(-1)==='maxSubject'||path.at(-1)==='maxBody'?-1:1):value+'x';
  const host=await load(after.slice(0,at)+JSON.stringify(edited)+after.slice(end)),mine=grants&&path[2]==='storage'?['storage']:path[0]==='algorithms'?['keys']:path[0]==='pages'?[path[1]]:{maxSubject:['exchange'],sweep:['exchange'],routes:['route'],loopback:['consent']}[path[1]]??['grant'];
  let found=false;
  for(const kind of mine)for(let n=0;n<4000&&!found;n++){
   const key=kind+n;if(!base.has(key))base.set(key,await session(now,n,kind));
   found=await session(host,n,kind)!==base.get(key);
  }
  if(!found)missed.push(path.join('.'));
 }
 console.log(leaves.length,'values,',leaves.length-missed.length,'change a session. Not seen:',missed.join(', ')||'none');
 assert.deepEqual(missed,[]);
}
