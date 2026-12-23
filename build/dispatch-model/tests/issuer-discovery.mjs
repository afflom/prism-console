// Run the installed worker with directory and ledger but no issuer binding.
// The two fallback documents must match the admitted OAuth model exactly.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {initialize,openStorage} from '../publisher/storage.mjs';
import {fixtureDirectory,loadHost} from './runtime.mjs';

export async function checkFallback(raw,dir,origin){
 const {assets}=JSON.parse(raw);
 const oauth=JSON.parse(assets['/artifacts/oauth-protocol-model.json'].bodyText);
 const {default:worker}=await loadHost(assets['/artifacts/edge-translator-shim.js'].bodyText);
 const id=randomBytes(32).toString('hex'),file=join(dir,'fallback.sqlite');
 initialize(file,id);
 const db=openStorage(file,id);
 try{
   const env={PRISM_DIRECTORY:fixtureDirectory(),PRISM_LEDGER_ID:id,PRISM_WORKSPACE_LEDGER:db.service};
   const get=path=>worker.fetch(new Request(origin+path),env);
   for(const [path,expected] of [
     ['/.well-known/openid-configuration',oauth.openidConfiguration],
     ['/.well-known/oauth-authorization-server',oauth.authorizationServerMetadata]
   ]){
     const response=await get(path);
     assert.equal(response.status,200);
     assert.deepEqual(await response.json(),expected);
     assert.ok(!expected.scopes_supported.includes('openid'));
   }
   const disabled=await get('/oauth/identity/authorize');
   assert.equal(disabled.status,503);
   assert.equal((await disabled.json()).error,'temporarily_unavailable');
 }finally{await db.close()}
}
