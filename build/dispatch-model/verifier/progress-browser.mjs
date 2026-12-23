import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {setupPin} from './account-setup.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');

// These checks protect the link to the account and the distinction between
// skipped and verified steps. They confer no generic callback approvals.
export function verifyProgressBrowser(source,tree,text){
 if(!text.includes('progressMatches')&&!text.includes('skips:a.account.onboardingSkips'))return;
 const services=source.runtime.services;
 assert.equal(sha(canonical([services['account.progress'],services['account.visibleSections']])),'a35e0a7ad4a2eac87690b34bf7263455c49384c42a4ee51f146009b65bde977e','Changed progress calculation');
 const tabs=[];
 function walk(nodes){
   for(const node of nodes){
     const a=node?.attributes;
     if(a?.role==='tab'&&a['data-progress-field'])tabs.push([a['data-progress-field'],a['data-progress-skip']]);
     if(node?.children)walk(node.children);
   }
 }
 walk(source.models['/artifacts/console-ui-model.json'].document);
 assert.deepEqual(tabs,[['accountCreated',undefined],['profileConfigured','profile'],['identitiesLinked','identities'],['assistantsConnected','assistants']],'Changed progress bindings');
 for(const [name,digest] of [
   ['progressMatches','8f14004beba5cd4f6c48d38048d8b5c06ccebee05e6d047635ec0d48670d53fe'],
   ['renderAccountProgress','06aeedbe4fe2fe124e648145c94b9001d93dd7cc9b9a1c83f6581cfbf6b47d35'],
   ['accountProgressReceipt','0493700b54be6a32d31b18c40f86c4dc61890cc88d21c1c590ee32d52b90a0b0']
 ]){
   const nodes=tree.body.filter(n=>n.id?.name===name);
   assert.equal(nodes.length,1,'Missing progress consumer '+name);
   assert.equal(sha(text.slice(nodes[0].start,nodes[0].end)),setupPin(text,name)??digest,'Changed progress consumer '+name);
 }
}
