import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chmodSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,statSync,symlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {initialize,openStorage} from '../foundation/storage.mjs';
import {layoutDigest,openPartitions} from '../foundation/partitions.mjs';
import {openRuntime} from '../foundation/runtime.mjs';
import {openLedgerRuntime} from './runtime.mjs';
import {assemble} from './assemble.mjs';
import {commission} from './commission.mjs';

const original=fileURLToPath(new URL('../cloudflare/worker/shim52.mjs',import.meta.url));
const bytes=readFileSync(original);
assert.equal(createHash('sha256').update(bytes).digest('hex'),'0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
const {publisherHost}=await import('data:text/javascript;base64,'+bytes.toString('base64'));
const {ISSUER:issuer}=publisherHost(null);
function fixture(t){
 const parent=mkdtempSync(join(tmpdir(),'prism-commission-'));
 t.after(()=>rmSync(parent,{recursive:true,force:true}));
 return {root:join(parent,'store'),issuer,partitions:2};
}

test('one installation preserves the same pinned layout and durable data across both runtime opens',async t=>{
 const spec=fixture(t),{root}=spec;
 const result=await Promise.allSettled([commission(spec),commission(spec)]);
 assert.deepEqual(result.map(r=>r.status).sort(),['fulfilled','rejected']);
 const {pin,databases}=result.find(r=>r.status==='fulfilled').value;
 assert.equal(databases.length,2);
 assert.equal(new Set(databases.map(d=>d.databaseId)).size,2);
 assert.equal(pin,layoutDigest(issuer,databases));
 const path=join(root,'layout.json');
 assert.equal(statSync(root).mode&0o7777,0o700);
 for(const file of [path,...databases.map(d=>d.databasePath)])
   assert.equal(statSync(file).mode&0o7777,0o600);
 const layout=JSON.parse(readFileSync(path,'utf8'));
 assert.deepEqual(layout,{pin,databases});
 const key=issuer.grants.session.storage.session+'0'.repeat(64);
 const store=await openPartitions({issuer,databases,pin});
 try{await store.storage.transaction(tx=>tx.put(key,'retained'),key)}
 finally{await store.close()}

 const hostPath=join(root,'..','translator.mjs');
 writeFileSync(hostPath,assemble());
 const directoryPath=join(root,'..','absent.json');
 const released=await openRuntime({hostPath:original,directoryPath,layout});
 await released.close();
 assert.equal(existsSync(directoryPath),false);
 const ledger=await openLedgerRuntime({hostPath,layout});
 await ledger.close();
 await assert.rejects(commission(spec),{code:'EEXIST'});
 const reopened=await openPartitions({issuer,databases:layout.databases,pin});
 try{assert.equal(await reopened.storage.transaction(tx=>tx.get(key),key),'retained')}
 finally{await reopened.close()}
});

test('partial initialization, even an empty root, cannot trigger a reset',async t=>{
 const spec=fixture(t),{root}=spec;
 mkdirSync(root,{mode:0o700});
 await assert.rejects(commission(spec),{code:'EEXIST'});
 const databasePath=join(root,'0.sqlite'),databaseId=initialize({databasePath});
 const staging=join(root,'layout.json.pending');
 writeFileSync(staging,'incomplete',{mode:0o600});
 await assert.rejects(commission(spec),{code:'EEXIST'});
 assert.deepEqual(readdirSync(root).sort(),['0.sqlite','layout.json.pending']);
 assert.equal(readFileSync(staging,'utf8'),'incomplete');
 const partial=openStorage({databasePath,databaseId});
 await partial.close();
});

test('invalid input and noncanonical parents leave no installation behind',async t=>{
 const spec=fixture(t),{root}=spec;
 for(const partitions of [undefined,0,1.5,257])
   await assert.rejects(commission({...spec,partitions}));
 await assert.rejects(commission({...spec,issuer:{}}));
 await assert.rejects(commission({...spec,root:'relative'}));
 const shared=root+'-shared';
 mkdirSync(shared);chmodSync(shared,0o750);
 await assert.rejects(commission({...spec,root:join(shared,'store')}));
 assert.deepEqual(readdirSync(shared),[]);
 const alias=root+'-alias';
 symlinkSync(join(root,'..'),alias);
 await assert.rejects(commission({...spec,root:join(alias,'store')}));
 assert.equal(existsSync(root),false);
});
