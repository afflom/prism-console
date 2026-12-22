// Read-only public evaluation. Never save, prepare, sign or submit a change.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {testnetSuite} from '../verifier/testnet-witness.mjs';
import {compareHost} from './testnet-client.mjs';

const bytes=readFileSync('build/handoff-files-child.json');
assert.equal(createHash('sha256').update(bytes).digest('hex'),
  '197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const suite=testnetSuite(JSON.parse(bytes));
const verdict=await compareHost(suite,fetch);
console.log(JSON.stringify(verdict,null,2));
if(!verdict.accepted)process.exitCode=1;
