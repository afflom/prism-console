// Disposable credentials only. Persist redacted history after retirement.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {runHostedLifecycle} from './named-hosted.mjs';
import {assertNoLifecycleLeaks} from '../verifier/named-hosted.mjs';
const [bridge,enrollment,founding,output]=process.argv.slice(2);
assert.ok(output);
const {withApprovedMember}=await import(resolve(bridge,'tests/on-demand-member.mjs'));
let history;
await withApprovedMember(resolve(enrollment),resolve(founding),resolve(import.meta.dirname,'..'),async(slot,report)=>{
 const {origin,installed:verified,image,memberProfile:profile}=slot;
 const member=report.browser.find(b=>b.finish==='click');
 const expectedSource=JSON.parse(image).manifest.sourceBlake3;
 const prefix='run-'+randomBytes(6).toString('hex');
 let restarts=0;
 history=await runHostedLifecycle({origin:verified.origin,loopback:origin,verified,profile,expectedSource,prefix,
   reconnect:async()=>{await slot.restart();restarts++;assert.equal(slot.gateway.nextSequence,2)}});
 assert.equal(restarts,1);
 assert.equal(history.scope,'disposable-loopback');
 assertNoLifecycleLeaks(JSON.stringify(history),[member.handle,member.keyFingerprint,profile,slot.workspace]);
});
writeFileSync(output,JSON.stringify(history,null,2)+'\n',{mode:0o600,flag:'wx'});
console.log('Retired workspace, checked',history.environment.responsesChecked,'ledger responses');
