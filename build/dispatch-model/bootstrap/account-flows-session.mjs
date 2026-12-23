// Upgrade accountControl from v4 to v7 (prism.account.control.v7) directly
// on issuer-transport (e78f20a3), leaving v5 (201db953), v6 (9a772b42), and
// all existing measured images untouched. Reuses src/account-flows-policy.js
// verbatim (zero JS changes; all 45 callbacks byte-identical to v6) and only
// updates flows.agents in models/account-flows-session.json to capture the
// requesting identity and discard stale replies/errors before state writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {marker} from '../verifier/account-control.mjs';
import {viewGuard} from '../verifier/account-views.mjs';
import {controllerProjection} from './controller-projection.mjs';
import {shortLocals} from './local-names.mjs';

const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const read={ecmaVersion:'latest',sourceType:'module'};
const oldListener="document.addEventListener('change',event=>{const control=event.target;if(accounts.audience.includes(control.id))pendingAudience.set(control,privateIdentity());});";
const newListener="document.addEventListener(accounts.audienceEvent.type,event=>accountSync(accounts.audienceEvent.flow,{control:event.target}));";

export function installAccountFlowsSession(source,lib,host){
 const old=source.runtime.accountControl;
 const upgrade=old.type==='prism.account.control.v5';
 if(upgrade)assert.deepEqual(old.flows,JSON.parse(file('models/account-flows.json')));
 else assert.equal(old.type,'prism.account.control.v4');
 const {flows,flowWrites,audienceEvent}=JSON.parse(file('models/account-flows-session.json'));
 const model={...old,type:'prism.account.control.v7',flows,flowWrites,audienceEvent};
 const hash=m=>host.blake3Hex(Buffer.from(canonical(m)));
 const {change}=controllerProjection(source,lib,host);
 change('compiler.controller',output=>{
  const guards=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
  assert.deepEqual(guards.at(-2),viewGuard(hash(old)));
  guards.splice(-2,1,viewGuard(hash(model)));
 });
 const parts=lib.drivers.controller,i=parts.indexOf(marker)+1;
 assert.ok(i>0);
 const raw=file('src/account-flows-policy.js');
 assert.ok(!raw.includes('RegExp'),'Staging refuses a pattern that is made at run time');
 const compact=shortLocals(raw.replace(/^ *\/\/.*\n/gm,'').replaceAll(/\n */g,'')).text;
 const split='async function loadConnectedAgents(';
 assert.equal(compact.split(split).length,2);
 const splitAt=compact.indexOf(split);
 const mainBlock=compact.slice(0,splitAt);
 const agentsBlock=compact.slice(splitAt);

 const text=parts[i];
 const startA=text.indexOf(upgrade?'function accountPut(':'async function readOwnAccount(');
 const endA=text.indexOf('function setOnboardingStep(',startA);
 assert.ok(startA>0&&endA>startA,'Workflow block not found');
 const startB=text.indexOf(split,endA);
 assert.ok(startB>endA,'loadConnectedAgents not found');
 const endB=parseExpressionAt(text,startB,read).end;
 assert.ok(endB>startB,'loadConnectedAgents end not found');

 if(upgrade){
  const prior=shortLocals(file('src/account-flows.js').replace(/^ *\/\/.*\n/gm,'').replaceAll(/\n */g,'')).text;
  assert.equal(text.slice(startA,endA)+text.slice(startB,endB),prior);
 }
 const middle=text.slice(endA,startB);
 assert.equal(middle.split(oldListener).length,2,'Audience listener not found');
 const nextMiddle=middle.replace(oldListener,()=>newListener);

 assert.ok(text.slice(0,startA).includes('async function delegatedQuery('));
 assert.ok(nextMiddle.includes('function renderAccountView('));
 parts[i]=text.slice(0,startA)+mainBlock+nextMiddle+agentsBlock+text.slice(endB);
 return ()=>{source.runtime.accountControl=model};
}
