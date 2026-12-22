// Measure the space for detached documents without inserting historical
// evidence into the candidate. Its own evidence stays pending.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const capacity=8*1024*1024;
const path=n=>'/artifacts/'+n+'.json';
const cost=text=>Buffer.byteLength(JSON.stringify(text));
export function checkEvidenceCapacity(parentBytes,candidateBytes){
 const old=JSON.parse(parentBytes),candidate=JSON.parse(candidateBytes);
 const names=['standards-conformance-witness','capability-conformance-transcript'];
 const headroom=bytes=>capacity-bytes.length;
 const increment=names.reduce((total,name)=>{
   const text=candidate.assets[path(name)].bodyText;
   const doc=JSON.parse(text);
   assert.deepEqual([doc.type,doc.allPassed,doc.kernelSha256],['uor.verification-pending.v1',false,candidate.manifest.sha256]);
   const previous=cost(text);
   const archived=JSON.parse(readFileSync('../../work/live_artifacts__'+name+'.json'));
   return total+cost(JSON.stringify(archived))-previous;
 },0);
 const rows=JSON.parse(candidate.assets[path('standards-catalog')].bodyText).standards;
 // These three catalog fields alone must be serialized for every standard.
 const partialRows=rows.map(r=>({standardId:r.id,validatorIntegrity:r.validatorIntegrity,validatorKind:r.validatorKind}));
 const minimum=cost(JSON.stringify(partialRows))-cost(candidate.assets[path(names[0])].bodyText);
 assert.ok(headroom(parentBytes)<minimum);
 assert.ok(headroom(candidateBytes)>increment);
 const scripts=['/manager-app.js','/artifacts/edge-translator-shim.js'];
 for(const p of scripts)assert.deepEqual(candidate.assets[p],old.assets[p],p);
 return {limit:capacity,beforeBytes:parentBytes.length,afterBytes:candidateBytes.length,
   saved:parentBytes.length-candidateBytes.length,headroom:headroom(candidateBytes),
   standardsMetadataLowerBound:minimum,archivedEvidenceIncrement:increment,
   marginAtArchivedSizes:headroom(candidateBytes)-increment,identicalScripts:scripts};
}
