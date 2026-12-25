import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,released,unavailable} from '../../tests/ledger-activation.mjs';
import {offline} from '../foundation/verification/offline.mjs';
import {installGenesis} from './genesis.mjs';

// Test module only. Use after ALL production transformations. This modifies
// an isolated JS string, never the installable translator or its trust model.
export function exposeGenesisFixture(source){
 const anchor='return {PRIVATE_DIRECTORY,DirectoryUnavailable,';
 assert.equal(source.split(anchor).length,2);
 return source.replace(anchor,`return {
   resolveLedgerGenesis,
   activeKernel:()=>[...KERNEL_CACHE.values()][0]?.val,
   observed:kernel=>ledgerGenesisHooks.approved.has(kernel),
   activateGenesis({head,assets},ageMs=0,base){
     const ipns=base?[...KERNEL_CACHE.entries()].find(([,e])=>e.val===base)[0]:"test-only",at=Date.now();
     const kernel={manifest:{previewParam:"preview"},trustedKeys:new Set(),...base,
       assets:new Map(base?.assets),chunkManifest:new Map(base?.chunkManifest)};
     for(const [path,asset] of assets){
       kernel.assets.set(path,asset);
       kernel.chunkManifest.delete(path);
     }
     const grant=ledgerGenesisHooks.rememberGenesis(head,kernel,ipns);
     KERNEL_CACHE.set(ipns,{val:kernel,at,since:at-ageMs});
     if(grant)ledgerGenesisHooks.approved.set(kernel,{...grant,at:at-ageMs});
     return kernel;
   },
   PRIVATE_DIRECTORY,DirectoryUnavailable,`);
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const shim=readFileSync(new URL('../cloudflare/worker/shim52.mjs',import.meta.url),'utf8');
 const build=installGenesis(shim);
 const evaluate=source=>import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const {publisherHost}=await evaluate(exposeGenesisFixture(build));
 const service=publisherHost(null);
 const url=new URL('/mcp',service.ISSUER.discovery.issuer);
 const {resolveLedgerGenesis:read,activateGenesis:activate}=service;
 test('candidate emission deterministic and private',async()=>{
   assert.equal(installGenesis(shim),build);
   assert.throws(()=>installGenesis(shim+' '));
   const candidate=(await evaluate(build)).publisherHost(null);
   assert.equal(candidate.activateGenesis,undefined);
   assert.equal(candidate.resolveLedgerGenesis,undefined);
   assert.equal(candidate.readDirectory.toString(),(await evaluate(shim)).publisherHost(null).readDirectory.toString());
 });
 test('actual released head accepted by translator, no invented reviewer',async t=>{
   offline(t);
   const res=await service.serveEntry(new Request(new URL('/mcp-manifest.json',url)),{});
   assert.equal(res.status,200);
   const kernel=service.activeKernel();
   assert.ok(kernel);
   assert.equal(service.observed(kernel),true);
   assert.deepEqual(await read(kernel,url),unavailable);
   assert.deepEqual(await read(activate(released),url),unavailable);
 });
 test('unsigned successor isolated to tests, explicit scoped roles only',async()=>{
   const kernel=activate(fixture());
   const data=await read(kernel,url);
   assert.equal(data.available,true);
   assert.deepEqual(data.issuedCertificates.map(x=>x.certificate.subject),['uor://example']);
   data.issuedCertificates[0].certificate.role='operator';
   assert.equal((await read(kernel,url)).issuedCertificates[0].certificate.role,'maintainer');
   data.assertCurrent();
   activate(released);
   assert.throws(data.assertCurrent,/LEDGER_AUTHORITY_UNAVAILABLE/);
   assert.deepEqual(await read(kernel,url),unavailable);
 });
 test('no preview, bootstrap, arbitrary origin, hints, stale head or empty authority',async()=>{
   const kernel=activate(fixture());
   for(const path of ['/?bootstrap=1','/?candidate=test','/mcp?preview=1','https://invalid.example/mcp'])
     assert.deepEqual(await read(kernel,new URL(path,url)),unavailable);
   assert.deepEqual(await read({...kernel},url),unavailable);
   assert.deepEqual(await read(kernel,url,fixture()),unavailable);
   assert.deepEqual(await read(activate(fixture(),301000),url),unavailable);
   assert.deepEqual(await read(activate(fixture(g=>g.pureKappaGenesis.replayRoleBindings.pop())),url),unavailable);
   assert.deepEqual(await read(activate(fixture((_,id)=>id.certificate.subject='uor://other')),url),unavailable);
   assert.deepEqual(await read(activate({...fixture(),assets:new Map()}),url),unavailable);
 });
}
