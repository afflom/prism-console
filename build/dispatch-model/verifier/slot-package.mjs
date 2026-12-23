// Verify the materialized package independently of its request. The operator
// supplies the reviewed slot and manifest pins as a pair, outside the slot.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
const sha=b=>createHash('sha256').update(b).digest('hex');
const files=['publisher-testnet.json','publisher-installation-request.json','storage.mjs',
 'slot.mjs','recovery-1.51.0.json','pinned.mjs'];

export function bindSlotPackage(installation,requestSha256,env){
 const {PRISM_PACKAGE_DIR:directory,PRISM_PACKAGE_PIN:packageManifestSha256,PRISM_SLOT_PIN:slot}=env;
 for(const pin of [slot,requestSha256,packageManifestSha256,installation.imageSha256]){
   assert.match(pin,/^[a-f0-9]{64}$/);
   assert.notEqual(pin,'0'.repeat(64));
 }
 assert.equal(slot,installation.slotSha256,'Wrong installed slot');
 const read=name=>{
   const file=join(directory,name);
   assert.ok(lstatSync(file).isFile(),'Expected regular package file');
   return readFileSync(file);
 };
 const manifest=read('SHA256SUMS');
 assert.equal(sha(manifest),packageManifestSha256,'Wrong package variant');
 const hashes=files.map(name=>sha(read(name)));
 const expected=files.map((name,i)=>hashes[i]+'  '+name+'\n').join('');
 assert.ok(manifest.equals(Buffer.from(expected)),'Package files differ from manifest');
 assert.equal(hashes[0],installation.imageSha256,'Package image differs');
 assert.equal(hashes[1],requestSha256,'Package request differs');
 return {...installation,requestSha256,packageManifestSha256};
}
