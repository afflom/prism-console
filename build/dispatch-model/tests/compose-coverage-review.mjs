import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {inspectComposition} from '../verifier/check.mjs';
import {composeSeed} from '../verifier/compose.mjs';
const edits=[
 ['Length','size','file.path'],['Named','larger','Length','number.one'],
 ['Media','same','file.media','file.path'],['TypePrefix','starts','file.path','file.media'],
 ['LooksLikeMedia','either','Media','TypePrefix'],['Distinct','invert','LooksLikeMedia'],
 ['PathValid','both','Named','Distinct'],['HasParts','minimum','file.parts','number.one'],
 ['AtStart','equal','part.index','number.zero'],['Later','larger','part.index','number.zero'],
 ['KnownPosition','either','AtStart','Later'],['Allowed','both','PathValid','HasParts']
].map(([name,operator,...inputs],n)=>({op:'defineProjection',control:'compose',value:{name,operator,inputs,mode:n<10?'derive':'require'}}));
const prior=readFileSync('build/factor-seed.json','utf8'),seed=readFileSync('build/compose-seed.json','utf8');
const raw=readFileSync(0,'utf8');
const review=intent=>inspectComposition(prior,seed,raw,intent);
const report=review({base:composeSeed,edits});
assert.ok(report.built.byteIdentical&&report.built.functions===836&&report.assets===42&&!report.releaseReady);
for(const change of [x=>x.base='stale',x=>x.edits.at(-1).value.mode='derive',x=>x.edits[1].value.inputs[1]='number.zero',
 x=>x.edits.at(-1).value.inputs[1]='Allowed',x=>x.edits[0].layouts=[]]){
 const other={base:composeSeed,edits:structuredClone(edits)};
 change(other);assert.throws(()=>review(other));
}
writeFileSync('build/compose-coverage.json',JSON.stringify({bundle:report.bundleSha256,subject:report.reviewSubjectBlake3,bytes:Buffer.byteLength(raw),
 functions:report.built.functions,assets:report.assets,operators:new Set(edits.map(e=>e.value.operator)).size,definitions:edits.length,releaseReady:false},null,2)+'\n');
process.stdout.write(raw);
