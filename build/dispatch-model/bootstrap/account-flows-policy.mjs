// Upgrade accountControl from v4 to v6 (prism.account.control.v6) directly
// on issuer-transport (e78f20a3), leaving v5 (201db953) and all existing
// measured images untouched:
//   1. Moves role fallback, proof guard, identity matching, and agent
//      grant/revocation rules out of accountVal into declarative model
//      expressions over generic list/predicate/transform ops.
//   2. Enforces explicit flowWrites allowlists in accountPut for both flow
//      outputs and state.* destinations (no dotted local writes).
//   3. Makes takeField trim and clear effects explicit in the model.
//   4. Binds the audience change listener via audienceEvent to captureAudience.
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

export function installAccountFlowsPolicy(source,lib,host){
 const old=source.runtime.accountControl;
 assert.equal(old.type,'prism.account.control.v4');
 const {flows,flowWrites,audienceEvent}=JSON.parse(file('models/account-flows-policy.json'));
 const model={...old,type:'prism.account.control.v6',flows,flowWrites,audienceEvent};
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
 const startA=text.indexOf('async function readOwnAccount(');
 const endA=text.indexOf('function setOnboardingStep(',startA);
 assert.ok(startA>0&&endA>startA,'Workflow block not found');
 const startB=text.indexOf(split,endA);
 assert.ok(startB>endA,'loadConnectedAgents not found');
 const endB=parseExpressionAt(text,startB,read).end;
 assert.ok(endB>startB,'loadConnectedAgents end not found');

 const middle=text.slice(endA,startB);
 assert.equal(middle.split(oldListener).length,2,'Audience listener not found');
 const nextMiddle=middle.replace(oldListener,()=>newListener);

 assert.ok(text.slice(0,startA).includes('async function delegatedQuery('));
 assert.ok(nextMiddle.includes('function renderAccountView('));
 parts[i]=text.slice(0,startA)+mainBlock+nextMiddle+agentsBlock+text.slice(endB);
 return ()=>{source.runtime.accountControl=model};
}
