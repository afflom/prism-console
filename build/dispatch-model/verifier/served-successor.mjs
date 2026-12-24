import {proposalDecisions,sharedEditorConsumer} from './proposal-decisions.mjs';
import {operationReview} from './operation-review.mjs';
import {graphConsumer} from './graph-version.mjs';
// #34 f2beda5 applied to the signing journey. These exact statements
// extend the inventory only. No callback is promoted by matching them.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {streamRetry,streamIssuance} from './browsing.mjs';
const pins={
 "mcpCall": "e8a802f0ca53066ef52dca214dcb3f17a52c513aba5f131317b705449ee29c1f",
 "signAndSubmitDraft": "85ba627ed4ca83b977ee1f9e589ebe0a746889c7dfeb83dc2601f50bc7726ef1",
 "checkedGraphOperations": "f0476c5d29a116642f4168e8737f8d9d6b0972574f7a6372ed699204114d62e8",
 "releaseReview": "3480f8c67c5f901395417fc8a6b259bb2914850caf1685bb4816914ac1c6e4d1",
 "proposalReview": "39a3a7cae0496a55afc73182d1f90341113d5a140bb7a75ec76f770f0321fbcf",
 "assemblyReadback": "cd1e75059a98a0a4fe243093ffc458b80b75ad6c9753ef2910105d4e19c27059",
 "admittedSuccessors": "d4f23870f6d5f3cca0e7412dc447a518475cf0cc90530950816b20149b1fc09e",
 "admittedReceipt": "c28dd6d9f34bd63f430134048bb5370d4232d1a6e5cd5723641b1bf5cb0644c7",
 "attachSuccessor": "83e6d064d1dd2544a9b3483a4ea76c22f33d360903ddeb2cfc7e1848507b6167"
};
const modeled={...pins,
 admittedReceipt:'2a8355c2d2f3e829f0601db9d3f4e21bcc62fd2e96ff2e83feb1912cc837062d',
 attachSuccessor:'cbe46f5eaab3719df2fac90273516a8e22ba131f70c81db66892ee8109b94879'
};
const transaction={...modeled,
 attachSuccessor:'319a580f25d24a197a0ef05f9a0414bbbefe6fd33b6790325dc84b21d5155aed',
 checkedGraphOperations:'0d0de37aa3d9890b3e7c2f169af1882da62473575c0acd3adcd6ae5b257ad4ea'
};
// The live graph review, approver and promotion recheck travel together.
// This only identifies the application statements for the inventory.
const live={
 releaseReview:'dd5019cc79ab6a6164123fd696adcf1681fdc25050f16b452c2737e64b1fa4a1',
 signAndPromoteProposal:'6ddfa66fbe3315f6ab0170cd77d29d6e74be0ad7dc29614fd24fce482f3061f4',
 requireCurrentReview:'e3093a00a4decd9ce6ffa6d480da55c942a51fd1ca770244d75a9b18d22d3c62'
};
const readback={
 signAndPublishPersonalDraft:'40c09cbacd97815fe042cc02f647fec9d3eee2bb3cd8328e3c8366054e7c9f7b',
 recordPersonalCommit:'5f99c4e5e89c48097286c79440f3db7a305a6efd4c4ef6357d12c63c83ac4b80',
 observePersonal:'73d872e09523bddc9aaf15ddbf5e0992e2bcda750e7522249b3e55da27b15eaf',
 checkedParent:'76d3f76c9ec037555c3b1842c29c793bce7899e8aecdc45faa1dc2715fb6867b',
 observeHandoff:'0c333f39bd52ee5fc785a5ff145409f7725c35f0fb79ce7c3c759dfcd176cb50'
};
// The same three statements as entries to the signing flows. The order of their
// work is in the model, whose rules signing-flows.mjs pins.
const flows={
 signAndSubmitDraft:'7219a5a8c92c306a8eeee13cafb8cf95819297d85ec1c783f88946a1ecc27561',
 signAndPromoteProposal:'9d26f8069b5bc9f7d03bc162de7f991d1bab526f305c9e729f87188e750cce36',
 signAndPublishPersonalDraft:'c8eb77162f554012957629603f38d9ab37f8f361bf90aa9151c20ce36f7171ef'
};
export const successorOwners=Object.keys(pins);
export function verifyServedSuccessor(...args){
 return Boolean(successorInventory(...args));
}
export function successorInventory(tree,text,projected=false,commit=false,versioned=false,operations=false,decisions=false,sharedEditor=false){
 if(!/admittedSuccessors|admittedReceipt|attachSuccessor|replayLedgers|reviewed-successor/.test(text))return false;
 const hash=node=>createHash('sha256').update(text.slice(node.start,node.end)).digest('hex');
 const selected=versioned?{...live,releaseReview:sharedEditor?sharedEditorConsumer:decisions?proposalDecisions.consumer:operations?operationReview.consumer:graphConsumer}:live;
 const changed=commit&&tree.body.some(node=>Object.hasOwn(selected,node.id?.name)&&selected[node.id.name]===hash(node));
 const extended=tree.body.some(node=>node.id?.name==='checkedParent'||(Object.hasOwn(readback,node.id?.name)&&readback[node.id.name]===hash(node)));
 assert.ok(!extended||changed,'Missing live graph review');
 const moved=tree.body.some(node=>node.id?.name==='readbackRule');
 assert.ok(!moved||extended,'Missing live graph readback');
 if(versioned)assert.ok(changed&&extended&&moved,'Missing versioned successor');
 const expected=changed?{...transaction,...selected,...extended?readback:{}}:commit?transaction:projected?modeled:pins;
 if(moved&&tree.body.some(node=>node.id?.name==='subscribeSource'&&[streamRetry,streamIssuance].some(x=>x.helpers.subscribeSource===hash(node)))){
   expected.mcpCall=streamRetry.transport;
 }
 if(moved)for(const name of observed)delete expected[name];
 if(moved&&tree.body.some(node=>node.id?.name==='signAndSubmitDraft'&&hash(node)===flows.signAndSubmitDraft))Object.assign(expected,flows);
 const seen=new Set();
 for(const node of tree.body){
   const key=node.id?.name??node.declarations?.[0]?.id?.name;
   if(!Object.hasOwn(expected,key))continue;
   assert.ok(!seen.has(key),'Duplicate successor declaration '+key);
   seen.add(key);
   const digest=hash(node);
   assert.equal(digest,expected[key],'Changed successor declaration '+key);
 }
 assert.deepEqual(seen,new Set(Object.keys(expected)),'Incomplete successor controller');
 return {variant:extended?{...selected,...readback}:changed?{...selected}:null};
}
// bootstrap/journey-readback.mjs replaces these. Their successors are pinned in
// journey-readback.mjs.
const observed=['assemblyReadback','requireCurrentReview','recordPersonalCommit','observePersonal','checkedParent','observeHandoff'];
const added=[
 ['admittedReceipt',pins.admittedReceipt],
 ['attachSuccessor',pins.attachSuccessor],
 ["text","114c8bd86b50116ec8adaedd0ee5ff7d2fcd2548e1b6fc714b257043cb87b668"],
 ["hash","211959013215397a55768e6dbdde3d005e9d7168b284b8a27bb53bb485b61749"],
 ["check","43a1613c03e61b1cce9c49730ba19b4d0168e2657054371a9abe49f6fda677b8"],
 ["(anonymous)","8ab556c4480a21a19fdef1229631667502a996e5bf3bc76489c529244dfe879e"],
 ["(anonymous)","a3a7bcec8def7a1aa75feb831456d8a20df7f75a0e0fb5639f1a53ab03991c53"]
];
const projectedHelpers=[
 ['admittedReceipt',modeled.admittedReceipt],['attachSuccessor',modeled.attachSuccessor],
 added[2],added[3],['check','afd711837352dc62d49e019f5567bcc6225ca42991db08b889c2d76c7ce32af5']
];
export function successorHelpers(helpers,projected=false,commit=false,variant){
 const projectedSites=commit?projectedHelpers.map(row=>row[0]==='attachSuccessor'?[row[0],transaction.attachSuccessor]:row):projectedHelpers;
 return helpers.flatMap(row=>{
   if(variant&&Object.hasOwn(variant,row[0]))return [[row[0],variant[row[0]]]];
   if(row[0]==='checkedGraphOperations')return [...(projected?projectedSites:added),
     ['checkedGraphOperations',commit?transaction.checkedGraphOperations:pins.checkedGraphOperations]];
   if(commit&&row[0]==='current')return [['current','f36f57852c45350ade8d495b02da9a10e5441daa8148ce8c715492d6eb224dde']];
   if(row[0]==='signAndSubmitDraft')return [['signAndSubmitDraft',pins.signAndSubmitDraft]];
   return [row];
 });
}
