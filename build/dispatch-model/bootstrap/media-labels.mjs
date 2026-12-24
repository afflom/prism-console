// A digest that came with an item was shown as "Verified", and an item without
// one got an invented digest. Say "Reported digest", and "Unavailable" when
// there is none. The receipt check before an app is shown is not changed.
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {marker,labels,compiled,labelled} from '../verifier/browsing.mjs';
import {changer} from './handoff-review.mjs';
export function installMediaLabels(source,lib,host){
 const {browsing}=source.runtime,digest=()=>host.blake3Hex(Buffer.from(canonical(browsing)));
 assert.ok(lib.drivers.controller.includes(marker));
 assert.equal(digest(),compiled);
 changer(source,lib,host)('compiler.controller',output=>{
  const equal=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-4).$equal;
  assert.equal(equal[1],compiled);equal[1]=labelled.compiled;
 });
 // The compiler that knows the new texts is built first.
 return ()=>{
  for(const [path,before,after] of labels){
   const keys=path.split('.'),last=keys.pop(),at=keys.reduce((o,k)=>o[k],browsing);
   assert.equal(at[last],before);at[last]=after;
  }
  assert.equal(digest(),labelled.compiled);
 };
}
