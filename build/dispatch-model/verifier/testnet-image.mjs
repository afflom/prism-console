// The isolated Testnet installation built by bootstrap/testnet-ledger.mjs. It is
// not an upgrade reviewed from a parent here: the exact digest is the trusted
// input and docs/evidence/independent-review.md records how to rebuild it.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';

export const testnetImage='f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e';
export const imageLayouts={
 'compiler.assetDocuments':'9b8a67475492114f258693a8cf40c6bd4cd02281d0f01093ec797403b4ad39fa',
 'compiler.edgeHost':'c9164198a2e33814407068e3ef772db3ae0a86368fa5bb5195b3cd108e0bc2c2',
 'compiler.editDecision':'3bc1c8148907c0c5dbd0cd64a37bf3b273ce169dc4a066fb64dfb736a83dc3e8'
};
const evaluate={target:222,signature:'vvvi',result:'issues'};
const changed={
 71:['admission.deltaEvaluation',,port=>{port.context.push('ruleTable');port.observers={evaluate};}],
 178:['ledger.resume','7decbe27e1e7cca8dfbda7b8c4001b0342c777ec3323e0a7b5b1b89c13e54853',port=>{port.changes.ruleTable=['handle',1462440];}],
 693:['ledger.index','d5e95e131b897004089dc3695ab98a70added75e779b4a5af93f5cc48c332e4b'],
 694:['ledger.entries','4a8be856a3b97fad96e6d86d660a1966e1a7dee8eb709b1b25e71740bcf0d67c'],
 696:['ledger.replay','edf7393b6bbc085029aabbb8647aa1cbe2c24a108a8e71da26a48b08e4aebbf9',port=>{port.changes.continueAt=['byte',691324];}],
 712:['ledger.admit','5dd8d1a49f3722b092cfccef9c73ed3f07d9a96082c2ff5f207b6a368ba7b29f',port=>{port.context.push('ruleTable');port.observers.evaluate=evaluate;}],
 726:['admission.proof','3cbfb18b23b174d95d4a518000af55bf6c3259b7f711cdd8c9e244d6016d41a2']
};
export function imagePorts(declared,rules,compact=false){
 for(const [slot,[service,layout,change]] of Object.entries(changed)){
   const port=declared[slot]??declared['extension:'+service];assert.equal(port?.service,service);
   // The compact image changes this rule again and pins it with its other changes.
   if(layout&&!(compact&&service==='admission.proof')){assert.equal(digest(rules[service]),layout);assert.equal(port.layouts.length,1);port.layouts=[layout];}
   change?.(port);
 }
}

// The title of the running publisher page, under the same limits as setTitle.
export function replayPublisherTitle(source,edit){
 const {value}=edit;
 const offline=edit.op==='setBootstrapTitle';
 if(offline)assert.ok(source.runtime.edgeDisplay.offline&&source.graph.authoring.fields.setBootstrapTitle);
 assert.deepEqual(edit,{op:offline?'setBootstrapTitle':'setPublisherTitle',value});
 assert.equal(typeof value,'string');
 assert.ok(value.length>0&&Buffer.byteLength(value)<=64&&!/[\x00-\x1f\x7f<]/.test(value),'Publisher title is outside its reviewed limits');
 const page=source.runtime.edgeDisplay;
 (offline?page:page.running).title=value;
}
