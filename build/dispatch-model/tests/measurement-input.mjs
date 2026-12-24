// Offline inputs only. No caller-supplied subject or release verdict is trusted.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {assembleComponent} from '../verifier/component.mjs';
import {compareAttachment} from '../verifier/evidence-binding.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

export function measuredPair(args){
 assert.equal(args.length,5,'Expected pending file, measurement, final file and two SHA-256 pins');
 const [source,measurement,distribution,before,pin]=args;
 for(const id of [before,pin])assert.match(id,/^[0-9a-f]{64}$/);
 const pending=readFileSync(source),raw=readFileSync(distribution);
 assert.equal(sha(pending),before,'Unexpected pending image');
 assert.equal(sha(raw),pin,'Unexpected measured distribution');
 const report=JSON.parse(readFileSync(measurement));
 assert.equal(report.releaseReady,false,'Expected a measurement only');
 assert.equal(report.reviewedChild,before,'Measurement belongs to another image');
 assert.equal(report.withBothBodies,raw.length,'Unexpected attachment length');
 const bundle=JSON.parse(pending);
 const model=name=>JSON.parse(bundle.assets['/artifacts/'+name+'.json'].bodyText);
 const component=assembleComponent(model('prism-runtime-library').kernel,
   model('prism-workspace-source'),Buffer.from(bundle.wasmBase64,'base64'));
 const {reviewed,materialized}=compareAttachment(pending.toString(),raw.toString(),component,report.anchor);
 assert.equal(materialized.reviewSubjectBlake3,report.subjectAfter,'Changed materialized subject');
 assert.equal(reviewed.reviewSubject.version,'1.52.0');
 return {raw,pin,reviewSubjectBlake3:reviewed.reviewSubjectBlake3};
}
