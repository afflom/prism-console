import {releasePartGuards} from './handoff-part-read.mjs';
import {editedGuards} from './testnet-receipt-editor.mjs';
import {sharedGuards} from './testnet-result-model.mjs';
import {namedGuards} from './testnet-browser-guards.mjs';
import {tableText} from './handoff-review.mjs';
// Reviewed development installation. Only sanctioned input bindings can
// introduce draft or release data into a read-only calculation.
import assert from 'node:assert/strict';
export const interfaceSeed='f287ee3b6a4acf9d64e350bdcc47a99593ea30fe8bb80611ff53569c2512d04c';
export const interfacePins={
 handoff:'f2e985ad77c03298590530d64e90ed3618483a0543a0a71239d9fb3626b02a9e',
 editOne:'2d51018d1af9bfad78f6349beac1f4c518e5a1333717e59b6a8bcee9306ae1b0',
 controller:'d0b12922a67346ac7570feaf8f7c58582582a4620b5b5d136e9d965bbb58caf1',
 workspace:'2ed72e1b8584eb590b3c20edee72b5fd6bd6e0f3fc531fadb0b493f923296f70',
 compiled:'f1bb3cd776793e98c53045f161ba4a09fc143f5d08920dfcc773f7a7bcfb2436',
 assetDocuments:'27e6caa53a1472e848d7be7c0caff924f9452e9cfb45353bfac96af157e99f2f',
 formEdit:'bd502379e912ffb6535673d724ce826f3edbe73bd33d40f4a504dfdb0a223afd',
 composeReceipt:'28872131281a851ea5c282aa49c3bebb8eb7b0fe94dc280ef11a5c6d4a5cd6a2',
 previewReceipt:'d02bbf0bd33ca6a24af3147cab50365f694be5819ffc2620c041200df2d9d58a'
};
export function inputsFor(scope,original){
 assert.ok(['receipt','draft','handoff','testnet'].includes(scope));
 const fields=new Map([...original].filter(([k])=>scope==='receipt'||k.startsWith('number.')));
 for(const [k,n] of Object.entries({eight:8,sixteen:16,thirtyTwo:32,sixtyFour:64,onePage:4096,partBytes:32000}))
   fields.set('number.'+k,['integer',n]);
 const select=(type,...names)=>{
   for(const k of names)fields.set(scope+'.'+k,[type,{$get:[{$input:'entry'},k]}]);
 };
 if(scope==='testnet')select('integer','versions','rejections');
 if(scope==='draft'){select('integer','edits','bytes');select('text','first','source','result')}
 if(scope==='handoff'){select('integer','edits','parts','files','operations');select('text','summary','target','version')}
 return fields;
}
export function browserGuardProgram(catalog,upload,compact=false){
 const guards={upload,
  handoff:[['equal','name','prism_workspace_draft'],['equal','arity',12],['equal','hasUploads',true],['equal','hasRecords',true],
    ['same','records','parts'],['same','count','parts'],['greater','count',0]],
  pending:[['equal','failed',true],['equal','code','REVISION_PENDING'],['equal','action','save_revision']],
  saved:[['equal','code','REVISION_PENDING']]};
 if(Object.hasOwn(catalog.browserGuards,'namedObservation')){
   const prior=namedGuards();
   Object.assign(guards,catalog.testnetReceiptFields?editedGuards(catalog):catalog.browserGuards.namedBuild?.length===prior.namedBuild.length?prior:sharedGuards());
 }
 if(Object.hasOwn(catalog.browserGuards,'releasePart'))Object.assign(guards,releasePartGuards());
 assert.deepEqual(catalog.browserGuards,guards);
 assert.ok(!Object.hasOwn(catalog,'uploadChecks'));
 if(compact)return tableText('guards',catalog.browserGuards);
 const field=k=>Array.isArray(k)?'facts'+k.map(part=>'?.['+JSON.stringify(part)+']').join(''):'facts['+JSON.stringify(k)+']';
 const signs={same:'===',equal:'===',greater:'>',maximum:'<='};
 return 'const workspaceGuards={'+Object.entries(guards).map(([name,tests])=>
   JSON.stringify(name)+':facts=>true'+tests.map(([op,l,r])=>op==='samePresent'?'&&'+field(l)+'!=null&&'+field(l)+'==='+field(r):
   '&&'+field(l)+signs[op]+(op==='same'?field(r):JSON.stringify(r))).join('')+',').join('')+'};\n';
}
