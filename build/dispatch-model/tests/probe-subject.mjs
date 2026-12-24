// These are the pinned development subjects accepted by the fixture probes.
// A production invocation uses its own fixed policy and never a provided hash.
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const subjects=['migration','measurement','workspace','factor','replay','standards-records','testnet-receipts'].filter(key=>process.argv.includes('--'+key));
assert.ok(subjects.length<=1,'Conflicting probe subjects');
export const development=subjects.length===1;
// The release suite supplies the complete registry when installed. The
// standalone browser suite knows only its two original development images.
const profile=subjects[0]==='measurement'&&!existsSync(new URL('./measurement-inputs.mjs',import.meta.url))
  ?'browser-measurement':subjects[0];
const input=profile==='workspace'?JSON.parse(readFileSync('build/workspace-review.json')):development?await import('./'+profile+'-inputs.mjs'):null;
const policy=development?null:JSON.parse(readFileSync('verifier/policy.json'));
export const expectedBundle=development?input.reviewedChild:policy.seedSha256;
export const expectedSource=development?input.reviewedSource:policy.source;
