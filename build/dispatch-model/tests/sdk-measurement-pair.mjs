// Materialize only the two independently measured document bodies for this SDK build.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {assembleComponent} from '../verifier/component.mjs';
import {compareAttachment} from '../verifier/evidence-binding.mjs';
import {reviewPins} from './measurement-images.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
const pairs={
 'consent-successor':['measured-consent-successor','3da4756b4e5a56b33ff849d3e95d9b722c53278bb4024394767ae3b8ee173ae8'],
 'consent-inventory':['measured-consent-inventory','06e32b28b66b4cfe79237ef1bcf6b486771159a2598db49d076a2bcca88ca7ac'],
 'peer-successor':['measured-peer-successor','e0f60257109b1228805361d0ad3a8f665b45ae1a5edfaf36fb83cc20c1a82fae'],
 'peer-inventory':['measured-peer-inventory','9f5b820cff07097bf2d9c7cc4a837716daaebf32b46ea2f031c83370f51cc782'],
 'inventory-browser':['measured-inventory-browser','2a16d462dd7c1e0738f081516f68e9d0101f50c9d60407752078fa541e96526e'],
 'compact-successor':['measured-compact-successor','ce7fcacdb7e45a832418c19b08820582bdfae9b78de6a276bfdce91c2eca3469'],
 'bound-successor':['measured-bound-successor','e285aa5687e0e8bf2db20853b95a7e93b5561198812a3b32b408673f0024c75d'],
 'bound-browser':['measured-bound-browser','0b2b8e72436a4f4c1f07f644f44e3e6252160603e0044c0d4d453fd8513d42a1'],
 'parent-successor':['measured-parent-successor','017d1c0e3e4584d4c0eee65561670a1123a965a3abc1663774e3e101858cc80f'],
 'common-signal':['measured-signal','66784b21f0336dc37e9abe2e8d93a6cb406c8bb961bd5050a2bfc8694a5f4434'],
 'signal-successor':['measured-signal-successor','7408e9235404e4766541108a245f014abe6ad74b4e1ca2c41730f1db45841dae'],
 'declared-successor':['measured-successor','5b1bcc27350618a19c14a0ae49439598f4f4b9989a8742de3be801a0679f2a70'],
 'common-replay':['measured-replay','269039eee0465f186fd760a1c17941febc425f64adc28a93b478ba329695b449'],
 'replay-successor':['measured-replay-successor','f66efd3460b50cdd071d79dcfa97f5fc79a26ab1f4204a41a342dc2e3c0479a2']
};
const image=process.argv[2]??'declared-successor';
assert.ok(Object.hasOwn(pairs,image));
const [output,expected]=pairs[image];
const raw=readFileSync('build/'+image+'.json');
assert.equal(sha(raw),reviewPins[image]);
const bundle=JSON.parse(raw);
const asset=name=>bundle.assets['/artifacts/'+name+'.json'];
const model=name=>JSON.parse(asset(name).bodyText);
const component=assembleComponent(model('prism-runtime-library').kernel,model('prism-workspace-source'),
 Buffer.from(bundle.wasmBase64,'base64'));
const dir='../../docs/evidence/'+image;
const report=JSON.parse(readFileSync(dir+'-measurement.json'));
assert.equal(report.reviewedChild,sha(raw));
assert.equal(report.releaseReady,false);
for(const name of ['standards-conformance-witness','capability-conformance-transcript']){
 const bytes=readFileSync(dir+'/'+name+'.json');
 assert.equal(sha(bytes),report.anchor.documents['/artifacts/'+name+'.json']);
 asset(name).bodyText=bytes.toString();
}
const result=Buffer.from(JSON.stringify(bundle));
const {materialized}=compareAttachment(raw.toString(),result.toString(),component,report.anchor);
assert.equal(materialized.reviewSubjectBlake3,report.subjectAfter);
assert.equal(result.length,report.withBothBodies);
assert.equal(sha(result),expected);
writeFileSync('build/'+output+'.json',result);
console.log(output,sha(result),result.length,'releaseReady=false');
