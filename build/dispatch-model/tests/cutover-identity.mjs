// Offline dispatch test only. The two pins stand in for a serving decision.
// The signed queue and route policy are tested separately by #38.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {readFileSync,rmSync} from 'node:fs';
import {openCutover} from '../publisher/cutover.mjs';
import {reconstructParent151} from '../verifier/publisher-rehearsal.mjs';
import {disposableIssuer} from './disposable-issuer.mjs';
import {grantStorage} from './grant-store.mjs';
import {testAuthorities} from './identity-peers.mjs';
import {fixtureDirectory} from './runtime.mjs';
import './fixtures.mjs';
const replay=process.argv.includes('--replay');
const sha=b=>createHash('sha256').update(b).digest('hex');
const candidate=readFileSync(replay?'build/common-replay.json':'build/common-host.json'),archive=reconstructParent151();
const installation=sha(candidate),origin='https://prism.uor.foundation';
assert.equal(installation,replay?'d5bd759330a81aade018c8e9fc83ed068838cc0bb89690ab40e0c18742180c01':'f8d4d399fcce4eac50bd287684a39cf401312b4326b91472d85e2d0cc7ad97f6');
assert.equal(sha(archive),'4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01');
const pair=generateKeyPairSync('ed25519'),subject='uor://fixture-holder',key=pair.publicKey.export({format:'jwk'}).x;
const directory=fixtureDirectory({subject,publicKey:{raw:key}});
const {binding:identityPeer,calls}=testAuthorities({subject,key});
const {storage,tmp}=grantStorage();
try{
 async function provision(){
   const {model,keys}=await disposableIssuer();
   const issuerBinding={publisher:directory.publisher,clients:model.openid.clients,storage,keys};
   return {binding:Object.freeze({issuerBinding,identityPeer,installation,origin}),expected:model.openid.keys};
 }
 const first=await provision(),next=await provision();
 let selected=candidate,identity=first.binding,reads=0,rotate=Infinity;
 const served=[];
 const snapshot=()=>{
   if(++reads===rotate)identity=next.binding;
   return {policy:{directory},archive,candidate,identity};
 };
 const open=()=>openCutover({origin,snapshot,onServed:row=>served.push(row),selectServingBytes:()=>selected});
 const worker=open();
 const get=(path,slot=worker)=>slot.fetch(new Request(origin+path));
 const discovery='/.well-known/openid-configuration';
 async function verify(slot,expected){
   const res=await get(discovery,slot);
   assert.equal(res.status,200);
   assert.equal(res.headers.get('x-prism-installation'),installation);
   assert.equal(res.headers.get('cache-control'),'no-store');
   const doc=await res.json();
   assert.equal(doc.issuer,origin);
   assert.equal(doc.jwks_uri,origin+'/.well-known/jwks.json');
   const keys=await (await get('/.well-known/jwks.json',slot)).json();
   const namespace=JSON.parse(JSON.parse(candidate).assets['/.well-known/jwks.json'].bodyText).keys;
   assert.deepEqual(keys.keys.map(k=>k.kid).sort(),[...namespace,...expected].map(k=>k.kid).sort());
   for(const jwk of expected)assert.deepEqual(keys.keys.find(k=>k.kid===jwk.kid),{...jwk,ext:true,key_ops:['verify']});
 }
 await verify(worker,first.expected);
 const serve=(path,init)=>worker.fetch(new Request(origin+path,init));
 async function ask(query,variables){
   const res=await serve('/mcp',{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}})});
   assert.equal(res.headers.get('x-prism-installation'),installation);
   const result=(await res.json()).result.structuredContent;
   assert.ok(result.data&&!result.errors,result.code);
   return result.data;
 }
 const {prepareAccountEnrollmentStatement:p}=await ask('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',{h:'fixture-holder',pk:key});
 const d={payloadType:p.payloadType,payloadBase64:p.payloadBase64,publicKeyRaw:key,
   signatureBase64:sign(null,Buffer.from(p.paeBase64,'base64'),pair.privateKey).toString('base64')};
 const {registerUserAccount}=await ask('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d});
 assert.equal(registerUserAccount.enrolled,true);
 const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:key,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const authorization='Bearer '+msg+'.'+sign(null,Buffer.from(msg),pair.privateKey).toString('base64url');
 const reply=await worker.fetch(new Request(origin+'/oauth/identity/projections',{method:'POST',
   headers:{authorization,'content-type':'application/json'},body:JSON.stringify({nonce:randomBytes(32).toString('base64url')})}));
 assert.equal(reply.status,200);
 const result=await reply.json();
 assert.equal(result.verdict,'verified');
 assert.equal(result.statements.length,4);
 assert.ok(calls.length);
 for(const row of result.statements)assert.equal(row.payload[1],origin);
 for(const offset of [2,3]){
   identity=first.binding;rotate=reads+offset;
   const count=served.length;
   assert.equal((await get(discovery)).status,503);
   assert.equal(served.length,count);
 }
 await verify(worker,next.expected);
 await verify(open(),next.expected);
 for(const patch of [{origin:'https://wrong.test'},{installation:sha(archive)},{identityPeer:null}]){
   identity=Object.freeze({...next.binding,...patch});
   assert.equal((await get(discovery)).status,503);
 }
 selected=archive;identity=next.binding;
 assert.equal((await get('/')).status,503);
 identity=undefined;
 const restored=await get('/');
 assert.equal(restored.status,200);
 assert.equal(restored.headers.get('x-prism-installation'),sha(archive));
 const restoredKeys=await get('/.well-known/jwks.json');
 assert.equal(restoredKeys.status,200);
 const archived=await restoredKeys.text();
 assert.ok(JSON.parse(archived).keys.length);
 for(const jwk of [...first.expected,...next.expected])assert.ok(!archived.includes(jwk.kid));
 console.log('Stable issuer, four projections, rotation, mismatches and archived fallback passed');
}finally{rmSync(tmp,{recursive:true,force:true})}
