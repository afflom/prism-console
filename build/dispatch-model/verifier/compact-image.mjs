// The Testnet image with the compact release inventory. Its exact digest is the
// trusted input, as for testnet-image.mjs, and it extends the same reviewed rules
// with one service. docs/evidence/independent-review.md records how to rebuild it.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from './canonical.mjs';
import {digest} from './lowering.mjs';
import {catalogDigest} from './core.mjs';
import {reviewStudioScopes} from './studio-scopes.mjs';
import {checkpointMcpBrowserParent,checkpointMcpBrowserRules,inventoryBrowserParent,inventoryBrowserRules,selfTestParents,selfTestRules,sharedEnrollmentParent,sharedEnrollmentRules,combinedEnrollmentParent,combinedEnrollmentRules,enrollmentParent,enrollmentRules,signingParent,signingRules,browserParent,browserRules,changedRules,sharedRules,sharedImage,isCombined,combinedImage,loweredRules,presencePort,restoreCombined} from './combined-image.mjs';
export {combinedImage,sharedImage,isCombined,browserParent,checkpointMcpBrowserParent,inventoryBrowserParent};

export const compactImage='317617dab225d793a044aa82001f9b759ab742914383cd6bf0ee7a7b2a7cc584';
// The same runtime with provider ownership, the modeled handoff and Studio paths.
export const studioImage='574b3a3e86670c20c8a132b7dc3a34cd826d56224df8d4ae915dddb9759d8660';
// The same Studio build, but it refuses when the ledger cannot return the records it listed.
export const ownedImage='0305ecf7e058ede36374239da387b76aaec7fafdb14e84d2d23d4a40509f1d7d';
// Every service in slot order, with the digest of its reviewed rule.
const serviceOrder='78fd7f5feee6f0e2e86e824d337bd8eea1577e56acfcfa7e8239451be22e8ddf';
const studioOrders={
 [studioImage]:'57ef520f77dbc9e3e82553f237b4b8fdc190d4a49deb80b058fd72e8a2f9535a',
 [ownedImage]:'7dc23cdc03f28d1e3458799b6c972a7f0397fdf13f66612b37edad2604f7529e',
 [sharedImage]:'84ceb5b0950ab6d6b1849dafcedc921eef0ac00ec05c4621014ba9316bfa9428',
 [combinedImage]:'a770110ac4ad63f496c0d5f28d0fb2e5aff9f863188e993055442bc0f7129dcd'
};
// The Studio build that an installation is, if any.
export const studioBuild=installation=>Object.hasOwn(studioOrders,installation)&&installation;
export const compactLayouts={
 'compiler.editDecision':'26ae00c133a6a9003ef1b8554c7be8029a458124bffb809852115f78a7f0e1bf',
 'compiler.controller':'5ca317f70381a82b4ec0e8ae3903390fda4bb887af9873b74f4a9767f56bf338',
 'compiler.edgeHost':'44b70011a799b11ac9b19faebe38f6b2e8572887a87a3363c00de47101f011da'
};
export const studioLayouts={...compactLayouts,
 'compiler.editDecision':'ca4f79e75c1f0c519255ae2eb9600d08ddb6c0a6ffe5f96c2d9a0c9d2f49ffb9',
 'compiler.controller':'6a6e387fc021e63de17883f9d7ade7694797fb1566d16792aa5fd36627864efe',
 'compiler.assetDocuments':'a64bc79d88e89e119dd6ec87c823a0391dbb605522102a58eaa00c926f41b8af'
};
// The combined build changes four of these. Its other rules read the same.
export const combinedLayouts={...studioLayouts,...Object.fromEntries(Object.entries(changedRules).map(([service,row])=>[service,row[2]]))};
const sharedLayouts={...studioLayouts,...Object.fromEntries(Object.entries(sharedRules).map(([service,row])=>[service,row[2]]))};
const selfTestLayouts={...studioLayouts,...Object.fromEntries(Object.entries(selfTestRules).map(([service,row])=>[service,row[2]]))};
const checkpointMcpBrowserLayouts={...studioLayouts,...Object.fromEntries(Object.entries(checkpointMcpBrowserRules).map(([service,row])=>[service,row[2]]))};
const inventoryBrowserLayouts={...studioLayouts,...Object.fromEntries(Object.entries(inventoryBrowserRules).map(([service,row])=>[service,row[2]]))};
const sharedEnrollmentLayouts={...studioLayouts,...Object.fromEntries(Object.entries(sharedEnrollmentRules).map(([service,row])=>[service,row[2]]))};
const combinedEnrollmentLayouts={...studioLayouts,...Object.fromEntries(Object.entries(combinedEnrollmentRules).map(([service,row])=>[service,row[2]]))};
const enrollmentLayouts={...studioLayouts,...Object.fromEntries(Object.entries(enrollmentRules).map(([service,row])=>[service,row[2]]))};
const signingLayouts={...studioLayouts,...Object.fromEntries(Object.entries(signingRules).map(([service,row])=>[service,row[2]]))};
const browserLayouts={...studioLayouts,...Object.fromEntries(Object.entries(browserRules).map(([service,row])=>[service,row[2]]))};
export const imageRules=studio=>studio===inventoryBrowserParent?inventoryBrowserLayouts:studio===checkpointMcpBrowserParent?checkpointMcpBrowserLayouts:selfTestParents.includes(studio)?selfTestLayouts:studio===sharedEnrollmentParent?sharedEnrollmentLayouts:studio===combinedEnrollmentParent?combinedEnrollmentLayouts:studio===enrollmentParent?enrollmentLayouts:studio===signingParent?signingLayouts:studio===browserParent?browserLayouts:studio===sharedImage?sharedLayouts:studio===combinedImage?combinedLayouts:studio?studioLayouts:compactLayouts;
export const inventoryPort={type:10,derive:'projection',service:'admission.inventory',kinds:'vvvv',action:'return',context:[],
 dependencies:['codec.unpack'],observers:{parse:{target:6,signature:'v',result:'value'},text:{target:19,signature:'v01',result:'value'},
   encode:{target:22,signature:'v0',result:'value'}},layouts:['3f3e83e14ac1cd76c4855ef1ce5c986142ecc798feeec60b8f46f28e440b0b87']};
const {encode,text}=inventoryPort.observers;
const changed={
 175:['release.closure','c700d85a8a6a700e7ea5de162fa5dbce88540c64de26df47de98fee196d58bde',port=>{port.context.push('pendingProof');port.dependencies.push('text.digest');}],
 191:['admission.evaluate','f4b1bda92504a588c47f6cfdffb514b454573e4dbd188e24beb8f9ad166db2eb'],
 359:['release.checkArtifacts','491529815f468d4802a884334d0721808024c82555390b4bf78cf6643cd535fb'],
 623:['edge.resume','ee664db66bc4c065e4329d65c6613feb30de11490a05f27b6aee56c932682dda',port=>{
   port.dependencies.push('transport.batch','ledger.retrieveEntries');port.changes.mode.closureVerify=70;}],
 664:['stage.head','27ef4855f5f65380151dbc7d0f318c786485b6a2da3c6322a9956c659c9dab36'],
 708:['ledger.head','d26ed354ad8be5a5bb64e3427c7342cbedf1ff3fb355a439d458e1fc6659f3be'],
 709:['ledger.tags','4b5074263dadce9202fa2c5e8a6f87e26dc6cf051319c1457c85bb60efc26cc2'],
 710:['ledger.closure','d6cce7125abc49c188cc8633268824bee4fa5a63ae4f9fc3abb5177c29113f25'],
 711:['ledger.coverage','be90f05598969a61d0df6d6ef93787d0fd68aba65978aa544b4ba69ee26c83f3',port=>{
   port.dependencies.push('transport.batch','ledger.find');port.changes={pending:['handle',691376],continueAt:['byte',691324]};}],
 725:['admission.anchors','3b72345ca3236a049fff9c9070072dfd9d8123135449bb2ed934fa12334c83f2',port=>{
   port.context.push('pendingProof','pendingRelease');
   port.dependencies.push('codec.unpack','release.artifactVerdict','transport.batch','ledger.retrieveEntries','text.sha256','text.digest',inventoryPort.service);
   Object.assign(port.observers,{encode,text});
   Object.assign(port.changes,{pendingProof:['handle',1462500],pendingRelease:['handle',1462184]});}],
 726:['admission.proof','416f05a76fb4374772160134b285e36092a094ce3aeab7221691600d551d8194',port=>{
   port.context.push('requestedArtifacts');port.dependencies.push('ledger.find','ledger.retrieveEntries');
   Object.assign(port.changes.mode,{headIndex:68,headVerify:69});}]
};
// Provider ownership changes these four responses. The digests use the original
// local names, which restoreNames has put back by then.
const ownership={
 749:['response.links','2dc1b8eafb066d66817c1f8e1c13d0a5c582011302c84062cd796555e98074b8',port=>{
   port.dependencies.push('account.verifiedIdentity');port.observers.lookup={target:419,signature:'vii',result:'value'};
   port.changes.oidcSubject=['handle',1462172];}],
 768:['response.accounts','1afef222d4d28f5d8cf4278dcf6223fadd0f658cc443bf22b5d049796b9cf443',port=>{port.dependencies.push('response.identity');}],
 770:['response.identity','1ce1489c339d3c93bd8658cb6fb3f3e2ada9d99e7aa549d37b3306c80f45649a',port=>{
   port.context.push('edge.pendingIdentity');port.dependencies.push('account.verifiedIdentity');
   Object.assign(port.observers,{error:{target:263,signature:'v',result:'value'},publish:{target:363,signature:'',result:'value'}});
   Object.assign(port.changes,{pendingIdentity:['handle',1462292],oidcSubject:['handle',1462172]});}],
 771:['response.account','ad3bfa3ca4bfda8520230eb8ddaaa0ebe720479e3dd67e01415769141bec449d']
};
const completeReads={
 768:['response.accounts','aa189a7351168165eba81abb2f9e3967d758751bba43d94c6696f5a4edb655c2',ownership[768][2]],
 771:['response.account','9520e7d09abdb536e4c7fd40017b82c70d2301221a90ae8562e5a65fb685fdee']
};
const ownershipRules=studio=>studio===ownedImage||isCombined(studio)?{...ownership,...completeReads}:ownership;
const reviewed=new Set([...Object.values(compactLayouts),...Object.values(studioLayouts),...Object.values(combinedLayouts),...Object.values(sharedLayouts),...[changed,ownership,completeReads].flatMap(Object.values).map(([,layout])=>layout),...inventoryPort.layouts]);
// Operators in these rules are reviewed with the digest of the whole rule.
export const reviewedRule=(port,studio)=>port.layouts?.length===1&&(
 reviewed.has(port.layouts[0])||
 (studio===inventoryBrowserParent&&Object.hasOwn(inventoryBrowserLayouts,port.service)&&inventoryBrowserLayouts[port.service]===port.layouts[0])||
 (studio===checkpointMcpBrowserParent&&Object.hasOwn(checkpointMcpBrowserLayouts,port.service)&&checkpointMcpBrowserLayouts[port.service]===port.layouts[0])||
 (selfTestParents.includes(studio)&&Object.hasOwn(selfTestLayouts,port.service)&&selfTestLayouts[port.service]===port.layouts[0])||
 (studio===sharedEnrollmentParent&&Object.hasOwn(sharedEnrollmentLayouts,port.service)&&sharedEnrollmentLayouts[port.service]===port.layouts[0])||
 (studio===combinedEnrollmentParent&&Object.hasOwn(combinedEnrollmentLayouts,port.service)&&combinedEnrollmentLayouts[port.service]===port.layouts[0])||
 (studio===enrollmentParent&&Object.hasOwn(enrollmentLayouts,port.service)&&enrollmentLayouts[port.service]===port.layouts[0])||
 (studio===signingParent&&Object.hasOwn(signingLayouts,port.service)&&signingLayouts[port.service]===port.layouts[0])||
 (studio===browserParent&&Object.hasOwn(browserLayouts,port.service)&&browserLayouts[port.service]===port.layouts[0]));
export function checkCompactServices(rows,studio=false){
 // The Studio build also shortens names here. Its installed digest differs.
 const layouts=studio?['f9c73e40090fe656a6a8df78b99547ce9819659fe522e557db042e3b9281963c']:inventoryPort.layouts;
 if(isCombined(studio)){
  assert.equal(rows.at(-1).service,presencePort.service,'Unexpected final service');
  assert.equal(rows.at(-2).service,inventoryPort.service,'Unexpected inventory service');
 }else assert.deepEqual(rows.at(-1),{...inventoryPort,layouts},'Unexpected final service');
 const expected=studio===inventoryBrowserParent?'75892ed49d9e2fd50d8f05ef1685e96ccaa502cf147bd84244c74c15e5ae08ef':studio===checkpointMcpBrowserParent?'8a71752200c0e49c1110cc641cfaea1c3135763d49c6291c8d26ff7c510e8732':selfTestParents.includes(studio)?'c9542bde2a9931d512f120b1a0c92923f2f3a20bf58c3974b1dd0ec219535df1':studio===sharedEnrollmentParent?'f71243751f0186a56d1634e04bdfe63768ed670e6b0625eaa1a3d12c9f6297f9':studio===combinedEnrollmentParent?'666130556b15c62a7bcb2225f301aeab19c36f19d57607e4236eb2a70eaf02bf':studio===enrollmentParent?'00e0998cab2f0aace3953af23d4df759a32cbe2f1fcdcf997f22ad28c284ecc8':studio===signingParent?'8b50231d38548319f3a00036782a5089085142f654b22049d86c420c3a3275cf':studio===browserParent?'1752534819b79fb8ed70cfb1cc42601868def3f3ebc1dcaf9186197d8f023e9e':studio?studioOrders[studio]:serviceOrder;
 assert.equal(digest(rows.map(row=>[row.service??null,row.layouts??null])),expected,'Services differ from the reviewed image');
}
export function compactPorts(declared,rules,studio=false){
 for(const [slot,[service,layout,change]] of Object.entries(studio?{...changed,...ownershipRules(studio)}:changed)){
   const port=declared[slot]??declared['compiler:'+service]??declared['extension:'+service];assert.equal(port?.service,service);
   assert.equal(digest(rules[service]),layout);
   change?.(port);
   // The compiler records no layout for the rule-table evaluator.
   if(service!=='admission.evaluate')port.layouts=[layout];
 }
}

// The image shortens local names without changing a kernel byte. Restore the
// reviewed names of each rule that has its own pin, so that pin still decides.
// Shortening the result again must give the exact installed rule.
const names=JSON.parse(readFileSync(new URL('./compact-names.json',import.meta.url)));
export function rename(rule,table){
 const swap=text=>{const [head,...rest]=text.split('.');return [Object.hasOwn(table,head)?table[head]:head,...rest].join('.')};
 const visit=node=>typeof node==='string'?swap(node):Array.isArray(node)?node.map(visit):
   node&&typeof node==='object'?Object.fromEntries(Object.entries(node).map(([k,v])=>[k,visit(v)])):node;
 return visit(rule);
}
export function restoreNames(source,kernel,studio=false,before=source){
 const rules=source.runtime.services;
 const combined=isCombined(studio)&&restoreCombined(rules,kernel.functions,before.runtime.services,studio);
 // The Studio build shortens 161 rules once more, by their binding sites.
 if(studio)for(const [service,rule] of reviewStudioScopes(rules,kernel.functions,studio).restored){
   rules[service]=rule;kernel.functions.find(row=>row.service===service).layouts=[digest(rule)];
 }
 for(const [service,table] of Object.entries(names)){
   const back=Object.fromEntries(Object.entries(table).map(([long,short])=>[short,long]));
   assert.equal(Object.keys(back).length,Object.keys(table).length);
   const rule=rules[service],restored=rename(rule,back);
   assert.equal(canonical(rename(restored,table)),canonical(rule),'Ambiguous names in '+service);
   const rows=kernel.functions.filter(row=>row.service===service);
   assert.equal(rows.length,1);assert.deepEqual(rows[0].layouts,[digest(rule)]);
   rules[service]=restored;rows[0].layouts=[catalogDigest(restored)];
 }
 return combined&&{callers:combined.callers,rules:loweredRules(combined,rules)};
}

// Only the frame limit may change. The operation and its destination are fixed.
export function signingPolicy(runtime){
 const policy=runtime.draftSigning,{maxBytes}=policy;
 assert.ok(Number.isSafeInteger(maxBytes)&&maxBytes>=65536&&maxBytes<=98304,'Draft frame limit is outside its reviewed range');
 assert.deepEqual(policy,{operation:'draft_anchor',maxBytes,destination:{op:'fetch',method:'POST',url:'https://rekor.sigstore.dev/api/v1/log/entries'}});
 return policy;
}
const signingMarker='@prism:draftSigning@';
export const surfaceMarker='@prism:surfaceBindings@';
const signingText=runtime=>'async function signDraftContent(effect,complete){return signFrame(effect,complete,'+JSON.stringify(signingPolicy(runtime))+')}';
// Put the generated function where the driver marks it, exactly once.
export function signedPieces(pieces,runtime){
 const text=runtime.draftSigning&&signingText(runtime);
 const result=pieces.flatMap(([origin,value])=>value.split(signingMarker).flatMap((part,i)=>i?[['driverModel',text],[origin,part]]:[[origin,part]]));
 assert.equal(result.filter(([,value])=>value===text).length,text?1:0,'Missing or repeated signing projection');
 return result;
}
// The five public functions of the browser module and the plans they run.
const surface={verifyEmissionBeforeRender:['origin'],emitSurfaceViaGraphQL:['emit','route','accept'],getFlowControlModel:['policy'],
 createFlowRun:['create','flowId','steps','initialCredits'],advanceFlowRun:['advance','flowId','event','flowState']};
export function surfaceText(ui){
 assert.deepEqual(ui.configuration.surfaceClient.bindings,surface);
 return Object.entries(surface).map(([name,[plan,...fields]],i)=>i===0
   ?'export function '+name+'(value){return checkGraphValue('+JSON.stringify(plan)+',value)}\n'
   :'export async function '+name+'(...args){return invokeGraphPlan('+JSON.stringify(plan)+',{'+
     fields.map((field,n)=>'['+JSON.stringify(field)+']:args['+n+']').join(',')+'})}\n').join('');
}
