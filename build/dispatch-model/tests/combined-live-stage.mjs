// Probe the existing installation with the new candidate's real parts.
// This unsigned measurement cannot supply a J-29 successor receipt.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {stageCombinedLive,stageCombinedAccountViews,stageIssuerTransport} from './installed-successor-stage.mjs';
const views=process.argv[2]==='--combined-account-views';
const issuer=process.argv[2]==='--issuer-transport';
assert.equal(process.argv.length,views||issuer?3:2);
if(issuer)await stageIssuerTransport(readFileSync('build/issuer-transport.json'));
else if(views)await stageCombinedAccountViews(readFileSync('build/combined-account-views.json'));
else await stageCombinedLive(readFileSync('build/combined-live.json'));
