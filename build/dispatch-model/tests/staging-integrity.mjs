import {reviewPins} from './measurement-images.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {inspectStaging} from '../verifier/staging.mjs';
const measurement=process.argv.includes('--measurement');
const scope=measurement?await import('./measurement-inputs.mjs'):null;
function read(path){
 const name=measurement?(path==='bundle'?scope.image:(scope.scoped?scope.image:'measurement')+'-probes/'+path):path;
 return JSON.parse(fs.readFileSync('build/'+name+'.json'));
}
export function challengeStaging(){
 const bundle=read('bundle'),record=read('stage-report'),witness=read('stage-envelope');
 if(measurement)assert.equal(record.bundleSha256,scope.reviewedChild);
 const result=inspectStaging(bundle,record,witness);
 assert.equal(result.assets,40);
 const declared=[reviewPins['declared-runtime'],reviewPins['declared-successor']].includes(record.bundleSha256);
 assert.equal(result.refused,declared?0:1);
 const accepted=record.files.flatMap(f=>f.parts).filter(x=>x.posted);
 assert.equal(accepted.length,result.written);
 assert.ok(accepted.length>result.assets);
 const corrupt=s=>(s[0]==='0'?'1':'0')+s.slice(1);
 const alternate=record.files.findIndex((f,i)=>i>0&&f.parts.length>1);
 assert.ok(alternate>0);
 const truncated=structuredClone(record);
 truncated.files[alternate].parts.pop();
 assert.throws(()=>inspectStaging(bundle,truncated,witness),/Incomplete asset/);
 const tests={
   'other bundle':s=>s.bundleSha256=corrupt(s.bundleSha256),
   'other kernel':s=>s.kernel=corrupt(s.kernel),
   'missing asset':s=>s.files.pop(),
   'path substitution':s=>s.files[1].path=s.files[0].path,
   'missing slice':s=>s.files[0].parts.pop(),
   'repeated slice':s=>s.files[0].parts.push(s.files[0].parts[0]),
   'reordered slices':s=>s.files[0].parts.reverse(),
   'changed boundary':s=>{s.files[0].parts[1].length--;s.files[0].parts[2].length++},
   'second asset signature':s=>s.files[alternate].parts[1].signature=accepted[0].signature,
   'late envelope':s=>s.files.at(-1).parts.at(-1).posted=accepted[0].posted,
   'late signature':s=>s.files.at(-1).parts.at(-1).signature=accepted[1].signature,
   'unrecorded write':s=>s.writes++,
   ...declared?{
     'invented refusal':s=>s.failures.push([s.files[0].path,0,'UNEXPECTED_REFUSAL']),
     'posted chunk marked refused':s=>s.files[0].parts[0].refusal='UNEXPECTED_REFUSAL'
   }:{
   'missing refusal':s=>s.failures.pop(),
   'rejected chunk counted as written':s=>s.files.flatMap(x=>x.parts).find(r=>r.refusal).posted=accepted[0].posted,
   },
   'operator substitution':(_,w)=>w.operatorPublicKey=corrupt(w.operatorPublicKey),
   'changed first envelope':(_,w)=>w.envelope.payload=corrupt(w.envelope.payload)
 };
 for(const [name,mutate] of Object.entries(tests)){
   const [s,w]=structuredClone([record,witness]);
   mutate(s,w);
   assert.throws(()=>inspectStaging(bundle,s,w),{name:'AssertionError'},name);
 }
 return {...result,mutations:Object.keys(tests).length};
}
console.log('Staging signature review',JSON.stringify(challengeStaging()));
