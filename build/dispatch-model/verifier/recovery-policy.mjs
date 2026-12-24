import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';

const sha=s=>createHash('sha256').update(s).digest('hex');
export const recoveryConsumer='d262d6b5a756c6b89424eda7b1088d47bb0a2069acbe2d62abee6845de395b56';
export function verifyRecoveryPolicy(runtime,tree,text){
 const modeled=Object.hasOwn(runtime.edgeDisplay??{},'recovery');
 assert.equal(text.includes('edgeDisplay.recovery'),modeled,'Recovery policy and renderer must travel together');
 if(!modeled)return;
 const rules=runtime.edgeDisplay.recovery;
 assert.equal(sha(canonical(rules)),'eabfc4f2de1b37d91aea138e625cf7f0d62b2ac6a537945bc01235f24822f191','Changed recovery policy');
 const checks=runtime.services['compiler.edgeHost'].output.checks.filter(c=>c.error==='INVALID_PUBLISHER_VIEW');
 assert.equal(checks.length,1);
 assert.equal(sha(canonical(checks[0])),'6c0c1dafaadcae400f7415a0c5e697a1cb42a4a88def36217a63961a28518308','Changed recovery guard');
 const displays=tree.body.flatMap(n=>n.declarations??[]).filter(d=>d.id.name==='edgeDisplay');
 assert.equal(displays.length,1);
 const {start,end}=displays[0].init;
 assert.deepEqual(JSON.parse(text.slice(start,end)),runtime.edgeDisplay,'Recovery display differs from source');
 const readers=tree.body.filter(n=>text.slice(n.start,n.end).includes('edgeDisplay.recovery'));
 assert.deepEqual(readers.map(n=>n.id?.name),['renderBootstrapAnchorHtml']);
 assert.equal(sha(text.slice(readers[0].start,readers[0].end)),recoveryConsumer,'Changed recovery renderer');
}
