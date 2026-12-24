// Verify the direct callers without starting a provider or enrolling anyone.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {bearer} from './reader-session.mjs';
function caller(file,name,bindings={}){
 const source=readFileSync(new URL(file,import.meta.url),'utf8'),marker='const '+name+'=';
 assert.equal(source.split(marker).length,2);
 const start=source.indexOf(marker)+marker.length;
 const {end}=parseExpressionAt(source,start,{ecmaVersion:'latest'});
 return Function('crypto',...Object.keys(bindings),'return '+source.slice(start,end))(crypto,...Object.values(bindings));
}
const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519'),key=privateKey.export({format:'jwk'});
const owner=caller('provider-link-hosted.mjs','bearerToken'),enroll=caller('enrollment-hosted.mjs','bearerFor');
for(const origin of ['https://bridge.test','https://second.test']){
 const endpoint=origin+'/mcp',subject='uor://holder';
 const agent=caller('self-generation-agent.mjs','bearer',{hasBearer:false,jwk:key,privateKey,endpoint,
   expectedLedger:'0'.repeat(64),sign:crypto.sign});
 for(const token of [owner(origin,subject,key.x,privateKey),enroll(origin,subject,key.x,privateKey).slice(7),agent(),bearer({key},endpoint)]){
   const [prefix,payload,signature]=token.split('.');
   assert.equal(prefix,'uor1');
   const claims=JSON.parse(Buffer.from(payload,'base64url'));
   assert.equal(claims.aud,endpoint);
   assert.equal(claims.publicKeyRaw,key.x);
   assert.ok(crypto.verify(null,Buffer.from(prefix+'.'+payload),publicKey,Buffer.from(signature,'base64url')));
 }
 assert.equal(bearer({token:'fixture'},endpoint),'fixture');
}
console.log('Eight direct signatures matched their private MCP audience');
