// Compare the actual browser reports. The controls must affect J-28 alone.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const [file,normal,stale,missing]=process.argv.slice(2);
assert.equal(process.argv.length,6);
const bytes=readFileSync(file),image=createHash('sha256').update(bytes).digest('hex');
const model=JSON.parse(JSON.parse(bytes).assets['/artifacts/console-ui-model.json'].bodyText);
const ids=model.userJourneys.filter(j=>j.probe).map(j=>j.id);
assert.equal(ids.length,26);
const index=ids.findIndex(id=>id.startsWith('J-28-'));
assert.ok(index>=0);
const read=(path,control)=>{
 const result=JSON.parse(readFileSync(path));
 assert.equal(result.image,image);
 assert.equal(result.control,control);
 assert.deepEqual(result.results.map(row=>row.id),ids);
 assert.ok(result.browser);
 return result;
};
const base=read(normal),probe=base.results[index];
assert.equal(probe.pass,true);
assert.equal(probe.evidence.values.clean,true);
assert.deepEqual(probe.evidence.rejected,[]);
for(const [path,control] of [[stale,'--stale-summary'],[missing,'--missing-summary']]){
 const run=read(path,control);
 assert.equal(run.browser,base.browser);
 const expected=structuredClone(base.results);
 const row=expected[index];
 row.pass=false;
 row.detail='Failed clean';
 row.evidence.values.clean=false;
 row.evidence.rejected=['clean'];
 assert.deepEqual(run.results,expected,control);
}
console.log({image,browser:base.browser,summaryControls:2,otherFailures:base.results.filter(r=>!r.pass).map(r=>r.id)});
