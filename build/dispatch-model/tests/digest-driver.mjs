// Compare both delivered implementations against an independent maintained library.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blake3} from '@noble/hashes/blake3';
import {loadHost} from './runtime.mjs';
const raw=readFileSync('build/bundle.json'),bundle=JSON.parse(raw);
const edge=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const js=bundle.assets['/manager-app.js'].bodyText;
const start=js.indexOf('const UOR_TE = new TextEncoder()');
const end=js.indexOf('\n}',js.indexOf('function uorBlake3Hex('));
assert.ok(start>=0&&end>start);
const browser=Function(js.slice(start,end+2)+'\nreturn uorBlake3Hex;')();
const reference=b=>Buffer.from(blake3(b)).toString('hex');
const lengths=new Set([0,1,2,31,32,33,127,257,65535,65536,65537,1000003]);
for(const n of [64,128,1024,2048,3072,4096,5120,8192,15360,16384,32768,1048576])for(let d=-2;d<=2;d++)lengths.add(n+d);
const source=Uint8Array.from({length:Math.max(...lengths)+19},(_,i)=>(i*173+(i>>>8)*13+i%7)&255);
const inputs=[...Array.from(lengths,n=>source.subarray(13,n+13)),raw,'','a','Prism π 🚀','a\0b','á'.repeat(514)];
for(const data of inputs){
 const bytes=Buffer.from(data),expected=reference(bytes);
 assert.equal(edge.blake3Hex(data),expected);
 assert.equal(browser(data),expected);
 assert.deepEqual(Buffer.from(data),bytes);
}
console.log(inputs.length,'BLAKE3 digests per driver matched the independent library. Inputs unchanged.');
