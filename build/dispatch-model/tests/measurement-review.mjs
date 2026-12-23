import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const hash=x=>createHash('sha256').update(x).digest('hex');
const read=name=>JSON.parse(readFileSync('build/'+name+'.json'));
const before=read('measurement-parent'),after=read(process.argv[3]??'measurement-child');
assert.equal(before.image,'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc');
const raw=readFileSync(process.argv[2]??'build/measurements.json');
assert.equal(after.image,hash(raw));
assert.equal(after.browser,before.browser);
assert.deepEqual(after.results,before.results);
const doc=JSON.parse(raw);
const model=JSON.parse(doc.assets['/artifacts/console-ui-model.json'].bodyText);
const journeys=model.userJourneys.filter(j=>j.probe);
assert.equal(journeys.length,26);
assert.deepEqual(after.results.map(r=>r.id),journeys.map(j=>j.id));
assert.ok(after.results.every(r=>r.evidence?.values));
const names=new Set(journeys.flatMap(j=>j.probe.sample));
assert.equal(names.size,21);
assert.deepEqual(new Set(Object.keys(model.browserMeasurements)),names);
assert.deepEqual(model.browserMeasurements,JSON.parse(readFileSync('models/browser-measurements.json')));
// Only evaluate code from the exact reviewed distributions. Replay the
// emitted reader, including its compacted local bindings.
assert.ok([
 '9be5f4e2f9d6a18726a7908887a902a3e613a2209e8e32c57a38011675f5e5ec',
 'bc88f9d9a9864acb38b17f4965fa78efde705745b2beae1f5234c16c4a93ad18',
 'fe8d04ec7eafbc39189e390a46f4011831a6631c3149b2797d229544a2a55600',
 'abd7828671df63815f47d2475cbca22732cd81716b5d6edccec6667a3d60e956',
 'b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547'
].includes(after.image),'Unknown emitted reader');
const code=doc.assets['/manager-app.js'].bodyText;
const start=code.indexOf('function browserSamples('),end=code.indexOf('async function runInPrismTestnet(');
assert.ok(start>=0&&end>start);
const sample=code.slice(start,end);
const {browserSamples,evaluateBrowserProbe}=runInNewContext(sample+';({browserSamples,evaluateBrowserProbe})',
 {state:{installedPrisms:Array(8)}});
for(const [index,row] of after.results.entries()){
 const journey=journeys[index],seen=row.evidence.values;
 const replay=values=>evaluateBrowserProbe(journey,values,id=>values['element.'+id]);
 assert.deepEqual(JSON.parse(JSON.stringify(replay(seen))),row);
 const [name]=journey.probe.checks[0];
 const altered={...seen};
 delete altered[name];
 if(name.startsWith('element.'))assert.equal(replay(altered).pass,false);
 else assert.throws(()=>replay(altered),/Missing measurement/);
}
const drawer=journeys.find(j=>j.probe.sample.includes('drawer'));
const observe=async projection=>browserSamples({browserMeasurements:{drawer:projection}},{}).drawer();
const chosen=model.browserMeasurements.drawer;
const values=await observe(chosen);
const evaluate=j=>evaluateBrowserProbe(j,values,()=>true);
assert.equal(evaluate(drawer).pass,true);
const stricter=structuredClone(drawer);
stricter.probe.checks.find(c=>c[0]==='installed')[2]=9;
assert.equal(evaluate(stricter).pass,false);
assert.equal(evaluate(stricter).evidence.values.installed,8);
for(const missing of ['missing','constructor','__proto__'])await assert.rejects(observe([missing,chosen[1]]),/Unknown measurement source/);
await assert.rejects(observe(['installed',{installed:['execute','length']}]),/Unknown projection/);
assert.throws(()=>evaluateBrowserProbe(drawer,{},()=>true),/Missing measurement/);
const result={browser:after.browser,parent:before.image,child:after.image,bytes:raw.length,
 sources:names.size,matching:journeys.length,evidenceSha256:hash(JSON.stringify(after.results)),
 failures:after.results.filter(r=>!r.pass).map(r=>r.id),negativeChecks:6};
console.log(result);
writeFileSync(process.argv[4]??'build/measurement-comparison.json',JSON.stringify(result,null,2)+'\n');
