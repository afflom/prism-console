// Materialize only the two independently measured document bodies for this SDK build.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {assembleComponent} from '../verifier/component.mjs';
import {compareAttachment} from '../verifier/evidence-binding.mjs';
import {reviewPins} from './measurement-images.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
const raw=readFileSync('build/declared-successor.json');
assert.equal(sha(raw),reviewPins['declared-successor']);
const bundle=JSON.parse(raw);
const asset=name=>bundle.assets['/artifacts/'+name+'.json'];
const model=name=>JSON.parse(asset(name).bodyText);
const component=assembleComponent(model('prism-runtime-library').kernel,model('prism-workspace-source'),
 Buffer.from(bundle.wasmBase64,'base64'));
const dir='../../docs/evidence/declared-successor';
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
assert.equal(sha(result),'5b1bcc27350618a19c14a0ae49439598f4f4b9989a8742de3be801a0679f2a70');
writeFileSync('build/measured-successor.json',result);
console.log('Measured SDK successor',sha(result),result.length,'releaseReady=false');
