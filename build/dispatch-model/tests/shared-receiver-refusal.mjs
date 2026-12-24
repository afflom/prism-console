// Archived receiver with a disposable signer. Check the exact measured
// pair, including the older incomplete-inventory regression case.
import {reviewPins} from './measurement-images.mjs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {assembleComponent} from '../verifier/component.mjs';
import {compareAttachment} from '../verifier/evidence-binding.mjs';

assert.equal(process.argv.length,5,'Expected bridge directory, stable-release directory and review image');
const [bridge,stable,image]=process.argv.slice(2).map(p=>resolve(p));
const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync(image,'utf8');
const declared=sha(raw)===reviewPins['declared-runtime'];
const name=declared?'declared-runtime':'shared-enrollment';
if(!declared)assert.equal(sha(raw),'5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2');
const dir=resolve(import.meta.dirname,'../../../docs/evidence');
const measure=JSON.parse(readFileSync(join(dir,name+'-measurement.json')));
assert.equal(measure.reviewedChild,sha(raw));
assert.equal(measure.releaseReady,false);
assert.deepEqual(measure.admission.evaluations.filter(r=>!r.admissible).map(r=>r.rank),declared?[]:[30,32]);
const candidate=JSON.parse(raw);
const asset=name=>JSON.parse(candidate.assets['/artifacts/'+name+'.json'].bodyText);
const component=assembleComponent(asset('prism-runtime-library').kernel,asset('prism-workspace-source'),
 Buffer.from(candidate.wasmBase64,'base64'));
for(const name of ['standards-conformance-witness','capability-conformance-transcript']){
 const key='/artifacts/'+name+'.json';
 const body=readFileSync(join(dir,declared?'declared-runtime':'shared-enrollment',name+'.json'),'utf8');
 assert.equal(sha(body),measure.anchor.documents[key]);
 candidate.assets[key].bodyText=body;
}
const transcript=asset('capability-conformance-transcript');
assert.equal(transcript.allChecksPassed,declared);
assert.deepEqual(transcript.capabilityChecks.filter(c=>!c.positivePassed||!c.negativePassed).map(c=>c.id),declared?[]:['runtime.accepted']);
const paired=JSON.stringify(candidate),pin=sha(paired);
assert.equal(pin,declared?'497f1c9781a7f66a7b566245407a5fc517b415abafa6fa5fd2dfe070720a20fb':'435083fc461ff70f08fbae2e5c2bd7e59784c86f2456573a02d33e9705674e8b');
assert.equal(Buffer.byteLength(paired),measure.withBothBodies);
const {materialized}=compareAttachment(raw,paired,component,measure.anchor);
assert.equal(materialized.reviewSubjectBlake3,measure.subjectAfter);

const work=mkdtempSync(join(tmpdir(),'prism-archived-receiver-'));
try{
 mkdirSync(join(work,'build'));
 mkdirSync(join(work,'work'));
 const browser='work/live_manager-app.js';
 copyFileSync(join(stable,browser),join(work,browser));
 const file=join(work,'measured.json');
 writeFileSync(file,paired,{flag:'wx',mode:0o600});
 const child=spawnSync(process.execPath,[join(stable,'tests/parent-readback.mjs'),bridge,'--selected',file,pin,...declared?['--require-complete']:[]],
  {cwd:work,encoding:'utf8'});
 if(child.error)throw child.error;
 assert.equal(child.status,declared?0:1,child.stderr.slice(-500)||'Unexpected readback status');
 const line=child.stdout.trimEnd().split('\n').at(-1);
 assert.ok(line.startsWith('{"report":'),child.stderr.slice(-500)||'Missing readback report');
 const {report,result}=JSON.parse(line);
 const path='/artifacts/runtime-capabilities.json';
 assert.equal(report.bundleSha256,pin);
 assert.equal(report.assemblyVersion,'1.52.0');
 assert.equal(report.graphqlVersion,'1.51.0');
 assert.equal(report.queueUnchanged,true);
 assert.equal(report.submitted,false);
 if(declared){
   assert.deepEqual([report.attempts,report.verifiedPosts,report.bundleParts],[395,395,218]);
   assert.deepEqual(report.refused,[]);
   assert.equal(result.verified,395);
   assert.deepEqual(result.missing,[]);
   assert.equal(result.acceptedRowsSha256,'26d2c241ae3fdb7f9d5a3395d39043d49b41e9bf6b5a590930dc7e93ffe36917');
   assert.equal(result.inventorySha256,result.acceptedRowsSha256);
 }else{
   assert.deepEqual([report.attempts,report.verifiedPosts,report.bundleParts],[392,391,216]);
   assert.deepEqual(report.refused,[{path,index:0,code:'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN'}]);
   assert.equal(result.verified,391);
   assert.deepEqual(result.missing,[{position:100,path}]);
   assert.equal(result.acceptedRowsSha256,'17839d5b8b3b5a1a73b532a279a24469b701dc0d4db9a5bb94a5f1beb9f3b403');
   assert.equal(result.inventorySha256,null);
 }
 console.log(JSON.stringify({report,result,releaseReady:false}));
}finally{
 rmSync(work,{recursive:true,force:true});
}
