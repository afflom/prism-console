// Run independent parts with fresh worker processes and disjoint request IDs.
// Start each part once, then join only after all parts have completed.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {join,review,negatives,summarize} from '../verifier/machine-journeys.mjs';
import {input,reviewedChild,output} from './migration-inputs.mjs';

assert.equal(input,'build/combined-handoff.json');
const bytes=readFileSync(input),policy=JSON.parse(readFileSync('verifier/policy.json'));
assert.equal(createHash('sha256').update(bytes).digest('hex'),reviewedChild);
const groups={
 native:['--engine','native','--mcp-only'],
 revisions:['--engine','portable','--mcp-only','--only','MJ-09'],
 reads:['--engine','portable','--mcp-only','--only',policy.machine.filter(id=>!['MJ-09','MJ-38','MJ-43','MJ-44','MJ-45','MJ-46','MJ-47','MJ-49'].includes(id)).join(',')],
 heavy:['--engine','portable','--mcp-only','--only','MJ-43,MJ-44,MJ-45,MJ-46,MJ-47,MJ-49','--sweep'],
 shared:['--only','MJ-38','--shared']
};
const task=process.argv[2],names=Object.keys(groups);
const root=output+'/machine';
mkdirSync(root,{recursive:true,mode:0o700});
if(task==='init'){
 writeFileSync(root+'/run',randomBytes(8).toString('hex'),{flag:'wx'});
}else{
 const run=readFileSync(root+'/run','utf8');
 if(task==='review'){
  const parts=names.map(n=>JSON.parse(readFileSync(root+'/'+n+'.json')));
  assert.ok(parts.every(p=>p.runId===run));
  const record=join(parts);
  const verdict=review(record,bytes,policy);
  const refused=negatives(record,bytes,policy);
  const report=summarize(record,verdict,refused);
  assert.match(report.scope,/in-memory ledger fixture/);
  report.environment={ledger:'fixture'};
  writeFileSync(output+'/machines.json',JSON.stringify(report,null,1)+'\n');
  console.log(report.totals,refused.length,'refusals');
 }else{
  assert.ok(names.includes(task));
  const part=task+'-'+run;
  execFileSync(process.execPath,['--max-old-space-size=1900','tests/machine-journeys.mjs','--bundle',input,
   '--part',part,'--base',String(100000*(1+names.indexOf(task))),'--run',run,...groups[task]],{stdio:'inherit'});
  renameSync('build/machine-journeys/'+part+'.json',root+'/'+task+'.json');
 }
}
