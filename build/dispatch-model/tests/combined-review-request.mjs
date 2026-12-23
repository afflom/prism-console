// Recompute a reserved-origin request using the #35 recovery archive.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {canonical} from '../verifier/canonical.mjs';
import {modeledRequest} from '../verifier/publisher-installation.mjs';
import {combinedModel} from '../bootstrap/combined-model.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const path='tests/combined-review-origin.json',bytes=readFileSync(path);
const modelSha256='ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04';
const imageSha256='a05a62a710f8338e9d42bd22c498307e9e6d6ddd1ec62e81c4b3211cd1ebd782';
const bound='build/combined-review-bound.json';
const originOnly='9de8dd4a1074086adce748fe0f4b7c2017fb6ddb29c489889a90dc61fb8d9aa2';
const model=combinedModel(path,modelSha256);
assert.equal(sha(readFileSync(bound)),originOnly);
const image=readFileSync('build/publisher-combined-review.json');
const request=modeledRequest(image,bytes,{modelSha256,imageSha256});
const archived=readFileSync('../../docs/evidence/combined-review-request.json');
assert.equal(sha(archived),'622f5bfe5508779d24f55628a5f58e61b1413b125e26837d61788f685172d1a1');
assert.equal(canonical(request),archived.toString());
assert.equal(request.unsigned,true);
assert.equal(request.changeStable,false);
assert.equal(request.scope,'isolated-testnet');
assert.equal(request.partCount,211);
assert.equal(request.authorization.origin,model.origin);
assert.deepEqual(request.openid,model.openid);
const ui=JSON.parse(JSON.parse(image).assets['/artifacts/console-ui-model.json'].bodyText);
const row=ui.userJourneys.find(j=>j.id==='J-23-mcp-oauth-cimd-compliance');
assert.deepEqual(row.probe.checks[0],['clientId','equals',model.client.client_id]);
const old='tests/replay-bound-origin.json';
const noIssuer='tests/review-origin.json';
assert.throws(()=>combinedModel(noIssuer,sha(readFileSync(noIssuer))),/Expected bound OpenID issuer/);
assert.throws(()=>combinedModel(path,originOnly),/Unreviewed Testnet model/);
for(const [m,p,d,why] of [[path,modelSha256,imageSha256,/strictly equal/],
 [old,sha(readFileSync(old)),originOnly,/deep-equal/]]){
 const result=spawnSync(process.execPath,['bootstrap/testnet-ledger.mjs','--combined-browser-bound',
  bound,'--model',m,p,d,bound],{encoding:'utf8'});
 assert.equal(result.status,1);
 assert.match(result.stderr,why);
}
assert.equal(sha(readFileSync(bound)),originOnly);
console.log('Unsigned review request reproduced, four substitutions refused');
