import {checkShell} from './shell-cache.mjs';
// Verify GraphQL envelope parity on openCutover for REVIEWED installations
// (current.identity set) while preserving 1.51.0 archive behavior, 401
// WWW-Authenticate passthrough, and response headers (x-prism-installation,
// cache-control: no-store). Uses measured-inventory-browser.json (2a16d462)
// or inventory-browser.json (f2d080a8) when measured file is absent.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {existsSync,readFileSync,rmSync} from 'node:fs';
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
const installation=sha(candidate);
assert.equal(installation,useMeasured
  ?'2a16d462dd7c1e0738f081516f68e9d0101f50c9d60407752078fa541e96526e'
  :'f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90');
const archive=reconstructParent151();
const origin='https://prism.uor.foundation';
const pair=generateKeyPairSync('ed25519'),subject='uor://fixture-holder',pub=pair.publicKey.export({format:'jwk'}).x;
const directory=fixtureDirectory({subject,publicKey:{raw:pub}});
const {binding:identityPeer}=testAuthorities({subject,key:pub});
const {storage,tmp}=grantStorage();

function bearer(claims){
 const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:pub,iat:Math.floor(Date.now()/1000),...claims})).toString('base64url');
 return 'Bearer '+msg+'.'+sign(null,Buffer.from(msg),pair.privateKey).toString('base64url');
}

try{
 const {model,keys}=await disposableIssuer();
 const issuerBinding={publisher:directory.publisher,clients:model.openid.clients,storage,keys};
 const reviewedIdentity=Object.freeze({issuerBinding,identityPeer,installation,origin});
 let selected=candidate,identity=reviewedIdentity,mode='reviewed',reads=0,rotate=Infinity;
 const served=[];
 const worker=openCutover({
   origin,
   snapshot:()=>{
     if(++reads===rotate)mode='archive';
     return {policy:{directory,route:{mode}},archive,candidate,identity};
   },
   selectServingBytes:()=>selected,
   onServed:row=>served.push(row)
 });

 await checkShell(req=>worker.fetch(req),origin,candidate,installation);
 const post=(path,body,headers={})=>worker.fetch(new Request(origin+path,{
   method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)
 }));
 const viaMcp=(args,auth)=>post('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:args}},
   auth?{authorization:auth}:{});
 const viaGql=(args,auth)=>post('/graphql',args,auth?{authorization:auth}:{});

 // Enroll the disposable maintainer via MCP first.
 const auth=bearer({aud:origin+'/mcp'});
 const prep=await (await viaMcp({query:'query($h:String!,$p:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$p)}',
   variables:{h:'fixture-holder',p:pub}})).json();
 const envStmt=prep.result.structuredContent.data.prepareAccountEnrollmentStatement;
 const enrollRes=await viaMcp({
   query:'mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',
   variables:{d:{payloadType:envStmt.payloadType,payloadBase64:envStmt.payloadBase64,publicKeyRaw:pub,
     signatureBase64:sign(null,Buffer.from(envStmt.paeBase64,'base64'),pair.privateKey).toString('base64')}}
 });
 assert.equal(enrollRes.status,200);

 // 1. Compare /graphql vs /mcp on whoAmI, { userAccount }, and evaluateGraphDelta
 //    for BOTH anonymous and authenticated maintainer subjects.
 const ops=[
   {name:'whoAmI',args:{query:'{ whoAmI }'}},
   {name:'userAccount',args:{query:'{ userAccount }'}},
   {name:'evaluateGraphDelta',args:{query:'query($o:JSON!){evaluateGraphDelta(operations:$o)}',variables:{o:[]}}},
 ];
 for(const binding of [reviewedIdentity,undefined]){
 identity=binding;
   for(const [label,tok] of [['anonymous',null],['authenticated',auth]]){
     for(const {name,args} of ops){
       const mRes=await viaMcp(args,tok);
       const gRes=await viaGql(args,tok);
       assert.equal(mRes.status,!tok&&name==='userAccount'?401:200);
       assert.equal(gRes.status,mRes.status,`${label} ${name} status mismatch`);
       assert.equal(gRes.headers.get('x-prism-installation'),installation);
       assert.equal(gRes.headers.get('cache-control'),'no-store');
       assert.equal(gRes.headers.get('content-type'),'application/json');
       const mJson=await mRes.json();
       const mBody=mRes.status===401?mJson:mJson.error?{error:mJson.error}:mJson.result.structuredContent;
       const gBody=await gRes.json();
       assert.deepEqual(gBody,mBody,`${label} ${name} body mismatch`);
       if(name==='whoAmI'&&tok)assert.equal(gBody.data?.whoAmI?.authenticated,true);
       console.log(`OK ${label} ${name}: HTTP ${gRes.status} matches /mcp`);
     }
   }
 }
 identity=reviewedIdentity;

 // 2. Malformed GraphQL envelopes refused (415 + 8 bad JSON shapes).
 const nonJson=await worker.fetch(new Request(origin+'/graphql',{method:'POST',headers:{'content-type':'text/plain'},body:'{ whoAmI }'}));
 assert.equal(nonJson.status,415);
 assert.equal(nonJson.headers.get('x-prism-installation'),installation);
 for(const bad of [
   {}, {query:''}, {query:'   '}, {query:42}, {query:'{ whoAmI }',extra:true},
   {query:'{ whoAmI }',operationName:123}, {query:'{ whoAmI }',variables:'not-json'}, {query:'{ whoAmI }',variables:[1,2]}
 ]){
   const r=await viaGql(bad,auth);
   assert.equal(r.status,400,'Expected 400 for '+JSON.stringify(bad));
   assert.equal(r.headers.get('x-prism-installation'),installation);
 }
 console.log('OK malformed GraphQL envelopes refused (415 + 8x 400)');

 // 3. Unrecognized/invalid bearer 401 + header preservation (never turned into 502).
 const badKey=generateKeyPairSync('ed25519');
 const badTokMsg='uor1.'+Buffer.from(JSON.stringify({sub:'uor://nobody',publicKeyRaw:badKey.publicKey.export({format:'jwk'}).x,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const badBearer='Bearer '+badTokMsg+'.'+sign(null,Buffer.from(badTokMsg),badKey.privateKey).toString('base64url');
 const m401=await viaMcp({query:'{ userAccount }'},badBearer);
 const g401=await viaGql({query:'{ userAccount }'},badBearer);
 assert.equal(g401.status,m401.status);
 assert.equal(g401.headers.get('x-prism-installation'),installation);
 assert.equal(g401.headers.get('cache-control'),'no-store');
 assert.equal(m401.status,401);
 assert.equal(g401.headers.get('www-authenticate'),m401.headers.get('www-authenticate'));
 console.log(`OK invalid bearer passthrough status=${g401.status} (matches /mcp, never 502)`);

 // Refuse a policy change during dispatch even with unchanged bytes.
 rotate=reads+3;
 assert.equal((await viaGql(ops[0].args,auth)).status,503);
 // 4. Archive 1.51.0 (identity=undefined) stays on the direct kernel path untouched.
 selected=archive;identity=undefined;
 const archRes=await worker.fetch(new Request(origin+'/'));
 assert.equal(archRes.status,200);
 assert.equal(archRes.headers.get('x-prism-installation'),sha(archive));
 assert.equal(archRes.headers.get('cache-control'),'no-store');
 const archGql=await worker.fetch(new Request(origin+'/graphql',{method:'POST',headers:{'content-type':'text/plain'},body:'{ whoAmI }'}));
 assert.notEqual(archGql.status,415,'Archive path must not enter reviewed graphPost');
 console.log(`OK 1.51.0 archive untouched (HTTP ${archRes.status}, direct /graphql status ${archGql.status})`);
 console.log(`ALL PASSED on ${useMeasured?'measured-inventory-browser (2a16d462)':'inventory-browser (f2d080a8)'}; onServed calls=${served.length}`);
}finally{
 rmSync(tmp,{recursive:true,force:true});
}
