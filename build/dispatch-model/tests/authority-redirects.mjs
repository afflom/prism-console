// The identity client registry and the MCP consent effect are separate
// protocols. A loopback exception in MCP cannot be used by the issuer.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadHost,sourcePath} from './runtime.mjs';
const raw=readFileSync('build/factored-directory.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),'d49cef419ad9de26dd403e7655065b448498704b1fb7c3a50cb5f251b5dd4c89');
const image=JSON.parse(raw);
const {issuer:{discovery}}=JSON.parse(image.assets[sourcePath].bodyText).runtime;
const {issuerClient,consentDocument,renderConsent,issuerForm}=await loadHost(
 image.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {issuerClient,consentDocument,renderConsent,issuerForm};');
const client_id='tester',secure='https://client.example/callback';
const client=redirect_uri=>({client_id,redirect_uri,algorithm:'EdDSA'});
const authorize=(redirect_uri,extra={})=>{
 const u=new URL(discovery.authorization_endpoint);
 u.search=new URLSearchParams({client_id,redirect_uri,scope:'openid',response_type:'code',code_challenge_method:'S256',code_challenge:'a'.repeat(43),...extra});
 return consentDocument(u,[client(redirect_uri)]);
};
const mcp=redirect_uri=>renderConsent({claims:{redirect_uri}});
const nonces=new Set();
async function protectedPage(response){
 assert.equal(response.status,200);
 assert.equal(response.headers.get('x-frame-options'),'DENY');
 const policy=response.headers.get('content-security-policy');
 for(const name of ['default-src','frame-ancestors','base-uri','form-action'])assert.ok(policy.split('; ').includes(name+" 'none'"));
 const nonce=policy.match(/script-src 'nonce-([^']+)'/)[1];
 assert.ok(!nonces.has(nonce));
 nonces.add(nonce);
 const page=await response.text();
 const scripts=[...page.matchAll(/<script\b([^>]*)>/g)];
 assert.ok(scripts.length&&scripts.every(m=>m[1].includes('nonce="'+nonce+'"')));
}
await protectedPage(mcp(secure));
await protectedPage(authorize(secure,{nonce:'n'.repeat(512)}));
assert.equal(authorize(secure,{nonce:'n'.repeat(513)}).status,400);
assert.equal(issuerClient([client(secure),client(secure)],client_id),undefined);
for(const uri of ['http://localhost:8111/cb','http://127.0.0.1:8122/cb','http://[::1]:8133/cb']){
 await protectedPage(mcp(uri));
 assert.equal(authorize(uri).status,400);
}
for(const uri of ['http://localhost.example/cb','http://127.0.0.10/cb','http://localhost@other.example/cb','https://x@client.example/cb',secure+'#',secure+'#x']){
 assert.equal(mcp(uri).status,400);
 assert.equal(authorize(uri).status,400);
}
for(const key of ['code','state','error','iss'])assert.equal(authorize(secure+'?'+key+'=x').status,400);
for(const length of [2048,2049]){
 const fields=issuerForm([['state','x'.repeat(length)]],['state']);
 assert.equal(fields?.state.length,length===2048?2048:undefined);
}
console.log('Issuer HTTPS and MCP loopback policies, five distinct CSP nonces and input limits verified');
