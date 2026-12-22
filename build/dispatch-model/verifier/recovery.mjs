// Review authorization for one offline installation. Keep the public policy
// unchanged. Every allowed recovery reads one specific ledger entry.
import {bounds} from './policy.mjs';
import assert from 'node:assert/strict';
export const recoverySeed='045fc20c682978950c7d781bfd60278866866a64ae731cb376b1867fc6cebc15';
export const recoveryPins={
 'agent.workspace':'0e94cf56a9ff0085f6b196bb15798703bffd89c47fccad91285b92a7522714ad',
 'agent.permit':'8b26a79a936ea7b6b00c58bd4d783de3280a68e9df60349796987d44d65bfed8',
 'response.open':'593e4d08e59a7ae5b85db20287595cf007ac948e65410f63a3ee290b0080163a',
 'compiler.driverModule':'890eabac3caa0a13dd4014a40a8c384e5415cc9c55103975be508dc927bf0107'
};
export function recoveryBinding(source,installed=true){
 const input=source.runtime.services['compiler.driverModule'].output.$let[6][1].$reduce.from;
 if(input.$input==='catalog')return;
 const fixed=[{field:'found',value:true},{field:'sealed',value:true},{field:'durable',value:true},{field:'visibility',value:'private'}];
 const matching=['draftId','path','contentType','chunkIndex','chunkCount','contentBase64'].map(field=>({field,record:1,key:field}));
 const value=[...fixed,...matching,{field:'rekorUuid',record:1,key:'recordUuid'}];
 const program={name:'recoveredPrivatePart',arity:2,rows:[{operation:'receipt',value}],output:0,effect:false};
 const active={$any:['browserBindings','issuerBindings'].map(group=>({$equal:[{$input:'section'},group]}))};
 const list={$input:'catalog'};
 if(source.graph.authoring?.fields?.['ceiling/chunkCount']){
   assert.deepEqual(input,{$branch:[active,{$append:[list,{$first:[{$get:[{$input:'driverRequest'},'policies']},{$data:program}]}]},list]});
   const assets=source.runtime.services['compiler.assetDocuments'].output.$let;
   assert.deepEqual(assets.find(([k])=>k==='limits')[1].$reduce.initial,value);
   if(installed)value.push(...bounds(source));
   return program;
 }
 assert.deepEqual(input,{$branch:[active,{$append:[list,{$data:program}]},list]});
 return program;
}
export function authorizedEdits(parent,edits){
 assert.equal(parent,recoverySeed);
 const expected=[
   {op:'defineContract',control:'PartPosition',value:['upload/path','upload/chunkCount','upload/chunkIndex']},
   {op:'defineContract',control:'PartVersion',value:['upload/blake3','upload/targetVersion']}
 ];
 assert.deepEqual(edits,expected.slice(0,edits.length),'Unreviewed recovery edit');
}
