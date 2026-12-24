// Reusable J-33 delegation check for an already-mounted signed common package.
// Caller supplies the verified installation, public authorization config,
// gateway fetch handler, and restart hook that remounts the same package and
// ledger without changing the signed directory.
import assert from 'node:assert/strict';
import {generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {reviewHostedDelegation} from '../verifier/mcp-delegation.mjs';
import {sha} from '../verifier/hosted-browser.mjs';
import {account,delegationJourney} from './mcp-delegation-journey.mjs';

export async function reviewDelegation({bytes,installation,authorization,gateway,restart}){
 assert.ok(Buffer.isBuffer(bytes)||bytes instanceof Uint8Array,'Expected bundle bytes');
 assert.equal(typeof gateway,'function','Expected gateway fetch function');
 assert.equal(typeof restart,'function','Expected restart function');
 assert.ok(installation&&installation.ledger,'Expected verified installation');
 const imageSha256=sha(bytes);
 assert.equal(imageSha256,installation.imageSha256,'Bundle bytes differ from verified installation');
 const {origin}=authorization??{};
 assert.ok(typeof origin==='string'&&origin.length>0,'Missing authorization origin');
 assert.equal(origin,installation.origin,'Authorization origin differs from verified installation');
 const authCfg={
   origin,
   clientId:origin+'/oauth/client-metadata.json',
   resource:origin+'/mcp',
   redirectUri:origin+'/oauth/callback'
 };
 assert.equal(authorization.clientId,authCfg.clientId,'Unexpected authorization clientId');
 assert.equal(authorization.resource,authCfg.resource,'Unexpected authorization resource');
 assert.equal(authorization.redirectUri,authCfg.redirectUri,'Unexpected authorization redirectUri');
 const ledgerSha256=installation.ledger.ledgerSha256;
 assert.match(ledgerSha256,/^[a-f0-9]{64}$/,'Missing installation ledger digest');

 // Negative control: unaudienced direct Bearer uor1. must be refused 401 on the
 // bound MCP slot with matching ledger and installation headers.
 const anonKey=generateKeyPairSync('ed25519');
 const badPayload='uor1.'+Buffer.from(JSON.stringify({
   sub:'uor://no-aud-'+randomBytes(4).toString('hex'),
   publicKeyRaw:anonKey.publicKey.export({format:'jwk'}).x,
   iat:Math.floor(Date.now()/1000)
 })).toString('base64url');
 const badRes=await gateway(new Request(authCfg.resource,{
   method:'POST',
   headers:{
     'content-type':'application/json',
     authorization:'Bearer '+badPayload+'.'+sign(null,Buffer.from(badPayload),anonKey.privateKey).toString('base64url')
   },
   body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'who_am_i',arguments:{}}})
 }));
 assert.equal(badRes.status,401,'Unaudienced direct bearer must be refused 401');
 assert.equal(badRes.headers.get('x-prism-ledger'),ledgerSha256,'Unaudienced control ledger mismatch');
 assert.equal(badRes.headers.get('x-prism-installation'),imageSha256,'Unaudienced control installation mismatch');

 const seen={checked:0,off:0};
 const worker={
   authorization:authCfg,
   async current(request){
     const response=await gateway(request);
     seen.checked++;
     if(response.headers.get('x-prism-ledger')!==ledgerSha256||
        response.headers.get('x-prism-installation')!==imageSha256){
       seen.off++;
       throw Error('Ledger or installation mismatch');
     }
     return response;
   }
 };

 const alice=account('owner-'+randomBytes(4).toString('hex'));
 const bob=account('other-'+randomBytes(4).toString('hex'));
 const manifest=JSON.parse(JSON.parse(bytes).assets['/mcp-manifest.json'].bodyText);
 const result=await delegationJourney({engine:'network',manifest,alice,bob,worker,restart});
 const {version}=JSON.parse(readFileSync(new URL('../node_modules/@modelcontextprotocol/sdk/package.json',import.meta.url),'utf8'));
 const installed={...installation,authorization:authCfg};
 const report={
   type:'prism.mcp-delegation.hosted.v1',
   scope:'publisher-testnet',
   environment:{bundleSha256:imageSha256,ledger:installation.ledger,responsesChecked:seen.checked,responsesOffLedger:seen.off},
   client:{name:'@modelcontextprotocol/sdk',version,separateProcess:true},
   result
 };
 reviewHostedDelegation(report,installed,'publisher-testnet');
 assert.equal(seen.off,0);
 return {
   id:'J-33',
   scope:report.scope,
   imageSha256,
   ledgerSha256,
   responsesChecked:seen.checked,
   responsesOffLedger:seen.off,
   unaudiencedStatus:badRes.status,
   result
 };
}
