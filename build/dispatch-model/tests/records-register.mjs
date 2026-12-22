import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {driverRegister} from '../verifier/driver-register.mjs';
const cases=[
 ['receipts-child','5a4e43a95709c237454474ffc3f47529d58da5b15213d399bb30a041c7816d99',8,139],
 ['manifest-child','99bd483e03fa6c5983cdc884e0cb3a42e0021afa10a2a8bb6e6e054a28e316b1',9,142],
 ['relation-child','125c8e2888d69f82bcb5a4e9b814a9c7f145a93d332ce79824fd6b1530435f61',10,154],
 ['context-parts-seed','fba564ab5297e647c757b522438a5369fa0b2edcd822d0ba10e465980c2beb67',10,154],
 ['records-seed','9574105c61f5a202128a08f58ca576796c41c69c0922954fc709d68e433e61c1',11,161],
 ['records-child','7db7692b9acdd14fdf912c598bc8ec9fdb2ae268eb878cdc63e35a43157efa94',11,161]
];
// Constrain the one-time installer to the reviewed application surface.
function compareParent(bundle){
 const older=JSON.parse(readFileSync('build/context-parts-seed.json'));
 const asset=(doc,name)=>JSON.parse(doc.assets['/artifacts/prism-'+name+'.json'].bodyText);
 const [base,next]=[older,bundle].map(doc=>asset(doc,'workspace-source'));
 const [lib,upgrade]=[older,bundle].map(doc=>asset(doc,'runtime-library'));
 for(const [slot,name] of [[562,'handoff'],[590,'controller'],[799,'assetDocuments'],[818,'editContract'],[820,'formEdit']]){
   const key='compiler.'+name;
   const old=lib.kernel.functions[slot];
   assert.equal(old.service,key);
   old.layouts=upgrade.kernel.functions[slot].layouts;
   base.runtime.services[key]=next.runtime.services[key];
 }
 lib.drivers.controller[4]=upgrade.drivers.controller[4];
 assert.ok(JSON.stringify(lib)===JSON.stringify(upgrade),'Unexpected changes to the runtime library');
 base.library=next.library;
 const ui='/artifacts/console-ui-model.json';
 const strip=n=>{
   const doc=n.models[ui].document;
   let deleted=0;
   JSON.stringify(doc,(k,v)=>{
     if(v?.attributes?.label==='Shared edit contracts'){
       v.children=v.children.filter(opt=>{
         if(opt.attributes?.value!=='defineContract/record')return true;
         deleted++;return false;
       });
     }
     return v;
   });
   assert.equal(deleted,1);
 };
 strip(next);
 const author=next.graph.authoring;
 const extras=Object.keys(author.fields).filter(k=>!Object.hasOwn(base.graph.authoring.fields,k));
 assert.equal(extras.length,8);
 for(const key of extras){
   assert.ok(key.startsWith('upload/'));
   assert.equal(author.fields[key].type,'record');
   delete author.fields[key];
 }
 delete author.uploadChecks;
 const schema=g=>g.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineContract').then.properties.value;
 const added=schema(next.graph);
 assert.deepEqual(added.items.enum.splice(-8),extras);
 assert.deepEqual(added.allOf.pop(),{if:{contains:{enum:extras}},then:{items:{enum:extras}}});
 added.description=schema(base.graph).description;
 assert.ok(JSON.stringify(base)===JSON.stringify(next),'Unexpected changes to workspace models');
}
let prior;
for(const [name,expected,sections,rows] of cases){
 const bundle=JSON.parse(readFileSync('build/'+name+'.json'));
 if(name==='records-seed')compareParent(bundle);
 const result=driverRegister(bundle);
 const {outputs,definitions,operations}=result;
 assert.equal(result.bundleSha256,expected);
 assert.deepEqual([outputs.length,definitions.length],[sections,rows]);
 for(const {operation,consumers} of operations)
   assert.deepEqual(consumers,definitions.filter(row=>row.operations.includes(operation)).map(x=>x.id).sort());
 if(sections>=9){
   const read=id=>definitions.find(x=>x.id===id);
   assert.deepEqual(read('draftFiles.contract.PartSequence').references,['manifest/order','manifest/size']);
   const asset=bundle.assets['/manager-app.js'],original=asset.bodyText;
   asset.bodyText=original.replace('Private file check failed','Changed file check');
   assert.throws(()=>driverRegister(bundle),/Mismatch in driverModel/);
   asset.bodyText=original;
   if(sections>=10){
     assert.deepEqual(read('checkPrivateRelations.contract.LibraryAgreement').dependencies,['plan','receipt']);
     const model=bundle.assets['/artifacts/prism-workspace-source.json'],src=JSON.parse(model.bodyText);
     if(sections===11){
       const saved=model.bodyText;
       assert.deepEqual(read('uploadChecks.required.2').references,['part','index']);
       const other=JSON.parse(saved);
       other.graph.authoring.uploadChecks.at(-1)[2]++;
       model.bodyText=JSON.stringify(other);
       assert.throws(()=>driverRegister(bundle),{code:'ERR_ASSERTION'});
       if(name==='records-child'){
          const typed=JSON.parse(saved);
          typed.graph.authoring.contracts.PartReceipt.columns[0].dataType='integer';
          model.bodyText=JSON.stringify(typed);
          assert.throws(()=>driverRegister(bundle),{code:'ERR_ASSERTION'});
       }
       model.bodyText=saved;
     }
     src.graph.authoring.contracts.ParentSource.inputs[0].field='sourceBlake3';
     model.bodyText=JSON.stringify(src);
     assert.throws(()=>driverRegister(bundle),{code:'ERR_ASSERTION'});
   }
 }
 if(name==='records-child'){
   assert.deepEqual(outputs,prior);
   writeFileSync('build/records-register.json',JSON.stringify(result,null,2)+'\n');
 }
 prior=outputs;
 console.log(name,outputs.length,'sections,',definitions.length,'definitions');
}
