// Path and CLI controls. Optionally check the exact retained file set
// after the worker has exited. Hosted acceptance is a separate review.
import assert from 'node:assert/strict';
import {chmodSync,lstatSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {assertRedacted,sha} from '../verifier/browser-capture.mjs';
import {demandOptions,reviewDirectory} from './provider-demand-options.mjs';

import {loopback} from "./provider-loopback.mjs";
import {signingBrowser,enrollmentBrowser,providerImages,providerSelection} from "../verifier/combined-origin.mjs";
for(const [origin,pin] of [["https://bridge.test",enrollmentBrowser.projected],["https://bridge.test",signingBrowser.projected],["https://review.test",undefined],["https://review.test","0".repeat(64)],["https://other.test",signingBrowser.projected]]){
 assert.throws(()=>loopback(origin,443,"missing.pem",pin),assert.AssertionError);
}
assert.equal(new Set(providerImages.map(p=>p.candidate)).size,providerImages.length);
assert.equal(new Set(providerImages.map(p=>p.projected)).size,providerImages.length);
for(const {candidate,projected,projectionPath} of providerImages){
 assert.match(projectionPath,/^build\/[a-z0-9-]+\.json$/);
 assert.notEqual(candidate,projected);
 assert.equal(providerSelection(['--candidate',candidate]).projected,projected);
 assert.throws(()=>providerSelection(['--candidate',projected]),/Unknown provider candidate/);
 assert.throws(()=>loopback('https://review.test',443,'missing.pem',candidate),assert.AssertionError);
 assert.throws(()=>loopback('https://bridge.test',443,'missing.pem',projected),assert.AssertionError);
}
const base=mkdtempSync(join(tmpdir(),'j30-output-'));
try{
 const checkout=join(base,'checkout'),worker=join(base,'worker'),out=join(worker,'export');
 const chosen=join(base,'chosen'),flag='--j30-evidence';
 for(const dir of [checkout,worker,out])mkdirSync(dir,{mode:0o700});
 for(const args of [['--smoke'],['--smoke','client'],['--serve','client']]){
  const defaults=demandOptions(args);
  assert.equal(reviewDirectory(defaults.evidence,out,checkout),join(out,'review'));
  assert.deepEqual(demandOptions([...args,flag,chosen]),{...defaults,evidence:chosen});
 }
 for(const args of [['--serve'],['--serve',flag,chosen],['--smoke',flag],['--smoke',flag,'relative'],
   ['--smoke',flag,chosen,flag,chosen],['--smoke','--unknown',chosen]])assert.throws(()=>demandOptions(args));
 const select=dir=>reviewDirectory(dir,out,checkout);
 assert.equal(select(chosen),chosen);
 assert.equal(lstatSync(chosen).mode&0o777,0o700);
 const link=join(base,'link'),alias=join(base,'alias');
 symlinkSync(chosen,link);symlinkSync(checkout,alias);
 for(const bad of [base,worker,out,join(worker,'sibling'),checkout,join(checkout,'nested'),link,
   join(alias,'nested'),'relative'])assert.throws(()=>select(bad));
 assert.deepEqual(readdirSync(checkout),[]);
 chmodSync(chosen,0o755);
 assert.throws(()=>select(chosen));
 assert.equal(lstatSync(chosen).mode&0o777,0o755);
 chmodSync(chosen,0o700);
 assert.equal(select(chosen),chosen);
 writeFileSync(join(chosen,'review.json'),'existing');
 assert.throws(()=>select(chosen));
 assert.equal(readFileSync(join(chosen,'review.json'),'utf8'),'existing');
 console.log('Ephemeral default, private output, CLI and directory refusals passed');
}finally{rmSync(base,{recursive:true,force:true})}

if(process.argv.length>2){
 const [dir,pin,...extra]=process.argv.slice(2);
 assert.equal(extra.length,0);
 assert.match(pin,/^[a-f0-9]{64}$/);
 assert.equal(lstatSync(dir).mode&0o777,0o700);
 const files=new Set(readdirSync(dir));
 const id='J-30-guided-onboarding-account-creation';
 function load(hash,name=hash+'.json'){
  assert.match(hash,/^[a-f0-9]{64}$/);
  assert.ok(files.delete(name),'Missing or reused private record');
  const path=join(dir,name),stat=lstatSync(path);
  assert.ok(stat.isFile()&&(stat.mode&0o777)===0o600);
  const bytes=readFileSync(path);
  assert.ok(sha(bytes)===hash,'Private record digest mismatch');
  assertRedacted(bytes.toString(),[dir]);
  return JSON.parse(bytes);
 }
 const index=load(pin,'review.json');
 assert.equal(index.rows.length,1);
 const [row]=index.rows;
 assert.equal(row.id,id);
 const record=load(row.receipt);
 assert.equal(record.id,id);
 for(const part of [record.session,record.readback]){
  assert.equal(part.passed,true);
  assert.equal(load(part.trace).id,id);
 }
 assert.equal(record.steps.length,6);
 for(const step of record.steps){
  const trace=load(step.trace);
  assert.equal(trace.id,id);
  assert.equal(load(trace.evidence).control,step.control);
 }
 assert.equal(files.size,0,'Unexpected file in private capture');
 console.log('J-30 review pin and all 16 private records checked');
}
