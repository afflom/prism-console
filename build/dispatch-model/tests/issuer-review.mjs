// Independent review of four functions of the issuer that this branch did not
// write or change: issuerClient, issuerForm, issuerUserInfo and finishGrant.
// Each answer is computed again here from the rules in runtime.issuer, also
// with other rules. node tests/issuer-review.mjs [sessions] [--transport]
import assert from 'node:assert/strict';
import {createHash,createPublicKey,generateKeyPairSync,randomBytes,sign,verify} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {loadHost} from './runtime.mjs';
import {reviewedIssuerFunctions} from '../verifier/issuer-pages.mjs';
const joined=process.argv.includes('--transport'),count=Number(process.argv.slice(2).find(a=>/^\d+$/.test(a))??4000),edge='/artifacts/edge-translator-shim.js',sha=x=>createHash('sha256').update(x).digest('hex');
const image=JSON.parse(readFileSync(joined?'build/issuer-transport.json':'build/issuer-pages.json')),text=image.assets[edge].bodyText,parent=JSON.parse(readFileSync(joined?'build/account-transport.json':'build/combined-account-views.json')).assets[edge].bodyText;
const body=(t,name)=>{const n=parse(t,{ecmaVersion:'latest',sourceType:'module'}).body.find(n=>n.id?.name===name);return t.slice(n.start,n.end)};
for(const [name,digest] of reviewedIssuerFunctions){assert.equal(sha(body(text,name)),digest,name);assert.equal(body(parent,name),body(text,name),name)}
const at=text.indexOf('const ISSUER=')+13,end=text.indexOf('};',at)+1,policy=JSON.parse(text.slice(at,end));
const load=rules=>loadHost(text.slice(0,at)+JSON.stringify(rules)+text.slice(end)+'\nexport {issuerClient,issuerForm,issuerUserInfo,finishGrant};');
const other=structuredClone(policy);
Object.assign(other.requests,{reserved:['claim'],maxField:30,maxAuthorization:700});other.sessionSeconds=120;
Object.assign(other.discovery,{issuer:'https://other.example.test',userinfo_endpoint:'https://other.example.test/me',scopes_supported:['profile'],id_token_signing_alg_values_supported:['EdDSA']});
let clock=1766500000;Date.now=()=>clock*1000;
const pick=(...x)=>x[Math.floor(Math.random()*x.length)],chance=p=>Math.random()<p,b64=x=>Buffer.from(x).toString('base64url');
const pairs=['EdDSA','RS256'].map(alg=>({alg,...(alg==='EdDSA'?generateKeyPairSync('ed25519'):generateKeyPairSync('rsa',{modulusLength:2048}))}));
const rows=[];
for(const [i,p] of pairs.entries()){
 const name=p.alg==='EdDSA'?'Ed25519':'RSASSA-PKCS1-v1_5';
 rows.push({alg:p.alg,kid:'k'+i,name,verify:await crypto.subtle.importKey('spki',p.publicKey.export({type:'spki',format:'der'}),p.alg==='EdDSA'?name:{name,hash:'SHA-256'},true,['verify'])});
}
const signed=(p,m)=>sign(p.alg==='EdDSA'?null:'sha256',Buffer.from(m),p.privateKey);
// issuerClient: exactly one registration, a listed algorithm, and a plain https
// return address that is written as its own canonical form.
function client(rules,list,id){
 if(typeof id!=='string'||id===''||!Array.isArray(list))return undefined;
 const own=list.filter(c=>c&&c.client_id===id);if(own.length!==1||!rules.discovery.id_token_signing_alg_values_supported.includes(own[0].algorithm))return undefined;
 const m=/^https:\/\/([^/?#@]+)(\/[^#]*)$/.exec(own[0].redirect_uri);
 if(!m||new URL(own[0].redirect_uri).href!==own[0].redirect_uri)return undefined;
 const query=(m[2].split('?').slice(1).join('?')).split('&').map(x=>decodeURIComponent(x.split('=')[0].replaceAll('+',' ')));
 return query.some(k=>rules.requests.reserved.includes(k))?undefined:own[0];
}
const seen={};const saw=k=>{seen[k]=(seen[k]??0)+1};
for(const [label,rules] of [['current',policy],['other',other]]){
 const host=await load(rules);
 const addresses=['https://a.test/cb','https://a.test/cb?x=1','https://a.test/cb?state=1','https://a.test/cb?claim=1','https://a.test/cb?st%61te=2','https://a.test','https://A.test/cb','http://a.test/cb','https://u@a.test/cb','https://a.test/cb#','https://a.test/cb#x','https://a.test:443/cb','https://a.test/a/../cb'];
 for(let n=0;n<count;n++){
  const make=()=>({client_id:pick('one','two'),redirect_uri:pick(...addresses),algorithm:pick('RS256','EdDSA','HS256')});
  const list=pick([make()],[make(),make()],[make(),null,make()],null,{}),id=pick('one','two','',undefined,'three');
  const a=host.issuerClient(list,id);assert.deepEqual(a,client(rules,list,id));saw(label+' client '+(a?'accepted':'refused'));
  // issuerForm: only listed names, each once, none empty, none too long.
  const allowed=pick(rules.requests.authorize,rules.requests.exchange),entries=Array.from({length:Math.floor(Math.random()*4)},()=>[pick(...allowed,...allowed,'__proto__','constructor','x'),pick('v','v','v','','x'.repeat(rules.requests.maxField),'x'.repeat(rules.requests.maxField+1))]);
  const want=new Set(entries.map(([k])=>k)).size===entries.length&&entries.every(([k,v])=>allowed.includes(k)&&v!==''&&v.length<=rules.requests.maxField)?Object.fromEntries(entries):undefined;
  const f=host.issuerForm(new URLSearchParams(entries),allowed);assert.deepEqual(f&&{...f},want);if(f)assert.equal(Object.getPrototypeOf(f),null);saw(label+' form '+(f?'accepted':'refused'));
 }
 for(let n=0;n<count;n++){
  // issuerUserInfo: a token of this issuer, for this address, not expired, with
  // the client's own algorithm, whose account is still in the directory.
  const d=rules.discovery,p=pick(...pairs),key=b64(randomBytes(32)),clients=pairs.map(q=>({client_id:q.alg,algorithm:q.alg,redirect_uri:'https://a.test/cb'}));
  const token={iss:d.issuer,sub:'uor://person',aud:d.userinfo_endpoint,client_id:p.alg,scope:d.scopes_supported[0],iat:clock-pick(0,1,60),exp:0,jti:'j',cnfKey:sha(key)};
  token.exp=token.iat+pick(rules.sessionSeconds,rules.sessionSeconds,60,61,rules.sessionSeconds+1);
  if(chance(.3))token[pick(...Object.keys(token))]=pick('x',undefined,clock+1,1.5);
  const head={alg:p.alg,kid:'k'+pairs.indexOf(p),typ:'at+jwt'};if(chance(.15))head[pick('alg','kid','typ')]=pick('JWT','k0','k1','EdDSA','none');
  const message=b64(JSON.stringify(head))+'.'+b64(JSON.stringify(token));let raw=message+'.'+b64(signed(chance(.93)?p:pairs[1-pairs.indexOf(p)],message));
  if(chance(.05))raw+=pick('.x','=','A');
  const people=chance(.9)?[{subject:'uor://person',publicKey:{raw:chance(.93)?key:'k'}}]:[];
  const header=pick('Bearer ','Bearer ','Bearer ','Bearer ','bearer ','')+raw,long=chance(.03)?header.padEnd(rules.requests.maxAuthorization+1,'A'):header;
  const r=await host.issuerUserInfo(new Request('https://x.test/',{headers:{authorization:long}}),rows,people,clients);
  const row=rows.find(k=>k.kid===head.kid),segments=long.slice(7).split('.'),plain=x=>/^[\w-]+$/.test(x)&&b64(Buffer.from(x,'base64url'))===x;
  let good=long.startsWith('Bearer ')&&long.length<=rules.requests.maxAuthorization&&segments.length===3&&segments.slice(0,2).every(plain)&&row?.alg===head.alg&&head.typ==='at+jwt';
  if(good){const k=createPublicKey(pairs[rows.indexOf(row)].publicKey.export({type:'spki',format:'pem'}));let ok=false;try{ok=verify(row.alg==='EdDSA'?null:'sha256',Buffer.from(message),k,Buffer.from(segments[2],'base64url'))}catch{}good=ok}
  good=good&&token.iss===d.issuer&&token.aud===d.userinfo_endpoint&&token.scope===d.scopes_supported[0]&&Number.isInteger(token.iat)&&Number.isInteger(token.exp)&&token.iat<=clock&&clock<token.exp&&token.exp-token.iat<=rules.sessionSeconds&&
   client(rules,clients,token.client_id)?.algorithm===row.alg&&people.some(x=>x.subject===token.sub&&sha(x.publicKey.raw)===token.cnfKey);
  assert.equal(r.status,good?200:401,JSON.stringify([head,token]));assert.deepEqual(await r.json(),good?{sub:token.sub}:{error:'invalid_token'});
  assert.equal(r.headers.get('cache-control'),'no-store');if(!good)assert.equal(r.headers.get('www-authenticate'),'Bearer error="invalid_token"');
  saw(label+' userinfo '+r.status);
 }
 for(let n=0;n<count/4;n++){
  // finishGrant: seal both tokens with their own random part, keep only their
  // digests, and answer nothing unless the stored session accepts them.
  const claims={sub:'uor://person',iat:clock,exp:clock+pick(60,86400),refresh_exp:clock+100000},payload=b64(JSON.stringify(claims)),signature=b64(randomBytes(64)),certificate=pick('one.two','{"é":1}');
  const access=[pick('uor1','uor1','uor1','uor2'),chance(.95)?payload:'%',signature,certificate].join('.');
  const kept=new Map(),ends=clock+99,held=pick('ok','ok','ok','refused','offline','unbound');let call;
  const storage={transaction:async work=>{if(held==='offline')throw Error();return work({get:async k=>kept.get(k),put:async(k,v)=>void kept.set(k,v),delete:async k=>void kept.delete(k),list:async()=>new Map()})}};
  const effect={body:pick(JSON.stringify({access_token:access,refresh_token:'old',expires_in:1,scope:'mcp:read',token_type:'Bearer'}),JSON.stringify({access_token:access,refresh_token:'old',expires_in:1,scope:'mcp:read',token_type:'Bearer'}),'{}','no')};
  const r=await host.finishGrant({issuerBinding:held==='unbound'?undefined:{publisher:rules.publisher,storage}},(receipt,prior)=>{call=[receipt,prior];return held==='refused'?null:{active:true,ends,expires:clock+77}},{use:'code'},effect),answer=await r.json();
  const parsed=effect.body.length>9,tagged=parsed&&access.startsWith('uor1.'),shaped=tagged&&access.split('.')[1]===payload;
  const expected=!parsed||tagged&&!shaped?[503,'temporarily_unavailable']:!tagged?[400,'invalid_grant']:held==='refused'?[400,'invalid_grant']:held!=='ok'?[503,'temporarily_unavailable']:[200];
  assert.equal(r.status,expected[0]);saw(label+' grant '+r.status);
  if(!expected[1]){
   const {access_token,refresh_token,...rest}=answer;assert.deepEqual(rest,{expires_in:77,scope:'mcp:read',token_type:'Bearer'});
   const random=[access_token,refresh_token].map((t,i)=>{const p=t.split('.');assert.deepEqual(p.slice(0,4),[['uor1','uor_rt1'][i],payload,signature,b64(certificate)]);assert.equal(p.length,5);assert.equal(Buffer.from(p[4],'base64url').length,32);return p[4]});
   assert.notEqual(random[0],random[1]);
   assert.deepEqual(call,[{use:'code',iat:claims.iat,exp:claims.exp,refresh_exp:claims.refresh_exp,access:sha(access_token),refresh:sha(refresh_token)},null]);
   const saved=JSON.stringify([...kept]);assert.ok(!saved.includes(random[0])&&!saved.includes(random[1])&&kept.has('oauth-session:'+sha(payload)));
  }else assert.deepEqual(answer,{error:expected[1]});
 }
}
console.log('Same answers as the separate rules:',JSON.stringify(seen));
