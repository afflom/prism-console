// The two trust roots are reference recipe digests. The submitted model may
// choose a partition, never a port, dependency, or memory location.
import assert from 'node:assert/strict';
import {canonical} from './canonical.mjs';
import {digest} from './lowering.mjs';
const policies={
 'audit.rules.v1':{pin:'c764687041bc364b6bf088c35a29e483b00b0b7b20e1c07a1be684a29557ba96',parts:{checks:['require','emit'],control:['when','each'],delegates:['schema','descend','clientMetadata']},
   slot:469,service:'compiler.auditRules',property:'auditClauses',inputs:['compiler','rows','depth'],variable:'clauses'},
 'verification.subjects.v1':{pin:'6f8d2e9977d75a29ac42aa743ce5ecd05dcc88a5b12c6f3c95801151836d3d52',
  parts:{sources:['model','producer','output'],external:['evidence','client']},slot:483,service:'compiler.resolveSubjects',property:'verificationSubjects',
  inputs:['compiler','plan','layout'],variable:'selectors'},
 'catalog.media.v1':{pin:'1155ae50cbb4e45725db21ea7c017a3c79f5ad9c3a42a5f50bfae8578898e38f',
  parts:{recording:['encodingFormat','contentUrl','contentDigest']},slot:568,service:'compiler.publishMedia',property:'mediaColumns',
  inputs:['models','assets','version'],variable:'columns'},
 'application.render.v1':{pin:'b5c1f160f5863ebaf5e99732c11672df9ddc4bbea788b0861905816557fbce3d',
  parts:{views:['document','stylesheet'],programs:['cache','controller','edgeHost'],documents:['manifest','resource','abi']},
  slot:569,service:'compiler.renderTarget',property:'renderRoles',inputs:['target','fields','ui','library'],variable:'roles'}
};
export function publication(edit,runtime){
 assert.deepEqual(Object.keys(edit).sort(),['columns','contract']);
 assert.ok(Object.hasOwn(policies,edit.contract));
 const {pin,parts,slot,service,property,inputs,variable}=policies[edit.contract];
 const registry=runtime.services['compiler.installProjection'].output.$let[1][1].$get[0];
 const template=(registry.$data??runtime.projectionContracts)[edit.contract];
 assert.equal(digest(template),pin);
 assert.ok(Array.isArray(edit.columns));
 const all=Object.values(parts).flat();
 const from=edit.columns.map(key=>{
   assert.equal(typeof key,'string');
   if(Object.hasOwn(parts,key))return parts[key];
   assert.ok(all.includes(key));return [key];
 });
 assert.deepEqual(from.flat(),all);
 const {bindings,after,checks,result}=JSON.parse(canonical(template));
 const sections={$flatMap:{as:'section',select:{$input:'section'},where:true,from}};
 const definition={action:'result',inputs:['destination',...inputs],
   output:{bindings:[...bindings,[variable,sections],...after],checks,value:result}};
 if(slot===469){
   const binding={action:'result',context:[],dependencies:['compiler.validKey'],derive:'projection',kinds:'ppvi',
     observers:{plan:{result:'visitOperand',signature:'vv',target:479},visit:{result:'visitPlan',signature:'v',target:486}},
     service,type:4,layouts:[digest(definition)]};
   return {slot,property,definition,binding};
 }
 if(slot===483){
   const binding={action:'result',context:[],dependencies:['compiler.validKey'],derive:'projection',kinds:'ppvv',
    observers:{compile:{result:'compileBatch',signature:'v',target:473}},service,type:4,layouts:[digest(definition)]};
   return {slot,property,definition,binding};
 }
 const media=slot===568;
 const part=(target,signature)=>({result:'checkedParts',signature,target});
 const observers={cache:part(570,'vv'),controller:part(621,'vvv'),edge:part(620,'vv'),
   join:{result:'value',signature:'v0i',target:491},view:part(619,'vvv')};
 const binding={action:'result',context:[],dependencies:media?['compiler.byteSequence']:[],derive:'projection',kinds:media?'pvvv':'pvvvv',
   ...(!media?{observers}:{}),service,type:media?4:11,layouts:[digest(definition)]};
 return {slot,property,definition,binding};
}
