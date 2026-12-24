// Keep the existing lock and unlock intents. Both use the same model setter.
// Update the display before any subsequent step can yield or throw.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {changer} from './handoff-review.mjs';
import {drawerOrderDigests} from '../verifier/browsing.mjs';
import {driverInstructionLayout} from '../verifier/driver-instructions.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
export function installDisplaySession(source,lib,host){
 const parts=lib.drivers.controller;
 const hits=parts.flatMap((p,i)=>typeof p==='string'&&p.includes('const drawerRequest=')?[i]:[]);
 assert.equal(hits.length,1);
 const [index]=hits,text=parts[index],a=text.indexOf('const drawerRequest='),b=text.indexOf('function mergePersonalPrisms(',a);
 const prior=text.slice(a,b);
 assert.equal(sha(prior),drawerOrderDigests.drawerRequest);
 assert.ok(prior.endsWith('};'));
 const body=prior.slice(0,-2)+',session(locked){if(locked)this.enter();else if(this.signer?.locked){syncPersonalPrismsIntoDrawer().catch(()=>{});void refreshPersonalNamespacePrisms()}}};';
 parts[index]=text.slice(0,a)+body+text.slice(b);
 const driver='compiler.driverModule',fn=lib.kernel.functions.find(f=>f.service===driver);
 assert.deepEqual(fn.layouts,[driverInstructionLayout]);
 changer(source,lib,host)(driver,output=>{
  const writes=output.$let[0][1].$data.stateWrites;
  const setter=writes.find(w=>w.name==='sessionLocked');
  assert.deepEqual(setter.rows,[['reference',null,'state'],['literal',null,'sessionLocked'],['property',[0,1]],['parameter',null,0],['assign',[2,3]]]);
  let found=0;
  (function visit(node){
   if(!node||typeof node!=='object')return;
   if(node.openPersonalAppStage==='openPersonalAppStage'){
    found++;
    node.drawerRequest='drawerRequest';
   }else Object.values(node).forEach(visit);
  })(output);
  assert.equal(found,1);
  setter.rows.push(['reference',null,'drawerRequest'],['literal',null,'session'],['property',[5,6]],
   ['invokeOne',[7,3]],['perform',[8]],['sequence',[4,9]]);
  setter.output=10;
 });
 assert.equal(sha(body),'e6540a2e008ad031f2a1df5c4c8ea44e264b4f046eb9f2eb6edf66893ad250dd');
 assert.deepEqual(fn.layouts,['c026be0fc2c0a287cfb3b9aa18bcbba1d42524095451a559838f35a4e6cf2dc9']);
}
