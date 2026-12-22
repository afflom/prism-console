// Fresh execution of the independent profiles for the exact sealed candidate.
// Neither acceptance nor the release decision can be inferred from this alone.
import {observeStandards} from '../verifier/standards.mjs';
import {check} from '../verifier/check.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const raw=fs.readFileSync('build/bundle.json','utf8');
const inspected=check(raw);
const replay=await observeStandards(inspected);
const saved=JSON.parse(fs.readFileSync('build/standards-report.json'));
assert.deepEqual(replay,saved);
assert.equal(replay.bundleSha256,inspected.bundleSha256);
assert.equal(replay.passedProfiles.length,inspected.inventories.standards);
assert.deepEqual(replay.unverified,[]);
assert.deepEqual(replay.failedProfiles,[]);
console.log('Fresh independent replay reproduced',replay.passedProfiles.length,'profiles on both engines for',replay.bundleSha256);
