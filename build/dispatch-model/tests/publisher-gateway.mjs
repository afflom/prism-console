// No listener, resolver authority or real receipts. Package the selected
// test image with new nonextractable key pairs for each invocation.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mountTestnet} from '../publisher/gateway.mjs';
import {initialize} from '../publisher/storage.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {modeledRequest} from '../verifier/publisher-installation.mjs';
import {disposableIssuer} from './issuer-peer.mjs';
import {publisherResolver} from './publisher-resolver.mjs';
import {fixtureDirectory} from './runtime.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const dir=mkdtempSync(join(tmpdir(),'gateway-'));
const image=process.argv[2],bytes=readFileSync(image),imageSha256=sha(bytes);
const variant=imageSha256.startsWith('2b032237')?'issuer-bound':'issuer-reviewed';
const resolver=await publisherResolver(bytes,async()=>{throw Error('external')},false,undefined,false,undefined,variant);
const {keys,model}=await disposableIssuer();
const {origin}=model;
const modelBytes=Buffer.from(canonical(model)),modelSha256=sha(modelBytes);
const spec=modeledRequest(bytes,modelBytes,{modelSha256,imageSha256});
const requestSha256=sha(canonical(spec));
const path=join(dir,'public.json'),packageDirectory=join(dir,'package'),database=join(dir,'private.sqlite');
let gateway;
try{
 writeFileSync(path,modelBytes);
 const packageManifestSha256=execFileSync(process.execPath,['bootstrap/package-slot.mjs',packageDirectory,
  '--model-grants',path,modelSha256,image,imageSha256,requestSha256],{encoding:'utf8'}).trim();
 const slotSha256=sha(randomBytes(32)),ledgerSha256=sha(randomBytes(32));
 const pins={origin,imageSha256,ledgerSha256,slotSha256,requestSha256,packageManifestSha256};
 initialize(database,ledgerSha256);
 let active={...pins};
 const resolveActive=async site=>{assert.equal(site,origin);if(active===undefined)throw Error('private detail');return active};
 const bindings={database,directory:fixtureDirectory(),openid:{keys}};
 const options={packageDirectory,pins,resolveActive,bindings};
 for(const origin of ['https://prism.uor.foundation','https://wrong.workers.dev','http://bridge.test']){
   await assert.rejects(mountTestnet({...options,pins:{...pins,origin}}),assert.AssertionError);
 }
 await assert.rejects(mountTestnet({...options,resolveActive:undefined}),TypeError);
 await assert.rejects(mountTestnet({...options,bindings:{...bindings,directory:null}}),/installation mismatch/);
 active={...pins,ledgerSha256:sha('different ledger')};
 await assert.rejects(mountTestnet({...options,pins:active}),/private storage/);
 for(const key of Object.keys(pins)){
   active={...pins,[key]:sha('changed')};
   await assert.rejects(mountTestnet(options),/selection unavailable/);
 }
 for(const key of ['imageSha256','requestSha256','packageManifestSha256']){
   active={...pins,[key]:sha('changed')};
   await assert.rejects(mountTestnet({...options,pins:active}),/Package|package/);
 }
 active={...pins};
 await assert.rejects(mountTestnet({...options,bindings:{...bindings,openid:null}}),/issuer binding/);
 let reads=0;
 await assert.rejects(mountTestnet({...options,resolveActive:async()=>++reads===1?active:null}),/selection unavailable/);
 for(let i=0;i<2;i++){
   gateway=await mountTestnet(options);
   const get=path=>gateway.fetch(new Request(new URL(path,origin)));
   const tools=()=>gateway.fetch(new Request(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',method:'tools/list',params:{},id:1})}));
   assert.equal((await get('/reviewed-successor')).status,404);
   const reply=await tools();
   assert.equal(reply.status,200);
   assert.equal(reply.headers.get('x-prism-ledger'),ledgerSha256);
   assert.ok((await reply.json()).result.tools.some(t=>t.name==='prism_workspace_draft'));
   assert.equal((await get('https://prism.uor.foundation/mcp')).status,403);
   assert.equal((await (await get('/.well-known/openid-configuration')).json()).issuer,origin);
   assert.deepEqual((await (await get(model.openid.jwksPath)).json()).keys,model.openid.keys);
   for(const key of Object.keys(pins)){
     active={...pins,[key]:sha('changed')};
     const denied=await tools();
     assert.equal(denied.status,503);assert.equal(await denied.text(),'');
   }
   active=undefined;
   const error=await tools();
   assert.equal(error.status,503);assert.equal(await error.text(),'');
   active=null;
   assert.equal((await tools()).status,503);
   active={...pins};
   await gateway.close();
   assert.equal((await tools()).status,503);
 }
 if(process.argv[3])await (await import("./gateway-member.mjs")).checkMemberRestart(options,process.argv[3]);
 assert.deepEqual(resolver.unknown,[]);
 console.log(variant,'two gateway opens, MCP, issuer and JWKS, stale selection, missing binding, wrong package and closed gateway checked');
}finally{
 await gateway?.close();
 rmSync(dir,{recursive:true,force:true});
}
