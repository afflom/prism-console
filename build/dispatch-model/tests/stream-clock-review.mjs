import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {releaseModelPart} from '../verifier/release-selection.mjs';
import {sourcePath} from './runtime.mjs';
const read=(name,sha)=>{
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),sha);
 const bundle=JSON.parse(raw);
 const {runtime}=JSON.parse(bundle.assets[sourcePath].bodyText);
 const part=releaseModelPart(runtime);
 assert.equal(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText.split(part).length,2);
 return runtime;
};
const fixed=read('edge-calls','378ec355e89e3c733bc616e11cfff44bc0ecbb9e707fb81eee28e28298673408');
const clock=read('stream-clock','cda5d6502ac2e4980410fe7c82489dbbd8a53d6d08344bcb6f11d575136aa99f');
const child='53776559989b34b311d84911c845de60be522cf9211671ecf8da8c0991630ccf';
for(const engine of ['native','portable']){
 const edited=read('stream-clock-'+engine,child);
 assert.deepEqual(edited.edgeCalls,{...clock.edgeCalls,streamKeepaliveMs:20000});
 assert.deepEqual(edited.releaseSelection,clock.releaseSelection);
 assert.deepEqual(edited.services,clock.services);
}
const alter=(source,change)=>{
 const changed=structuredClone(source);
 change(changed);
 assert.throws(()=>releaseModelPart(changed),assert.AssertionError);
};
alter(fixed,r=>r.edgeCalls.streamKeepaliveMs=20000);
for(const bad of [14999,30001,15000.5,'20000',null,false])alter(clock,r=>r.edgeCalls.streamKeepaliveMs=bad);
for(const role of Object.keys(clock.edgeCalls.exports))alter(clock,r=>r.edgeCalls.exports[role]='edge_step');
alter(clock,r=>r.services['compiler.edgeHost'].output.checks.at(-1).unless=true);
alter(clock,r=>r.services['compiler.edgeHost'].output.value.at(-1).$join.splice(-3,2));
for(const ms of [15000,20000,30000])for(const seconds of [60,120,300]){
 const copy=structuredClone(clock);
 copy.edgeCalls.streamKeepaliveMs=ms;
 copy.releaseSelection.refreshSeconds=seconds;
 assert.equal(releaseModelPart(copy),';const releaseModel='+JSON.stringify(copy.releaseSelection)+';const edgeCalls='+JSON.stringify(copy.edgeCalls));
}
console.log('Two identical edited children, nine independent settings and 13 refusals');
