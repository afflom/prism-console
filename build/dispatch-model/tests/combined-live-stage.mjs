// Probe the existing installation with the new candidate's real parts.
// This unsigned measurement cannot supply a J-29 successor receipt.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {stageCombinedLive,stageCombinedAccountViews} from './installed-successor-stage.mjs';
const views=process.argv[2]==='--combined-account-views';
assert.equal(process.argv.length,views?3:2);
if(views)await stageCombinedAccountViews(readFileSync('build/combined-account-views.json'));
else await stageCombinedLive(readFileSync('build/combined-live.json'));
