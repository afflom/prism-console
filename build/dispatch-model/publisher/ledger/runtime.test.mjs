import assert from 'node:assert/strict';
import {test} from 'node:test';
import {existsSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {offline} from '../foundation/verification/offline.mjs';
import {initialize} from '../foundation/storage.mjs';
import {layoutDigest} from '../foundation/partitions.mjs';
import {assemble} from './assemble.mjs';
import {openLedgerRuntime} from './runtime.mjs';

async function fixture(t){
 const replay=offline(t);
 const root=mkdtempSync(join(tmpdir(),'prism-runtime-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const source=assemble(),hostPath=join(root,'ledger.mjs');
 writeFileSync(hostPath,source);
 const {publisherHost}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const {ISSUER}=publisherHost(null);
 const databases=[0,1].map(i=>{
   const databasePath=join(root,i+'.sqlite');
   return {databasePath,databaseId:initialize({databasePath})};
 });
 const pin=layoutDigest(ISSUER,databases);
 return {options:{hostPath,layout:{pin,databases}},replay,ISSUER,source};
}

test('only the pinned module and a complete existing partition layout can open',async t=>{
 const {options,source}=await fixture(t);
 const {layout,hostPath}=options;
 const [a,b]=layout.databases;
 const missing=b.databasePath+'.missing';
 const refuse=patch=>assert.rejects(openLedgerRuntime({...options,...patch}));
 await refuse({directoryPath:'unused'});
 await refuse({issuerSource:{}});
 await refuse({layout:undefined});
 await refuse({layout:{...layout,databases:[b,a]}});
 await refuse({layout:{...layout,databases:[a,{...b,databasePath:a.databasePath}]}});
 await refuse({layout:{...layout,databases:[{...a,databasePath:b.databasePath},{...b,databasePath:a.databasePath}]}});
 await refuse({layout:{...layout,databases:[a,{...b,databasePath:missing}]}});
 assert.equal(existsSync(missing),false);
 writeFileSync(hostPath,'!'+source.slice(1));
 await assert.rejects(openLedgerRuntime(options),/digest mismatch/);
});

test('signed 1.52 without replay authority preserves discovery and refuses directory-dependent reads',async t=>{
 const {options,ISSUER,replay}=await fixture(t);
 const service=await openLedgerRuntime(options);
 const {origin,fetch,close}=service;
 t.after(close);
 assert.equal(origin,'https://prism.uor.foundation');
 for(const url of ['http://prism.uor.foundation/','https://other.invalid/',origin+'/#preview'])
   assert.equal((await fetch(new Request(url))).status,403);
 assert.equal((await fetch(new Request(origin,{headers:{host:'other.invalid'}}))).status,403);
 assert.equal(replay.lookups(),0);
 const discovery=await fetch(new Request(origin+ISSUER.grants.routes.metadata));
 assert.equal(discovery.status,200);
 assert.equal((await discovery.json()).issuer,origin);
 const post=(path,body)=>fetch(new Request(origin+path,{method:'POST',
   headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify(body)}));
 const tools=await post('/mcp',{jsonrpc:'2.0',id:1,method:'tools/list'});
 assert.equal(tools.status,200);
 assert.ok((await tools.json()).result.tools.some(t=>t.name==='get_workspace'));
 for(const response of [
   await post('/graphql',{query:'{ whoAmI }'}),
   await post('/mcp',{jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'get_workspace',arguments:{}}})
 ]){
   assert.equal(response.status,503);
   assert.deepEqual(await response.json(),{error:'PUBLISHER_DIRECTORY_UNAVAILABLE'});
 }
 assert.ok(replay.lookups()>=2);
 await Promise.all([close(),close()]);
 assert.equal((await fetch(new Request(origin))).status,503);
 const reopened=await openLedgerRuntime(options);
 await reopened.close();
});
