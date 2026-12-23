// Probe the existing installation with the new candidate's real parts.
// This unsigned measurement cannot supply a J-29 successor receipt.
import {readFileSync} from 'node:fs';
import {stageCombinedLive} from './installed-successor-stage.mjs';
await stageCombinedLive(readFileSync('build/combined-live.json'));
