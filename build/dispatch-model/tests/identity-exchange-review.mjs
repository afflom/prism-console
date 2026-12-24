// Independent review of the identity check between two installations.
// The served worker answers random requests and the served page judges random
// answers. Both are compared with conditions written out again below. Then every
// value of the identity model is changed, to see which ones decide.
//   node tests/identity-exchange-review.mjs [count] [build/image.json] [--parent=build/image.json]
// With --parent, the page sends the same requests and gives the same report as
// the page of that image, and each value of the flows is changed as well.
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {sourcePath} from './runtime.mjs';
import {apart,setupParts} from './setup-apart.mjs';
const args=process.argv.slice(2),N=Number(args.find(a=>/^\d+$/.test(a))??6000),file=args.find(a=>a.endsWith('.json')&&!a.startsWith('--'))??'build/transaction-editor.json';
const raw=readFileSync(file),image=JSON.parse(raw),clone=structuredClone,sha=x=>createHash('sha256').update(x).digest('hex');
const interop=JSON.parse(image.assets[sourcePath].bodyText).runtime.interop;
const b64u=b=>Buffer.from(b).toString('base64url'),fill=(n,x)=>b64u(Buffer.alloc(n,x));
function load(path,names,given,skip=[],{from=image,setup}={}){
 const text=from.assets[path].bodyText,all=new Map(parse(text,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>[n.declaration?.id?.name??n.id?.name??n.declarations?.[0]?.id?.name,n.declaration??n]));
 const picked=[],queue=[...names],seen=new Set([...given,...skip]);
 for(const name of queue){if(seen.has(name)||!all.has(name))continue;seen.add(name);const n=all.get(name),part=setup&&name==='setup'?'const setup='+JSON.stringify(setup)+';':text.slice(n.start,n.end);picked.push(part);
  // A model's JSON strings aren't dependencies on page globals.
  const value=n.declarations?.length===1&&n.declarations[0].init;
  if(value&&['ArrayExpression','ObjectExpression'].includes(value.type)){
   try{JSON.parse(text.slice(value.start,value.end));continue}catch{}
  }
  for(const id of part.match(/[A-Za-z_$][\w$]*/g))if(all.has(id)&&!seen.has(id))queue.push(id)}
 return new Function(...given,picked.join('\n')+'\nreturn '+names[0]+';');
}
const givenWorker=['INTEROP','runKernelRequest','crypto','sha256Hex','verifyEd25519','Date'];
const worker=load('/artifacts/edge-translator-shim.js',['projectionRequest'],givenWorker);
const givenPage=['identityPolicy','state','gql','fetch','buildBearer','crypto','Date','el','releaseDigest'];
// The handoff models that the shared rule reader can also call. No identity
// rule names one, and reaching for one here would throw.
const skipped=['handoffModel','workspaceGuards','releaseChecks','handoffIdentity','privateHeader','privateUpload','recoveredPrivatePart','committedPrivatePart','confirmedBytes','confirmedHeader'];
// With the order of work in the model, the page also has the shared interpreter.
const flows=JSON.parse(image.assets[sourcePath].bodyText).runtime.accountSetup?.flows,plainPage=[...givenPage];
if(flows)givenPage.push('config','accounts',...apart,...setupParts);
const page=load('/manager-app.js',['runCrossOsUserInteropCheck'],givenPage,skipped);

let seed=1;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n)},one=a=>a[rnd(a.length)];
// A second fault may find that the first removed its target.
const apply=f=>{try{f()}catch(e){if(!(e instanceof TypeError))throw e}};
const AUD='https://prism.uor.foundation',NS='uor://uor/prisms/namespace-identity',LOCAL='uor://prism/prisms/user',ME='uor://holder',KEY=fill(32,9),NONCE=fill(32,1),CHALLENGE=fill(32,2),REV='0123456789abcdef'.repeat(4),PEER='uor://other.example/user',T=1000000;
const keys={namespace:fill(32,11),local:fill(32,12),peer:fill(32,13)},roles=['namespace','local','peer','namespace'];
const seal=(key,payload)=>{const h=createHash('sha512').update(key+JSON.stringify(payload)).digest();return b64u(h)};
const principal=(challenge=CHALLENGE)=>sha(JSON.stringify([NONCE,challenge,ME,KEY]));
const actor=()=>({who:{authenticated:true,uri:ME},account:{subject:ME,publicKeyRaw:KEY},profile:{uri:ME+'/profile',subject:ME,publicKeyRaw:KEY}});
const statement=(i,peer=PEER,at=T)=>['prism.identity.projection.v1',AUD,NS,{namespace:NS,local:LOCAL,peer}[roles[i]],i,NONCE,CHALLENGE,principal(),REV,'active',at-0,at+30];

// ---- faults. Each one changes a good exchange in one place.
const bad=[null,undefined,'','x',5,true,{}];
const actorFaults=[
 a=>a.who=undefined,a=>a.who.authenticated=one([false,'true',1,undefined]),a=>a.who.uri=one([undefined,'','uor://else']),
 a=>a.account=one([undefined,null]),a=>a.account.subject=one([undefined,'uor://else']),a=>a.account.publicKeyRaw=one([undefined,'',fill(32,8)]),a=>a.account.revoked=one([true,'yes',1]),a=>a.account.revoked=false,
 a=>a.profile=one([undefined,null]),a=>a.profile.uri=one([ME,ME+'/other']),a=>a.profile.subject='uor://else',a=>a.profile.publicKeyRaw=one([undefined,fill(32,8)]),a=>a.profile.revoked=one([true,1]),a=>a.profile.revoked=false
];
const payloadFaults=[
 ...[0,1,2,3,5,6,7,9].map(i=>p=>p[i]=one(['other',null,5,undefined])),p=>p[4]=one([p[4]+1,String(p[4]),-1]),p=>p[8]=one(['ab'.repeat(31),'AB'.repeat(32),'cd'.repeat(32),null,'zz'.repeat(32)]),
 p=>p[10]=one([T-1,T+40,T+1,'x',T+.5]),p=>p[11]=one([T,T-1,T+1,T+31,T+300,'x',T+29.5]),p=>{p[10]=T+2;p[11]=T+32},p=>{p[10]=T-1;p[11]=T+29},p=>p[11]=String(T+30),p=>p.pop(),p=>p.push('more')
];
function plan(n,clean=false){
 seed=n*7919+13;
 const p={request:{url:AUD+'/oauth/identity/projections',method:'POST',type:'application/json',auth:'Bearer uor1.token',body:JSON.stringify({nonce:NONCE})},binding:{publisher:'uor://uor.foundation',peer:PEER,keys:clone(keys)},before:actor(),after:null,errors:false,late:{},statements:[0,1,2,3].map(i=>({payload:statement(i),resign:true})),ticks:0};
 if(clean)return p;
 const f=rnd(10)<2?0:1+rnd(2);
 for(let k=0;k<f;k++)apply(one([
  ()=>p.request.url=one(['https://else.example/x',AUD+'/x?y=1',AUD+'/x#y',AUD+'/any']),()=>p.request.method=one(['PUT','DELETE']),()=>p.request.type=one([null,'text/plain','application/json; charset=utf-8']),
  ()=>p.request.auth=one([null,'Bearer uor_cap1.x','bearer uor1.x','Bearer uor1.','uor1.x']),
  ()=>p.request.body=one(['','{','{}','null','[]',JSON.stringify({nonce:'x'}),JSON.stringify({nonce:NONCE,more:1}),JSON.stringify({nonce:fill(31,1)}),JSON.stringify({nonce:NONCE})+' '.repeat(60),JSON.stringify({nonce:NONCE})+' '.repeat(96-JSON.stringify({nonce:NONCE}).length),JSON.stringify({nonce:NONCE})+' '.repeat(97-JSON.stringify({nonce:NONCE}).length),JSON.stringify({nonce:NONCE.slice(0,-1)+'F'}),JSON.stringify({Nonce:NONCE})]),
  ()=>p.binding=null,()=>p.binding&&(p.binding.publisher='uor://else'),
  ()=>p.binding&&(p.binding.peer=one([undefined,'','https://other/user','uor://other','uor:///user','uor://prism/user','uor://prism/prisms/user','uor://other/prisms/user','uor://other/else','uor://Other/user','uor://.x/user','uor://a_b/user','uor://'+'a'.repeat(128)+'/user','uor://'+'a'.repeat(129)+'/user','uor://x-1.y/user'])),
  ()=>{if(p.binding)p.binding.keys[one(['namespace','local','peer'])]=one([keys.namespace,keys.local,'x',fill(31,3),undefined])},
  ()=>one(actorFaults)(p.before),()=>{p.after??=actor();one(actorFaults)(p.after)},()=>{p.after??=actor();p.after.who.uri='uor://two';p.after.account.subject='uor://two';p.after.profile={uri:'uor://two/profile',subject:'uor://two',publicKeyRaw:KEY}},()=>{p.after??=actor();p.after.account.publicKeyRaw=p.after.profile.publicKeyRaw=fill(32,7)},
  ()=>p.errors=true,()=>{p.before.account.publicKeyRaw=p.before.profile.publicKeyRaw=''},()=>{p.ticks=one([1,5]);one(p.statements).payload[11]=T+p.ticks*4+one([0,1])},()=>p.late=one([{peer:'uor://swapped/user'},{key:one(['namespace','local','peer'])}]),()=>p.ticks=one([1,5,9,10,11,40]),
  ()=>one(p.statements).lost=true,()=>one(p.statements).signature=one(['',fill(64,1),fill(63,1),null]),()=>{const s=one(p.statements);s.resign=false;one(payloadFaults)(s.payload)},
  ...Array(6).fill(()=>one(payloadFaults)(one(p.statements).payload)),()=>one(p.statements).payload=one([null,'x',{}]),()=>{for(const s of p.statements)if(Array.isArray(s.payload))s.payload[8]='cd'.repeat(32)}
 ]));
 return p;
}
const signed=(s,i,p)=>s.signature!==undefined?s.signature:seal(keys[roles[i]],s.resign?s.payload:statement(i,p.binding?.peer));

// ---- the worker
async function ask(p,policy=interop,instantiate=worker){
 const calls=[];let reads=0,clock=T*1000,step=0;
 const facts=()=>reads<3||!p.after?p.before:p.after;
 const binding=p.binding&&{publisher:p.binding.publisher,peer:{uri:p.binding.peer}};
 if(binding)for(const role of ['namespace','local','peer']){const o=role==='peer'?binding.peer:binding[role]={};o.key=p.binding.keys[role];
  o.resolve=async q=>{const i=step++,s=p.statements[i];calls.push([role,clone(q)]);clock+=p.ticks*1000;if(!s||s.lost)throw Error('lost');if(i===3){if(p.late.peer)binding.peer.uri=p.late.peer;if(p.late.key)(p.late.key==='peer'?binding.peer:binding[p.late.key]).key=fill(32,99)}return {payload:clone(s.payload),signature:signed(s,i,p)}}}
 const kernel={identityPeer:binding};
 const run=instantiate(policy,async(k,e,request,url,flag)=>{assert.equal(flag,true);assert.equal(request.method,'POST');assert.equal(url.pathname,'/graphql');const body=await request.json(),q=String(body.query),f=facts();calls.push(['read',body,request.headers.get('authorization')]);reads++;
  const data=q==='{ whoAmI }'?{whoAmI:f.who}:q==='{ userAccount }'?{userAccount:f.account===null?null:{account:f.account}}:{resolveResource:f.profile};
  return Response.json(p.errors?{errors:[{message:'no'}]}:{data})},{getRandomValues:a=>a.fill(2),subtle:webcrypto.subtle},async x=>sha(x),async(key,signature,bytes,safe)=>{calls.push(['verify',key]);return safe===true&&signature===seal(key,JSON.parse(Buffer.from(bytes).toString()))},{now:()=>clock});
 const {url,method,type,auth,body}=p.request,headers=new Headers();if(type)headers.set('content-type',type);if(auth)headers.set('authorization',auth);
 const r=await run(kernel,null,new Request(url,{method,headers,body}),new URL(url));
 assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('content-type'),'application/json');
 return {status:r.status,body:await r.json(),calls};
}
const canon=(s,n)=>typeof s==='string'&&/^[\w-]+$/.test(s)&&Buffer.from(s,'base64url').length===n&&b64u(Buffer.from(s,'base64url'))===s;
const okActor=a=>a.who?.authenticated===true&&!!a.who.uri&&a.account?.subject===a.who.uri&&(a.account.revoked===undefined||a.account.revoked===false)&&!!a.account.publicKeyRaw&&
 a.profile?.uri===a.who.uri+'/profile'&&a.profile.subject===a.who.uri&&a.profile.publicKeyRaw===a.account.publicKeyRaw&&!a.profile.revoked;
const okPeer=u=>typeof u==='string'&&/^uor:\/\/[a-z0-9][a-z0-9.-]{0,127}\/(prisms\/)?user$/.test(u)&&!/^uor:\/\/prism\//.test(u);
function verdict(p){
 const failed=status=>({status,body:{error:'PROJECTION_UNVERIFIED',verdict:'failed'}}),missing=m=>({status:503,body:{error:'PROJECTION_INCOMPLETE',verdict:'incomplete',missing:m}});
 const q=p.request,u=new URL(q.url);
 if(u.origin!==AUD||u.search||q.method!=='POST'||q.type!=='application/json')return failed(400);
 if(!/^Bearer uor1\./.test(q.auth??''))return failed(401);
 if(p.binding?.publisher!=='uor://uor.foundation')return missing('binding');
 if(q.body.length>96)return failed(400);
 let body;try{body=JSON.parse(q.body)}catch{return failed(403)}
 if(body===null)return failed(403);
 if(Object.keys(body).join()!=='nonce'||!canon(body.nonce,32))return failed(400);
 if(!okPeer(p.binding.peer))return missing('peer');
 const k=Object.values(p.binding.keys);if(new Set(k).size!==3||!k.every(x=>canon(x,32)))return missing('anchors');
 if(p.errors||!okActor(p.before))return failed(403);
 const me=p.before.who.uri,mine=p.before.account.publicKeyRaw,hash=sha(JSON.stringify([NONCE,CHALLENGE,me,mine]));
 for(let i=0;i<4;i++){
  const {payload:h,lost,...s}=p.statements[i],now=T+p.ticks*(i+1);
  if(lost)return missing(roles[i]);
  if(!Array.isArray(h)||h.length!==12)return failed(403);
  const want=['prism.identity.projection.v1',AUD,NS,{namespace:NS,local:LOCAL,peer:p.binding.peer}[roles[i]],i,NONCE,CHALLENGE,hash];
  if(want.some((x,j)=>x!==h[j])||h[9]!=='active'||!/^[a-f0-9]{64}$/.test(h[8])||h[8]!==p.statements[0].payload[8])return failed(403);
  if(![h[10],h[11]].every(Number.isSafeInteger)||h[10]<T||h[10]>now||h[11]<=now||h[11]-h[10]>30)return failed(403);
  if(signed(p.statements[i],i,p)!==seal(p.binding.keys[roles[i]],h))return failed(403);
 }
 const end=T+p.ticks*4,after=p.after??p.before;
 if(!okActor(after)||after.who.uri!==me||after.account.publicKeyRaw!==mine||p.statements.some(s=>s.payload[11]<=end)||p.late.peer||p.late.key)return failed(403);
 return {status:200,body:{verdict:'verified',nonce:NONCE,challenge:CHALLENGE,peer:p.binding.peer,principal:hash,revision:p.statements[0].payload[8],statements:p.statements.map((s,i)=>({payload:s.payload,signature:signed(s,i,p)})),verifiedAt:end}};
}
if(args.includes('--projection-review')){
 assert.equal(sha(raw),'efe670991b4f842ad424cc2d640cb3107317eb9471ecf06b652f6d4b3418f97c');
 const rules=JSON.parse(image.assets[sourcePath].bodyText).runtime.edgeDispatch;
 const create=load('/artifacts/edge-translator-shim.js',['projectionRequest'],['edgeDispatch',...givenWorker]);
 // Change just the model passed to the exact worker, outside compilation.
 const invoke=(p,edit)=>{
  const copy=clone(rules);
  edit(copy.review.projection);
  return ask(p,interop,create.bind(null,copy));
 };
 const good=plan(0,true);
 assert.equal((await ask(good)).status,200);
 const changed=await invoke(good,r=>r.reply.principal='digest');
 assert.equal(changed.body.digest,principal());
 assert.equal(changed.body.principal,undefined);
 const absent={...good,binding:null};
 assert.equal((await invoke(absent,r=>r.missing.field='needed')).body.needed,'binding');
 assert.equal((await invoke(good,r=>r.actor[0].subject='sub')).status,403);
 assert.equal((await invoke(good,r=>r.steps[0]='unknown')).status,403);
 const timed=clone(good);
 timed.ticks=1;
 timed.statements[0].payload[11]=T+5;
 assert.equal((await ask(timed)).status,200);
 // Valid on arrival, too little time remaining at the second actor read.
 const expired=await invoke(timed,r=>r.lookahead=2);
 assert.equal(expired.status,403);
 assert.equal(expired.calls.filter(c=>c[0]==='read').length,6);
 console.log('Five independent projection rule changes observed');
}
const tally={};
for(let n=0;n<N;n++){
 const p=plan(n);
 // The good world signs for the peer that is bound.
 if(p.binding&&okPeer(p.binding.peer))for(const [i,s] of p.statements.entries())if(roles[i]==='peer'&&s.payload?.[3]===PEER)s.payload[3]=p.binding.peer;
 const got=await ask(p),want=verdict(p);
 assert.deepEqual({status:got.status,body:got.body},JSON.parse(JSON.stringify(want)),n+' '+JSON.stringify(p));
 for(const c of got.calls)if(c[0]==='read')assert.equal(c[2],p.request.auth);
 const seen=got.calls.filter(c=>roles.includes(c[0]));
 seen.forEach((c,i)=>assert.deepEqual(c,[roles[i],{subject:p.before.who.uri,nonce:NONCE,challenge:CHALLENGE,step:i,audience:AUD}]));
 const label=want.status+' '+(want.body.missing??want.body.verdict);tally[label]=(tally[label]??0)+1;
}
console.log('worker',tally);

// ---- the page
const contract={type:'prism.contract.v1',uri:LOCAL,identity:{contract:LOCAL,projection:NS},intentContract:{views:['profile','other']}};
const digest=x=>'blake3:'+sha(x);
function pagePlan(n){
 seed=n*104729+7;
 const p={...actor(),custody:KEY,signer:true,namespace:{uri:NS,inSpec:true},contract:clone(contract),kappa:null,status:200,receipt:{verdict:'verified',nonce:NONCE,challenge:CHALLENGE,peer:PEER,principal:principal(),revision:REV,verifiedAt:T,statements:[0,1,2,3].map(i=>({payload:statement(i),signature:fill(64,3)}))},now:T+one([0,0,1,29,30])};
 const f=rnd(10)<2?0:1+rnd(2),r=p.receipt;
 for(let k=0;k<f;k++)apply(one([
  ()=>one(actorFaults)(p),()=>one(actorFaults)(p),()=>{p.signer=false},()=>{p.custody=p.account.publicKeyRaw=p.profile.publicKeyRaw=''},()=>p.namespace=one([undefined,{uri:NS,inSpec:false},{uri:'x',inSpec:true},{inSpec:true}]),
  ()=>p.contract=undefined,()=>{p.namespace.uri='x';p.contract.identity.projection='x'},()=>p.contract&&(p.contract.type='x'),()=>p.contract&&(p.contract.uri='x'),()=>p.contract&&(p.contract.identity=one([undefined,{contract:LOCAL},{contract:'x',projection:NS}])),()=>p.contract&&(p.contract.intentContract=one([undefined,{views:'profile'},{views:['other']}])),()=>p.kappa='blake3:else',
  ()=>p.status=one([403,503]),()=>r.verdict=one(['incomplete','failed',undefined]),()=>r.nonce=one([fill(32,5),undefined]),()=>r.challenge=one([fill(31,2),undefined,5]),()=>{r.challenge=fill(31,2);r.principal=principal(r.challenge);for(const s of r.statements){s.payload[6]=r.challenge;s.payload[7]=r.principal}},
  ()=>r.peer=one([LOCAL,'uor://prism/user','uor://UP/user',undefined,'uor://second/user']),()=>{r.peer=r.statements[2].payload[3]=one(['uor://prism/user','uor://second/prisms/user','uor://second/else'])},
  ()=>r.principal='0'.repeat(64),()=>r.revision=one(['cd'.repeat(32),'x',undefined]),()=>{r.revision=one(['cd'.repeat(32),'XX']);for(const s of r.statements)s.payload[8]=r.revision},()=>r.verifiedAt=one([T-1,T+1,T+40,'x',undefined]),
  ()=>r.statements=one([undefined,[],r.statements.slice(1),[...r.statements,r.statements[0]]]),()=>r.statements?.reverse(),()=>r.statements?.[1]&&(r.statements[1].signature=one(['',fill(63,1),5])),
  ...Array(5).fill(()=>{const s=r.statements?.length&&one(r.statements);if(s)one(payloadFaults)(s.payload)}),()=>p.down=true
 ]));
 return p;
}
async function check(p,policy=interop,make=page,log=[]){
 let sent=0;const show={},{identity}=p;
 const run=make(policy,{custody:p.custody&&{publicKeyRaw:p.custody,keyPair:p.signer?{privateKey:{}}:{}}},async(query,vars,options)=>{log.push([query,vars,options]);if(p.refuse===log.length)throw Error('Refused');
  if(query==='{ whoAmI }')return {whoAmI:p.who};if(query==='{ userAccount }')return {userAccount:p.account?{account:p.account}:null};
  if(vars.u===NS)return {resolveResource:p.namespace};if(vars.u===LOCAL)return {resolveResource:p.contract&&{...p.contract,kappa:p.kappa??digest(canonical(p.contract))}};
  return {resolveResource:vars.u===p.who?.uri+'/profile'?p.profile:undefined}},
  async(url,init)=>{sent++;assert.equal(url,'/oauth/identity/projections');assert.deepEqual({...init,body:JSON.parse(init.body)},{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',headers:{'content-type':'application/json',authorization:'mine'},body:{nonce:NONCE}});if(p.down)throw Error('down');return Response.json(p.receipt,{status:p.status})},
  async()=>'mine',{getRandomValues:a=>a.fill(1),subtle:webcrypto.subtle},{now:()=>p.now*1000},id=>{show.id=id;return show},b=>digest(Buffer.from(b)),{});
 const l=await run();log.push(show.id,show.textContent);assert.deepEqual(JSON.parse(show.textContent),JSON.parse(JSON.stringify(l)));return {...l,sent};
}
function judge(p){
 const me=p.who?.uri||'',key=p.custody||null,c=p.contract;
 const same=[p.account,p.signer?p.account:null].every(a=>a?.publicKeyRaw===key)&&p.profile?.publicKeyRaw===key&&!!me;
 const account=same&&p.account.subject===me&&!p.account.revoked,profile=same&&p.profile.subject===me&&p.profile.uri===me+'/profile'&&!p.profile.revoked;
 const local=!!c&&p.namespace?.uri===NS&&p.namespace.inSpec===true&&c.type==='prism.contract.v1'&&c.uri===LOCAL&&c.identity?.contract===LOCAL&&c.identity.projection===NS&&Array.isArray(c.intentContract?.views)&&c.intentContract.views.includes('profile')&&!p.kappa;
 const holder=p.who?.authenticated===true&&!!me&&local,r=p.receipt;
 let result=holder&&!(account&&profile)?'failed':'incomplete',sent=0;
 if(holder&&account&&profile){
  sent=1;const hash=sha(JSON.stringify([NONCE,r.challenge,me,key])),s=r.statements,t=r.verifiedAt;
  const good=p.status===200&&r.verdict==='verified'&&Array.isArray(s)&&s.length===4&&r.nonce===NONCE&&r.principal===hash&&canon(r.challenge,32)&&Number.isSafeInteger(t)&&t<=p.now&&/^[a-f0-9]{64}$/.test(r.revision)&&okPeer(r.peer)&&
   s.every(({payload:h,signature},i)=>h.length===12&&canon(signature,64)&&['prism.identity.projection.v1',AUD,NS,{namespace:NS,local:LOCAL,peer:r.peer}[roles[i]],i,NONCE,r.challenge,hash,r.revision,'active'].every((x,j)=>x===h[j])&&
    [h[10],h[11]].every(Number.isSafeInteger)&&h[10]<=t&&h[11]>p.now&&h[11]-h[10]<=30);
  result=p.down?'incomplete':good?'verified':r.verdict==='incomplete'?'incomplete':'failed';
 }
 return {verdict:result,localUserContractResolved:local,peerUserContractResolved:result==='verified',signedPeer:result==='verified'?r.peer:null,accountVerified:account,profileProjectionVerified:profile,samePrincipalInvariant:result==='verified',subject:me,sent};
}
const seenPage={};
for(let n=0;n<N;n++){const p=pagePlan(n),got=await check(p),want=judge(p);assert.deepEqual(Object.fromEntries(Object.keys(want).map(k=>[k,got[k]])),want,n+' '+JSON.stringify(p));seenPage[want.verdict]=(seenPage[want.verdict]??0)+1}
console.log('page',seenPage);

// ---- which values of the model decide
const edits=[];(function visit(x,path){if(x&&typeof x==='object'){Object.keys(x).forEach(k=>visit(x[k],[...path,k]));if(Array.isArray(x))x.forEach((v,i)=>edits.push([path.join('.')+' without '+(typeof v==='string'?v:i),m=>path.reduce((o,k)=>o[k],m).splice(i,1)]));return}
 if(!path.includes('decisions')||typeof x==='number')edits.push([path.join('.')+' = '+x,m=>{path.slice(0,-1).reduce((o,k)=>o[k],m)[path.at(-1)]=typeof x==='number'?x+1:x.length>1?'~'+x.slice(1):'~'}])})(interop,[]);
const M=Math.min(N,3000),limited=async f=>{try{return JSON.stringify(await f())}catch(e){return 'throws '+e.message}};
const base={worker:[],page:[]},plans={worker:[],page:[]};
for(let n=0;n<M;n++){plans.worker.push(plan(n));plans.page.push(pagePlan(n))}
for(const p of plans.worker)base.worker.push(await limited(()=>ask(p)));for(const p of plans.page)base.page.push(await limited(()=>check(p)));
const silent={worker:[],page:[]},nowhere=[];
for(const [label,edit] of edits){const m=clone(interop);edit(m);let any=false;
 for(const side of ['worker','page']){let seen=false;for(let n=0;n<M&&!seen;n++)seen=await limited(()=>(side==='worker'?ask:check)(plans[side][n],m))!==base[side][n];if(!seen)silent[side].push(label);any||=seen}
 if(!any)nowhere.push(label)}
console.log(edits.length,'changes to the model');
console.log('no effect on the worker',silent.worker.length,silent.worker);console.log('no effect on the page',silent.page.length,silent.page);console.log('no effect anywhere',nowhere.length,nowhere);
const controls=args.includes('--setup-controls');
const against=args.find(a=>a.startsWith('--parent='))?.slice(9);
if(controls)assert.ok(against,'Controls require a parent comparison');
if(against){
 assert.ok(flows);
 const parent=JSON.parse(readFileSync(against)),parentFlows=JSON.parse(parent.assets[sourcePath].bodyText).runtime.accountSetup?.flows;
 const before=load('/manager-app.js',['runCrossOsUserInteropCheck'],parentFlows?givenPage:plainPage,skipped,{from:parent});
 const both=async(p,make)=>{const log=[];return JSON.stringify([await limited(()=>check(p,interop,make,log)),log],(k,v)=>v===undefined?'undefined':v)};
 const want=[],few=plans.page.slice(0,M).map((p,n)=>n%4?p:n%8?{...p,refuse:1+(n>>3)%5}:{...p,custody:null,signer:false,who:p.who&&{...p.who,publicKeyRaw:KEY}});
 for(const p of few){const old=await both(p,before);assert.equal(await both(p,page),old,JSON.stringify(p));want.push(old)}
 console.log(few.length,'same requests and reports as the parent');
 if(controls){
  // The regular account setup suite never reaches the two gather closures.
  // Change each one in isolation and require a different request log or verdict.
  const path='/manager-app.js',text=image.assets[path].bodyText;
  // Start from a verified exchange and change one character at a time.
  // Keep the projected challenge and principal consistent across all four
  // statements so an unrelated mismatch cannot make the test pass.
  if(text.includes('function setupPlace(')){
   const valid=few.find(p=>!p.refuse&&judge(p).verdict==='verified');
   assert.ok(valid,'Need a complete account with a verified exchange');
   assert.equal((await check(valid)).verdict,'verified');
   let rejected=0;
   for(const index of [-1,0,1,2,3]){
    const length=index<0?valid.receipt.challenge.length:valid.receipt.statements[index].signature.length;
    for(let offset=0;offset<length;offset++){
     const p=clone(valid),r=p.receipt;
     const corrupt=value=>value.slice(0,offset)+'!'+value.slice(offset+1);
     if(index<0){
      r.challenge=corrupt(r.challenge);
      r.principal=principal(r.challenge);
      for(const {payload} of r.statements){
       payload[6]=r.challenge;
       payload[7]=r.principal;
      }
     }else r.statements[index].signature=corrupt(r.statements[index].signature);
     const result=await check(p);
     assert.equal(result.sent,1);
     assert.equal(result.verdict,'failed');
     assert.equal(result.peerUserContractResolved,false);
     assert.equal(result.signedPeer,null);
     assert.equal(await both(p,page),await both(p,before),'Different report at '+index+':'+offset);
     rejected++;
    }
   }
   assert.equal(rejected,43+4*86);
   console.log(rejected,'malformed challenges and signatures refused with matching reports');
  }
  for(const [marker,replacement] of text.includes('function setupPlace(')?[
   ['if(d.skip)return d.spare;const e=gql(','const e=gql('],
   ["Object.hasOwn(d,'spare')?e.catch(()=>d.spare):e;",'e;']
  ]:[
   ['k?null:l?gql(h,e,f)','false?null:l?gql(h,e,f)'],
   ['l?gql(h,e,f).catch(()=>null):gql(h,e,f)','gql(h,e,f)']
  ]){
   assert.equal(text.split(marker).length,2,'Missing gather control');
   const from={assets:{[path]:{bodyText:text.replace(marker,replacement)}}};
   const altered=load(path,['runCrossOsUserInteropCheck'],givenPage,skipped,{from});
   let detected=false;
   for(const [i,p] of few.entries())if(await both(p,altered)!==want[i]){detected=true;break}
   assert.ok(detected,'Missed gather change '+marker);
  }
  console.log('Both skipped-query and optional-failure changes detected');
 }
 // Each value of the two flows, one at a time.
 const setup=JSON.parse(image.assets[sourcePath].bodyText).runtime.accountSetup,changes=[];
 const roots=[['flows','interop'],['flows','exchange'],['rules','verdict'],['sending'],['interop'],...setup.codes?[['codes'],['rules','coded']]:[]],at=(m,path)=>path.reduce((o,k)=>o[k],m);
 for(const root of roots)(function visit(x,path){
  if(x&&typeof x==='object')return Object.keys(x).forEach(k=>visit(x[k],[...path,k]));
  changes.push([path.join('.')+' = '+x,m=>{at(m,path.slice(0,-1))[path.at(-1)]=x[0]==="'"?"'~"+x.slice(1):path[0]==='codes'?'~':'~'+x}]);
 })(at(setup,root),root);
 if(controls){
  // The else branch runs only with a false accountOk. An absent lookup
  // is also falsy, so force the opposite value to exercise that decision.
  const path=['flows','interop',5,'let','known',1,3];
  assert.equal(at(setup,path),'accountOk');
  changes.push(['forced known account',m=>{at(m,path.slice(0,-1))[3]='=true'}]);
 }
 const unseen=[];
 for(const [label,change] of changes){
  const m=clone(setup);change(m);const other=load('/manager-app.js',['runCrossOsUserInteropCheck'],givenPage,skipped,{setup:m});
  let seen=false;for(let n=0;n<few.length&&!seen;n++)seen=await both(few[n],other)!==want[n];
  if(!seen)unseen.push(label);
 }
 if(controls)assert.ok(!unseen.includes('forced known account'),'Missed forced account decision');
 console.log(changes.length,'changes to the flows, never seen:',unseen);
}
console.log(sha(raw));
