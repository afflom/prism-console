// Verify JWKS separation on reviewed openCutover installations
// (policy.route.mode === 'reviewed'): /.well-known/jwks.json preserves the
// exact 4-key MCP namespace bytes and "blake3:..." ETag both with and without
// an active issuer, /.well-known/openid-configuration advertises
// /oauth/identity/jwks.json, and /oauth/identity/jwks.json serves only the
// issuer's OpenID keys (updating cleanly on rotation, refusing mid-dispatch
// rotation, invalid bindings, non-GET, and inactive issuers).
// Pass #27's build/dispatch-model dir as argv[2] to also run the real
// verifyAdmissionObservation('J-25', ...) verifier against both modes.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync} from 'node:crypto';
import {existsSync,readFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {blake3} from '@noble/hashes/blake3.js';
import {openCutover} from '../publisher/cutover.mjs';
import {reconstructParent151} from '../verifier/publisher-rehearsal.mjs';
import {disposableIssuer} from './disposable-issuer.mjs';
import {grantStorage} from './grant-store.mjs';
import {testAuthorities} from './identity-peers.mjs';
import {fixtureDirectory} from './runtime.mjs';
import './fixtures.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const measuredPath='build/measured-inventory-browser.json';
const useMeasured=existsSync(measuredPath);
const candidate=readFileSync(useMeasured?measuredPath:'build/inventory-browser.json');
const bundleDoc=JSON.parse(candidate);
const installation=sha(candidate);
assert.equal(installation,useMeasured
  ?'2a16d462dd7c1e0738f081516f68e9d0101f50c9d60407752078fa541e96526e'
  :'f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90');
const expectedJwksText=bundleDoc.assets['/.well-known/jwks.json'].bodyText;
const expectedJwks=JSON.parse(expectedJwksText);
const expectedEtag='"blake3:'+Buffer.from(blake3(Buffer.from(expectedJwksText))).toString('hex')+'"';
const archive=reconstructParent151();
const origin='https://prism.uor.foundation';
const pair=generateKeyPairSync('ed25519'),subject='uor://fixture-holder',pub=pair.publicKey.export({format:'jwk'}).x;
const directory=fixtureDirectory({subject,publicKey:{raw:pub}});
const {binding:identityPeer}=testAuthorities({subject,key:pub});
const {storage,tmp}=grantStorage();

const admissionArg=process.argv[2];
const verifyAdmissionObservation=admissionArg
  ?(await import(pathToFileURL(join(resolve(admissionArg),'verifier/admission.mjs')).href)).verifyAdmissionObservation
  :null;

try{
 async function provision(){
   const {model,keys}=await disposableIssuer();
   const issuerBinding={publisher:directory.publisher,clients:model.openid.clients,storage,keys};
   return {binding:Object.freeze({issuerBinding,identityPeer,installation,origin}),expected:model.openid.keys};
 }
 const first=await provision(),next=await provision();
 let selected=candidate,identity=undefined,routeMode='reviewed',reads=0,rotate=Infinity;
 const snapshot=()=>{
   if(++reads===rotate)identity=next.binding;
   return {policy:{directory,route:{mode:routeMode}},archive,candidate,identity};
 };
 const worker=openCutover({origin,snapshot,selectServingBytes:()=>selected});
 const get=(path,init)=>worker.fetch(new Request(origin+path,init));

 async function rpc(name,args={}){
   const r=await get('/mcp',{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
   assert.equal(r.status,200);
   const json=await r.json();
   assert.ok(json.result&&!json.result.isError,JSON.stringify(json.error??json.result?.structuredContent));
   return json.result.structuredContent;
 }

 async function checkJ25(label){
   const res=await get('/.well-known/jwks.json');
   assert.equal(res.status,200,label+' status');
   assert.equal(res.headers.get('x-prism-installation'),installation);
   assert.equal(res.headers.get('cache-control'),'no-store');
   assert.equal(res.headers.get('etag'),expectedEtag,label+' ETag mismatch');
   const text=await res.text();
   assert.equal(text,expectedJwksText,label+' namespace bytes changed');
   const jwks=JSON.parse(text);
   assert.equal(jwks.keys.length,4,label+' expected 4 namespace keys');
   if(verifyAdmissionObservation){
     const t=await rpc('prism_verify_testnet',{});
     const g=await rpc('prism_compile',{action:'rebuild_workspace',context:{view:'graph'}});
     const causal=await rpc('prism_verify_causal_state',{proposalUuid:'0'.repeat(80),expectedStatus:'pending',minLogIndex:1});
     const observed={jwks,etag:res.headers.get('etag'),ranks:t.ruleTableRankCount,ruleTable:t.ruleTableKappa,
       defects:t.plantedDefectsCaught,total:t.plantedDefectsTotal,source:g.sourceBlake3,causal};
     verifyAdmissionObservation('J-25',observed,bundleDoc);
   }
   console.log(`OK ${label}: 4 namespace keys + exact ETag${verifyAdmissionObservation?' + verifyAdmissionObservation(J-25)':''}`);
 }

 async function checkOpenId(label,expectedKeys){
   const discRes=await get('/.well-known/openid-configuration');
   assert.equal(discRes.status,200,label+' discovery status');
   assert.equal(discRes.headers.get('x-prism-installation'),installation);
   assert.equal(discRes.headers.get('cache-control'),'no-store');
   const disc=await discRes.json();
   assert.equal(disc.issuer,origin);
   assert.equal(disc.jwks_uri,origin+'/oauth/identity/jwks.json');

   const keysRes=await get('/oauth/identity/jwks.json');
   assert.equal(keysRes.status,200,label+' OpenID JWKS status');
   assert.equal(keysRes.headers.get('x-prism-installation'),installation);
   assert.equal(keysRes.headers.get('cache-control'),'no-store');
   const openid=await keysRes.json();
   assert.equal(openid.keys.length,expectedKeys.length);
   assert.deepEqual(openid.keys.map(k=>k.kid).sort(),expectedKeys.map(k=>k.kid).sort());
   for(const jwk of expectedKeys){
     const found=openid.keys.find(k=>k.kid===jwk.kid);
     assert.deepEqual(found,jwk,label+' OpenID key must omit ext/key_ops');
     assert.ok(!expectedJwks.keys.some(ns=>ns.kid===jwk.kid||ns.x===jwk.x),label+' namespace overlap');
   }
   console.log(`OK ${label}: /oauth/identity/jwks.json serves ${openid.keys.length} separated OpenID keys`);
 }

 // 1. Reviewed route WITHOUT identity.
 await checkJ25('reviewed without identity');
 assert.equal((await get('/oauth/identity/jwks.json')).status,503);

 // 2. Reviewed route WITH active issuer (initial keys).
 identity=first.binding;
 await checkJ25('reviewed with active issuer');
 await checkOpenId('initial issuer',first.expected);

 // 3. Negative controls: non-GET on OpenID JWKS, mid-dispatch rotation, mismatched bindings.
 assert.equal((await get('/oauth/identity/jwks.json',{method:'POST'})).status,405);
 for(const offset of [2,3]){
   identity=first.binding;rotate=reads+offset;
   assert.equal((await get('/oauth/identity/jwks.json')).status,503);
   identity=first.binding;rotate=reads+offset;
   assert.equal((await get('/.well-known/openid-configuration')).status,503);
 }
 rotate=Infinity;
 identity=next.binding;
 await checkJ25('reviewed after key rotation');
 await checkOpenId('rotated issuer',next.expected);

 for(const patch of [{origin:'https://wrong.test'},{installation:sha(archive)},{identityPeer:null}]){
   identity=Object.freeze({...next.binding,...patch});
   assert.equal((await get('/.well-known/jwks.json')).status,503);
   assert.equal((await get('/oauth/identity/jwks.json')).status,503);
 }

 // 4. Archive 1.51.0 remains completely untouched.
 selected=archive;identity=undefined;routeMode='archive';
 const archRoot=await get('/');
 assert.equal(archRoot.status,200);
 assert.equal(archRoot.headers.get('x-prism-installation'),sha(archive));
 const archJwks=await (await get('/.well-known/jwks.json')).json();
 for(const jwk of [...first.expected,...next.expected])assert.ok(!archJwks.keys.some(k=>k.kid===jwk.kid));
 const archOpenid=await get('/oauth/identity/jwks.json');
 assert.ok([404,503].includes(archOpenid.status)||!(await archOpenid.clone().json().catch(()=>({keys:[]}))).keys?.some(k=>[...first.expected,...next.expected].some(e=>e.kid===k.kid)));
 console.log(`OK 1.51.0 archive untouched (status=${archRoot.status}, /oauth/identity/jwks.json=${archOpenid.status})`);
 console.log(`ALL PASSED on ${useMeasured?'measured-inventory-browser (2a16d462)':'inventory-browser (f2d080a8)'}`);
}finally{
 rmSync(tmp,{recursive:true,force:true});
}
