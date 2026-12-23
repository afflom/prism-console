// #34 f2beda5 applied to the signing journey. These exact statements
// extend the inventory only. No callback is promoted by matching them.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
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
export const successorOwners=Object.keys(pins);
export function verifyServedSuccessor(tree,text,projected=false,commit=false){
 const expected=commit?transaction:projected?modeled:pins;
 if(!/admittedSuccessors|admittedReceipt|attachSuccessor|replayLedgers|reviewed-successor/.test(text))return false;
 const seen=new Set();
 for(const node of tree.body){
   const key=node.id?.name??node.declarations?.[0]?.id?.name;
   if(!Object.hasOwn(pins,key))continue;
   assert.ok(!seen.has(key),'Duplicate successor declaration '+key);
   seen.add(key);
   const digest=createHash('sha256').update(text.slice(node.start,node.end)).digest('hex');
   assert.equal(digest,expected[key],'Changed successor declaration '+key);
 }
 assert.deepEqual(seen,new Set(successorOwners),'Incomplete successor controller');
 return true;
}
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
export function successorHelpers(helpers,projected=false,commit=false){
 const projectedSites=commit?projectedHelpers.map(row=>row[0]==='attachSuccessor'?[row[0],transaction.attachSuccessor]:row):projectedHelpers;
 return helpers.flatMap(row=>{
   if(row[0]==='checkedGraphOperations')return [...(projected?projectedSites:added),
     ['checkedGraphOperations',commit?transaction.checkedGraphOperations:pins.checkedGraphOperations]];
   if(commit&&row[0]==='current')return [['current','f36f57852c45350ade8d495b02da9a10e5441daa8148ce8c715492d6eb224dde']];
   if(row[0]==='signAndSubmitDraft')return [['signAndSubmitDraft',pins.signAndSubmitDraft]];
   return [row];
 });
}
