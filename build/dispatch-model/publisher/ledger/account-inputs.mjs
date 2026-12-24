// Reproduce the candidate through the real release model and runtime library.
// No emitted files are read or copied into either input. Version and source
// lineage belong to the surrounding publisher build.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {accountTemplate} from './account-restore.mjs';
import {consentTemplate} from './device-consent.mjs';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function accountInputs(originalSource,originalLibrary){
 assert.equal(hash(originalSource),'4eb42a756973ae33d9066f95c96fbb4e713203b65350e0669746f03ff1d462ad');
 assert.equal(hash(originalLibrary),'993191681ec3e02e63713ebef0d8eb033e28d084800d826d2dd2ee5568709695');
 const [source,library]=structuredClone([originalSource,originalLibrary]);
 const {controller,edgeHost}=library.drivers;
 const services=source.runtime.services;
 const [name,body]=services['compiler.controller'].output.bindings[5];
 assert.equal(name,'accountProfilePorts');
 body.$join[0]=accountTemplate(body.$join[0],'profile');
 for(const [i,part] of [[2,'vault'],[4,'requests'],[41,'startup']])
   controller[i]=accountTemplate(controller[i],part);
 edgeHost[2]=consentTemplate(edgeHost[2]);

 // Explicit Sign In must return the existing selected key during an outage.
 const reuse=source.runtime.signingJourney.flows.ensureKey[1];
 assert.deepEqual(reuse,{if:[['present found.publicKeyRaw','!present state.custodyUnissued']],return:'found'});
 reuse.if=[['present found.publicKeyRaw']];
 // The compiler checks the canonical journey with its editable attempt limit
 // normalized. Retain this guard and pin the reviewed one-row change.
 const guard=services['compiler.controller'].output.checks
   .find(check=>check.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-1).$equal;
 assert.deepEqual(guard,[{$blake3:{$canonical:{$with:[{$get:[{$input:'ui'},'signingJourney']},{attempts:6}]}}},
   'd7f6f1b9460c89ad2270db08204fd519672fd040ce56f56ffb92dbc92312c4c2']);
 guard[1]='b750e1bdb81f995bd402e9bf60392275c78e51bc67bfdf520f2142ded3050ebd';

 // Keep the same reference vocabulary and effect types. The existing
 // drawer session hook commits the lock before updating the account views.
 const groups=services['compiler.driverModule'].output.$let;
 const lock=groups[0][1].$data.stateWrites.find(row=>row.name==='sessionLocked');
 lock.rows=[['reference',null,'drawerRequest'],['literal',null,'session'],['property',[0,1]],
   ['parameter',null,0],['invokeOne',[2,3]],['perform',[4]]];
 lock.output=5;
 // Only the explicit key-switch row requests an unlock after activation.
 const reload=groups[1][1].$data.rowEffects.find(row=>row.name==='reloadKey');
 reload.rows=[['reference',null,'loadExistingCustody'],['literal',null,true],
   ['invokeOne',[0,1]],['result',[2]]];
 reload.output=3;
 return {source,library};
}
