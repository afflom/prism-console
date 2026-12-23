// Disconnected adapter for lifecycle tests only. No public listener or
// credentials. DNS and log reads stay inside the existing resolver fixture.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fixtureDirectory} from './runtime.mjs';
import {publisherResolver,origin} from './publisher-resolver.mjs';
import {recoverParent} from '../verifier/publisher-parent.mjs';
const packageDirectory=resolve('build/replay-fallback/package');
const review={origin,imageSha256:'a33a0f8cfe04a848704cd51427541db6d14675ffda0afcc89d10e1e60d6d6385',
 requestSha256:'0b713bcc661d7599b03fd53a74af99daf556eba4725e86ed3ae95754cf88640c',
 packageManifestSha256:'e8c04cf936ae2cfb33e4e5b3ea207457c14a32376c1a12c506e8e5e7629bf47e'};
let active,resolver;
export default {
 packageDirectory,review,
 bindings:()=>({directory:fixtureDirectory()}),
 async activate(pins,root){
   assert.equal(root,packageDirectory);
   resolver=await publisherResolver(readFileSync(resolve(root,'publisher-testnet.json')),
     async()=>{throw Error('Unexpected network')},false,undefined,false,undefined,'reviewed-fallback');
   active=pins;
 },
 resolveActive:site=>site===origin?active:null,
 async mount(pins,route){
   const r=await route.fetch(new Request(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})}));
   assert.equal(r.status,200);
   assert.equal(r.headers.get('x-prism-ledger'),pins.ledgerSha256);
   assert.ok((await r.json()).result.tools.some(t=>t.name==='prism_workspace_draft'));
   assert.deepEqual(resolver.unknown,[]);
   console.log('Disposable MCP route checked');
 },
 withdraw(pins){
   if(active)assert.deepEqual(active,pins);
   active=null;
 },
 async restore(pins,bytes){
   assert.equal(pins.origin,origin);
   assert.ok(bytes.equals(recoverParent()));
   const archived=await publisherResolver(readFileSync(resolve(packageDirectory,'publisher-testnet.json')),
     async()=>{throw Error('Unexpected network')},false,undefined,'archive',undefined,'reviewed-fallback');
   const parent=await archived.open('parent');
   const response=await parent('/mcp',{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})});
   assert.equal(response.status,200);
   assert.equal((await response.json()).result.tools.length,29);
   assert.deepEqual(archived.unknown,[]);
 }
};
