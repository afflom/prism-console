// Run inside a fresh observer directory, with only the exact unsigned
// bundle and receipt under build/. All credentials are disposable fixtures.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {assembleComponent} from '../../verifier/component.mjs';
import {identify,matchReview} from '../../verifier/subject.mjs';

const raw=readFileSync('build/bundle.json','utf8');
const reviewedChild=createHash('sha256').update(raw).digest('hex');
assert.equal(reviewedChild,'129a57fc65aedf5d3a1180cc8ce11d34a6267feaa4cc1ffeb85b8e65bbe6cc35');
const bundle=JSON.parse(raw);
const file=id=>JSON.parse(bundle.assets['/artifacts/'+id+'.json'].bodyText);
const component=assembleComponent(file('prism-runtime-library').kernel,file('prism-workspace-source'),
 Buffer.from(bundle.wasmBase64,'base64'));
const checked=identify(raw,component);
assert.equal(matchReview(checked,JSON.parse(readFileSync('build/receipt.json'))),
 'blake3:295c1600fea012ceca2c425d0bc9c459dc2c063ac35bde33a55e4babe3f92057');
const reviewedSource=checked.reviewSubject.sourceBlake3;
writeFileSync('build/workspace-review.json',JSON.stringify({...checked,reviewedChild,reviewedSource}),{flag:'wx',mode:0o600});

for(const [input,output,...args] of [
 ['onboarding','passkey-report','--workspace','--passkey','--passkey-only'],
 ['stage-observation','stage-envelope'],
 ['issuer','issuer-report'],
 ['navigation','navigation-report','--workspace']
]){
 const path='build/'+output+'.json';
 assert.ok(!existsSync(path),'Expected a fresh observer directory');
 execFileSync(process.execPath,['tests/'+input+'.mjs',...args],{stdio:'inherit',timeout:180000});
 assert.equal(JSON.parse(readFileSync(path)).bundleSha256,reviewedChild,output);
}
