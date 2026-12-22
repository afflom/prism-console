import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
// Count-only records never become per-case observations, even when a
// corresponding definition can be recovered from the published source.
const archive=JSON.parse(read('../work/live_mcp-snapshot.json')).admissionController.qualification;
const hosted=JSON.parse(read('../../../docs/evidence/testnet-hosted-v151.json'));
const rust=read('../work/uor_admission_v2.v1510.rs');
const published=[...rust.matchAll(/\/\/ Defect (\d+) \((.*)\)/g)].map(([,n,label])=>({id:'D-'+n,label}));
assert.deepEqual(archive,{qualified:true,plantedDefectsTested:29,plantedDefectsCaught:29});
assert.equal(hosted.specVersion,'1.51.0');
assert.equal(hosted.admissionKernelVersion,'7.8.0');
assert.equal(hosted.plantedDefectsCaught,44);
assert.equal(hosted.plantedDefectsTotal,44);
assert.equal(published.length,44);

export {archive,hosted};
export function historicalReconciliation(suite){
 assert.equal(suite.ids.length,52);
 assert.deepEqual(published,suite.ids.slice(0,44).map((id,i)=>({id,label:suite.labels[i]})));
 return {
   archive:{tested:archive.plantedDefectsTested,revision:null,observedIds:null},
   hosted:{tested:hosted.plantedDefectsTotal,sourceSha256:createHash('sha256').update(rust).digest('hex'),
     definedIds:published.map(r=>r.id),revision:null,observedIds:null},
   countDifference:hosted.plantedDefectsTotal-archive.plantedDefectsTested,
   addedIn44:null,addedIn52:suite.ids.slice(published.length)
 };
}
