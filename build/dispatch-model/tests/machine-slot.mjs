// Exercise #35's actual isolated worker. Keep all transport inside the
// disconnected resolver. Refusals are not publisher evidence.
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
const bridge=resolve(process.argv[2]),root=join(bridge,'build/review-v2');
const {publisherResolver}=await import(join(bridge,'tests/publisher-resolver.mjs'));
const {slotProbe}=await import(join(bridge,'tests/slot-probe.mjs'));
const {fixtureDirectory}=await import(join(bridge,'tests/runtime.mjs'));
const read=file=>readFileSync(join(root,file));
const raw=read('publisher-testnet.json');
const {authorization}=JSON.parse(read('publisher-installation-request.json'));
const {origin}=authorization;
assert.equal(origin,'https://review.test');
const dir=mkdtempSync(join(tmpdir(),'machine-slot-'));
const key={...generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}),kid:'fixture'};
const resolver=await publisherResolver(raw,async()=>{throw Error('External request')},false,undefined,false,undefined,'alternate');
try{
 const probe=await slotProbe(root,dir,origin,raw,'alternate');
 for(let n=0;n<2;n++){
   const connection=probe.connection({...authorization,key});
   const env={PRISM_DIRECTORY:fixtureDirectory()};
   async function call(path,init={}){
     const r=await connection.send(path,init,env);
     assert.equal(r.status,200,path);
     assert.equal(r.headers.get('x-prism-ledger'),probe.ledgerSha256);
     return r.json();
   }
   try{
     const rpc=await call('/mcp',{method:'POST',headers:{'content-type':'application/json'},
       body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'prism_compile',arguments:{action:'project_oauth'}}})});
     const projected=rpc.result.structuredContent;
     for(const name of ['oauth-authorization-server','oauth-protected-resource'])
       assert.deepEqual(await call('/'+name+'.json'),projected[name]);
     assert.equal(projected['openid-configuration'].issuer,origin);
     const oidc=await connection.send('/.well-known/openid-configuration',{},env);
     assert.equal(oidc.status,503);
     const keys=await call('/.well-known/jwks.json');
     assert.equal(keys.keys[0].x,key.x);
     assert.notDeepEqual(projected.jwks,keys);
   }finally{await connection.close()}
 }
 assert.equal(probe.writes(),0);
 console.log('Two cold opens. OpenID unavailable and projected keys differ from the bound key. Zero writes.');
}finally{
 resolver.restore?.();
 rmSync(dir,{recursive:true,force:true});
}
