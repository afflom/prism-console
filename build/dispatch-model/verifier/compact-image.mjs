// The Testnet image with the compact release inventory. Its exact digest is the
// trusted input, as for testnet-image.mjs, and it extends the same reviewed rules
// with one service. docs/evidence/independent-review.md records how to rebuild it.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from './canonical.mjs';
import {digest} from './lowering.mjs';

export const compactImage='317617dab225d793a044aa82001f9b759ab742914383cd6bf0ee7a7b2a7cc584';
// Every service in slot order, with the digest of its reviewed rule.
const serviceOrder='78fd7f5feee6f0e2e86e824d337bd8eea1577e56acfcfa7e8239451be22e8ddf';
export const compactLayouts={
 'compiler.editDecision':'26ae00c133a6a9003ef1b8554c7be8029a458124bffb809852115f78a7f0e1bf',
 'compiler.controller':'5ca317f70381a82b4ec0e8ae3903390fda4bb887af9873b74f4a9767f56bf338',
 'compiler.edgeHost':'44b70011a799b11ac9b19faebe38f6b2e8572887a87a3363c00de47101f011da'
};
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
const reviewed=new Set([...Object.values(compactLayouts),...Object.values(changed).map(([,layout])=>layout),...inventoryPort.layouts]);
// Operators in these rules are reviewed with the digest of the whole rule.
export const reviewedRule=port=>port.layouts?.length===1&&reviewed.has(port.layouts[0]);
export function checkCompactServices(rows){
 assert.deepEqual(rows.at(-1),inventoryPort,'Unexpected final service');
 assert.equal(digest(rows.map(row=>[row.service??null,row.layouts??null])),serviceOrder,'Services differ from the reviewed image');
}
export function compactPorts(declared,rules){
 for(const [slot,[service,layout,change]] of Object.entries(changed)){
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
export function restoreNames(source,kernel){
 const rules=source.runtime.services;
 for(const [service,table] of Object.entries(names)){
   const back=Object.fromEntries(Object.entries(table).map(([long,short])=>[short,long]));
   assert.equal(Object.keys(back).length,Object.keys(table).length);
   const rule=rules[service],restored=rename(rule,back);
   assert.equal(canonical(rename(restored,table)),canonical(rule),'Ambiguous names in '+service);
   const rows=kernel.functions.filter(row=>row.service===service);
   assert.equal(rows.length,1);assert.deepEqual(rows[0].layouts,[digest(rule)]);
   rules[service]=restored;rows[0].layouts=[digest(restored)];
 }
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
