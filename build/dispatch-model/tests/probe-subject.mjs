// These are the pinned development subjects accepted by the fixture probes.
// A production invocation uses its own fixed policy and never a provided hash.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const subjects=['migration','measurement','workspace','factor','replay','standards-records','testnet-receipts'].filter(key=>process.argv.includes('--'+key));
assert.ok(subjects.length<=1,'Conflicting probe subjects');
export const development=subjects.length===1;
const input=subjects[0]==='workspace'?JSON.parse(readFileSync('build/workspace-review.json')):development?await import('./'+subjects[0]+'-inputs.mjs'):null;
const policy=development?null:JSON.parse(readFileSync('verifier/policy.json'));
export const expectedBundle=development?input.reviewedChild:policy.seedSha256;
export const expectedSource=development?input.reviewedSource:policy.source;
