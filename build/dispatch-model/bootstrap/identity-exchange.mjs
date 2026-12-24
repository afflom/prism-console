import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {shortLocals} from './local-names.mjs';

// The worker and the page read one set of identity rules. The functions below
// are written into both drivers. They hold no name, limit or rule of their own.
const compact=fn=>shortLocals(fn.toString().replaceAll(/\n */g,'')).text;

function spelled(value,rule){
 return typeof value==='string'&&value.length===rule.length&&[...value].every(c=>rule.alphabet.includes(c));
}
function elsewhere(uri,policy){
 return typeof uri==='string'&&uri.split('/')[2]!==policy.local.split('/')[2];
}

// ---- worker
function exchangeFacts(name,values){
 const facts={...values,policy:INTEROP},rules=INTEROP.decisions[name];
 return Array.isArray(rules)&&rules.length>0&&rules.every(rule=>{
  const [test,path,arg]=rule.split(' '),value=directoryValue(facts,path);
  if(value==null)return false;
  switch(test){
   case 'present':return Boolean(value);
   case 'is':return JSON.stringify(value)===arg;
   case 'same':return value===directoryValue(facts,arg);
   case 'within':return Number.isSafeInteger(value)&&value>0&&value<=directoryValue(facts,arg);
  }
  return false;
 });
}
async function projectionActor(kernel,env,bearer){
 const url=new URL('/graphql',INTEROP.audience);
 async function ask(query,variables={}){
  const request=new Request(url,{method:'POST',headers:{authorization:bearer,'content-type':'application/json'},body:JSON.stringify({query,variables})});
  const response=await runKernelRequest(kernel,env,request,url,true);
  if(!response.ok)throw Error();
  const {data,errors}=await response.json();
  if(errors?.length)throw Error();
  return data;
 }
 const who=(await ask(INTEROP.holderQuery)).whoAmI,subject=who?.uri;
 const holder=exchangeFacts('sender',{who,subject});
 if(!holder)throw Error();
 const account=(await ask(INTEROP.accountQuery)).userAccount?.account,key=account?.publicKeyRaw;
 const uri=subject+'/'+INTEROP.profileView,profile=(await ask(INTEROP.resourceQuery,{u:uri})).resolveResource;
 const keys=exchangeFacts('keys',{key,account,profile}),accountActive=account?.revoked===undefined||account.revoked===false;
 if(!exchangeFacts('request',{holder,account:exchangeFacts('account',{keys,account,subject,accountActive}),
  profile:exchangeFacts('profile',{keys,profile,subject,uri,profileActive:!profile?.revoked})}))throw Error();
 return {subject,key};
}
async function projectionRequest(kernel,env,request,url){
 const x=INTEROP.exchange,known=exchangeFacts,peers=kernel.identityPeer,bearer=request.headers.get('authorization');
 const reply=(kind,more)=>{
  const [status,verdict]=x.answers[kind];
  return new Response(JSON.stringify({error:x.errors[verdict],verdict,...more}),{status,headers:{'content-type':'application/json','cache-control':'private, no-store'}});
 };
 const missing=name=>reply('missing',{missing:name}),seconds=()=>Math.floor(Date.now()/1000);
 if(!known('call',{origin:url.origin,search:Boolean(url.search),method:request.method,type:request.headers.get('content-type')}))return reply('call');
 if(!bearer?.startsWith(x.bearer))return reply('sender');
 if(peers?.publisher!==INTEROP.publisher)return missing('binding');
 try{
  const text=await request.text();
  if(text.length>x.requestBytes)return reply('call');
  const body=JSON.parse(text),nonce=body[x.fields[0]],bytes=v=>projectionBytes(v,x.keyBytes);
  if(!known('body',{fields:Object.keys(body).length,nonce:bytes(nonce)}))return reply('call');
  const peer=peers.peer?.uri;
  if(!known('peer',{address:peerAddress(peer,INTEROP.peerAddress),elsewhere:elsewhere(peer,INTEROP)}))return missing('peer');
  const roles=[...new Set(INTEROP.observations)],anchors=roles.map(role=>peers[role].key);
  if(!known('anchors',{distinct:new Set(anchors).size,roles:roles.length,keys:anchors.every(bytes)}))return missing('anchors');
  const before={...await projectionActor(kernel,env,bearer),peer},opened=seconds();
  const challenge=bytesToB64(crypto.getRandomValues(new Uint8Array(x.keyBytes)),true);
  const hash=await sha256Hex(JSON.stringify([nonce,challenge,before.subject,before.key]));
  const receipt={challenge},statements=[];
  for(const [index,role] of INTEROP.observations.entries()){
   let answer;
   try{answer=await peers[role].resolve({subject:before.subject,nonce,challenge,step:index,audience:INTEROP.audience})}catch{return missing(role)}
   const {payload,signature}=answer,at=seconds();
   if(!Array.isArray(payload)||!known('sealed',{fields:payload.length,signature:projectionBytes(signature,x.signatureBytes)}))throw Error();
   const row=Object.fromEntries(x.statement.map((name,i)=>[name,payload[i]]));
   receipt.revision??=row.v;
   if(!known('statement',{...row,expected:role==='peer'?peer:INTEROP[role],index,nonce,receipt,hash,at,next:at+1,span:row.end-row.start})||
    !known('issued',{revision:spelled(row.v,x.revision),opened,start:row.start})||
    !await verifyEd25519(anchors[roles.indexOf(role)],signature,TE.encode(JSON.stringify(payload)),true))throw Error();
   statements.push({payload,signature,end:row.end});
  }
  const after=await projectionActor(kernel,env,bearer),verifiedAt=seconds();
  if(!known('unchanged',{...after,before,lasting:statements.every(({end})=>known('lasting',{next:verifiedAt+1,end})),
   anchors:roles.every((role,i)=>anchors[i]===peers[role].key),peer:peers.peer.uri}))throw Error();
  return reply('verified',{nonce,challenge,peer,principal:hash,revision:receipt.revision,statements:statements.map(({payload,signature})=>({payload,signature})),verifiedAt});
 }catch{return reply('refused')}
}

// ---- page
function identityReceipt(r,nonce,hash){
 const p=identityPolicy,x=p.exchange,now=Math.floor(Date.now()/1000);
 const bytes=(s,n)=>typeof s==='string'&&s.length===Math.ceil(n*4/3)&&b64u(b64uD(s))===s;
 return Array.isArray(r.statements)&&identityFacts('envelope',{receipt:r,nonce,hash,now,challenge:bytes(r.challenge,x.keyBytes),
  revision:spelled(r.revision,x.revision),address:peerAddress(r.peer,p.peerAddress),elsewhere:elsewhere(r.peer,p),count:r.statements.length})&&
  p.observations.every((role,index)=>{
   const {payload,signature}=r.statements[index];
   if(!Array.isArray(payload)||!identityFacts('sealed',{fields:payload.length,signature:bytes(signature,x.signatureBytes)}))return false;
   const row=Object.fromEntries(x.statement.map((name,i)=>[name,payload[i]]));
   return identityFacts('statement',{...row,expected:role==='peer'?r.peer:p[role],index,nonce,receipt:r,hash,at:r.verifiedAt,next:now+1,span:row.end-row.start});
  });
}

function between(parts,start,stop,change){
 const i=parts.findIndex(p=>typeof p==='string'&&p.includes(start));
 assert.ok(i>=0,start);
 const a=parts[i].indexOf(start),b=stop?parts[i].indexOf(stop,a+start.length):parts[i].length;
 assert.ok(b>a&&parts[i].split(start).length===2,start);
 parts[i]=parts[i].slice(0,a)+change(parts[i].slice(a,b))+parts[i].slice(b);
}
export function installIdentityExchange(source,lib,host){
 const {exchange,decisions}=JSON.parse(readFileSync(new URL('../models/identity-exchange.json',import.meta.url)));
 const key='compiler.edgeHost',plan=source.runtime.services[key];
 const fn=lib.kernel.functions.find(f=>f.service===key);
 const layout=()=>host.blake3Hex(Buffer.from(canonical(plan)));
 assert.deepEqual(fn.layouts,[layout()]);
 const guard=plan.output.checks.find(c=>c.error==='INVALID_INTEROP_POLICY').unless.$all,expected=guard.at(-1).$equal[1].$canonical;
 const own=name=>({$get:[{$input:'peer'},name]});
 assert.deepEqual(expected,{...source.runtime.interop,maxAgeSeconds:own('maxAgeSeconds')});
 assert.ok(!expected.exchange);
 // The compiler holds the digest of the rules and not a second copy of them.
 Object.assign(expected,{exchange:own('exchange'),decisions:own('decisions')});
 guard.unshift({$equal:[{$blake3:{$canonical:[own('exchange'),own('decisions')]}},host.blake3Hex(Buffer.from(canonical([exchange,decisions])))]});
 fn.layouts=[layout()];

 const edge=lib.drivers.edgeHost,helpers=[spelled,elsewhere].map(compact).join('');
 between(edge,'async function projectionActor(','function projectionBytes(',()=>compact(exchangeFacts)+helpers+compact(projectionActor));
 between(edge,'async function projectionRequest(','async function execEffect(',old=>{
  assert.ok(old.trimEnd().endsWith('return f(403)}}'),old.slice(-80));
  return compact(projectionRequest)+'\n';
 });
 const page=lib.drivers.controller;
 between(page,'function identityReceipt(',null,text=>{
  const end=text.indexOf('\n}\n')+3;
  assert.ok(end>3);
  return helpers+compact(identityReceipt)+'\n'+text.slice(end);
 });
 between(page,'async function runCrossOsUserInteropCheck(','function peerAddress(',text=>{
  const change=(before,after)=>{assert.equal(text.split(before).length,2,before);text=text.replace(before,()=>after)};
  change("identityFacts('holder',{who,subject:a,local:j});","identityFacts('holder',{sender:identityFacts('sender',{who,subject:a}),local:j}),x=identityPolicy.exchange;\n const names=Object.fromEntries(Object.entries(x.answers).map(([kind,[,verdict]])=>[kind,verdict]));");
  change("verdict=holder&&!(f&&g)?'failed':'incomplete';","verdict=names[identityFacts('refused',{holder,known:f&&g})?'refused':'missing'];");
  change('new Uint8Array(32)','new Uint8Array(x.keyBytes)');
  change("{method:'POST',","{method:x.method,");
  change("{'content-type':'application/json',authorization","{'content-type':x.contentType,authorization");
  change("JSON.stringify({nonce})","JSON.stringify({[x.fields[0]]:nonce})");
  change("verdict=receipt.verdict==='incomplete'?'incomplete':'failed';if(result.ok&&receipt.verdict==='verified')","verdict=receipt.verdict===names.missing?names.missing:names.refused;if(result.status===x.answers.verified[0]&&receipt.verdict===names.verified)");
  change("verdict='verified';","verdict=names.verified;");
  change("verdict==='verified'&&Boolean(signedPeer)","verdict===names.verified&&Boolean(signedPeer)");
  return text;
 });
 return ()=>Object.assign(source.runtime.interop,{exchange,decisions});
}
