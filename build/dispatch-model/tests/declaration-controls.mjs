import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {sharedExchangeImage} from '../verifier/proposal-decisions.mjs';
import {checkUnsupported,checkUnchanged,prepareDeclaration} from './prepare-declaration.mjs';

const file='build/shared-exchange.json';
const bytes=readFileSync(file);
assert.equal(createHash('sha256').update(bytes).digest('hex'),sharedExchangeImage);
const bundle=JSON.parse(bytes);
const input=['--successor='+file,'--image-pin='+sharedExchangeImage];
for(const [args,error] of [
 [[],/Preparation requires a pinned successor/],
 [[...input,'--require-acceptance'],/Preparation cannot attest acceptance/],
 [input,/Unresolved runtime inventory/]
]){
 const p=spawnSync(process.execPath,['tests/runtime-admission.mjs','--prepare-declaration',...args],{encoding:'utf8'});
 assert.equal(p.status,1);
 assert.match(p.stderr,error);
}
await assert.rejects(prepareDeclaration(bundle,{}),/Unreviewed application callbacks/);
console.log('Four preparation controls refused');
await checkUnchanged(bundle);
console.log('Both engines reproduced the unchanged declaration');
await checkUnsupported(bundle);
console.log('Both engines matched the declaration projections and review refused the unsupported image');
