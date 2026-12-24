import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';

// Replay observations against the sealed UI without using any browser code.
// This detects inconsistent evidence. A consistent report still needs a witness.
export function reviewBrowserProbes(ui,report,inspection){
 const {modelKappa,...source}=ui;
 assert.equal('blake3:'+Buffer.from(blake3(Buffer.from(canonical(source)))).toString('hex'),modelKappa);
 assert.equal(modelKappa,inspection.ui);
 assert.equal(report.modelKappa,inspection.ui);
 assert.equal(report.sourceBlake3,inspection.source);
 assert.equal(report.bundleBlake3,inspection.bundleBlake3);
 const definitions=ui.userJourneys.filter(j=>Object.hasOwn(j,'probe'));
 const expected=[1,2,3,4,5,6,7,8,9,10,11,12,14,15,16,17,18,19,20,21,22,23,25,26,27,28];
 assert.deepEqual(definitions.map(j=>Number(j.id.match(/^J-(\d\d)-/)[1])),expected);
 const rows=report.results.filter(r=>definitions.some(j=>j.id===r.id));
 assert.deepEqual(rows.map(r=>r.id),definitions.map(j=>j.id));
 const facts=new Map();
 let count=0;
 for(const [i,row] of rows.entries()){
  const {id,probe,execution,diagnostic}=definitions[i];
  assert.equal(execution,undefined);assert.equal(diagnostic,undefined);
  assert.deepEqual(Object.keys(probe).sort(),['checks','description','sample']);
  assert.ok(Array.isArray(probe.sample)&&probe.sample.every(x=>typeof x==='string'));
  assert.ok(Array.isArray(probe.checks)&&probe.checks.length);
  assert.ok(Array.isArray(probe.description)&&probe.description.length);
  const values={},rejected=[];
  const measure=name=>{
   assert.match(name,/^[A-Za-z][A-Za-z0-9.-]*$/);
   assert.ok(Object.hasOwn(row.evidence.values,name),id+' missing '+name);
   const value=row.evidence.values[name];
   assert.ok(typeof value==='boolean'||typeof value==='string'||Number.isSafeInteger(value));
   values[name]=value;
   return value;
  };
  for(const clause of probe.checks){
   assert.ok(Array.isArray(clause)&&clause.length===3);
   const [name,op,target]=clause,value=measure(name);
   assert.equal(typeof value,typeof target);
   assert.ok(!name.startsWith('element.')||typeof value==='boolean');
   if(op==='minimum'){
    assert.ok(Number.isSafeInteger(target));
    if(value<target)rejected.push(name);
   }else{
    assert.equal(op,'equals');
    if(value!==target)rejected.push(name);
   }
  }
  let detail='';
  if(rejected.length)detail='Failed '+rejected.join(', ');
  else for(const part of probe.description){
   if(typeof part==='string')detail+=part;
   else {assert.deepEqual(Object.keys(part),['measure']);detail+=String(measure(part.measure));}
  }
  assert.deepEqual(row,{id,pass:rejected.length===0,detail,evidence:{values,rejected}});
  count+=Object.keys(values).length;
  facts.set(expected[i],values);
 }
 // Test fixture expectations independent of the console's minimum thresholds.
 assert.equal(facts.get(2).specVersion,inspection.version);
 assert.equal(facts.get(11).cases,inspection.built.transitionCases);
 assert.equal(facts.get(20).intents,9);
 assert.equal(facts.get(20).purposes,9);
 assert.equal(facts.get(22).caught,4);
 assert.deepEqual([facts.get(22).ranks,facts.get(23).ranks,facts.get(25).rankCount],[42,42,42]);
 assert.deepEqual([facts.get(23).register,facts.get(23).privateRedirect],[410,400]);
 assert.deepEqual([facts.get(26).agents,facts.get(26).pod],[401,401]);
 return {probes:rows.length,measurements:count,passed:rows.filter(r=>r.pass).length};
}
