// Execute the generated cache effects in one module instance, as happens
// when a running worker handles more than one installation.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {loadHost} from './runtime.mjs';
import {images} from '../verifier/publisher-images.mjs';
const a={ledgerId:'a'.repeat(64)},b={ledgerId:'b'.repeat(64)};
const key='shared-test-key';
async function run(image,isolated){
 const [name,pin]=images[image];
 const raw=readFileSync('build/publisher-'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const text=JSON.parse(raw).assets['/artifacts/edge-translator-shim.js'].bodyText;
 const host=await loadHost(text+'\nexport {execEffect'+(isolated?',workspaceCache':'')+'};');
 const get=k=>host.execEffect({op:'cache_get',key},null,k);
 const set=(k,value)=>host.execEffect({op:'cache_set',key,value,ttlSec:120},null,k);
 await set(a,'first');
 assert.equal((await get(a)).value,'first');
 if(!isolated){
   assert.equal((await get(b)).value,'first');
   return;
 }
 assert.deepEqual(await get(b),{hit:false,value:null});
 await set(b,'second');
 assert.equal((await get(a)).value,'first');
 assert.equal((await get(b)).value,'second');
 await host.execEffect({op:'cache_del',key},null,b);
 assert.equal((await get(b)).hit,false);
 assert.equal((await get(a)).value,'first');
 await set(b,'again');
 host.workspaceCache(a).clear();
 assert.equal((await get(a)).hit,false);
 assert.equal((await get(b)).value,'again');
 for(const invalid of [null,{}, {ledgerId:''},{ledgerId:'bad'}]){
   await assert.rejects(get(invalid),/Ledger unavailable/);
   await assert.rejects(set(invalid,'bad'),/Ledger unavailable/);
 }
 assert.equal((await get(b)).value,'again');
}
await run('view',false);
await run('testnet',true);
console.log('Shared-key overlap reproduced on parent. Testnet get, set, delete and clear isolated. Eight invalid operations refused.');
