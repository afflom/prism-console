// Check the reviewed display fields against actual compiler edits. Read
// both model and projection from the same measured generation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {validateAccountProfile} from '../verifier/account-profile.mjs';
const bytes=readFileSync('build/measured-owner.json');
assert.equal(createHash('sha256').update(bytes).digest('hex'),'851727026f01ce4a4e0d2d55790ea32d7f2d2cc4bbd978e5387ab144db2e17d8');
const bundle=JSON.parse(bytes),ui='/artifacts/console-ui-model.json';
const profile=JSON.parse(bundle.assets[sourcePath].bodyText).models[ui].configuration.accountProfile;
assert.deepEqual(profile,JSON.parse(bundle.assets[ui].bodyText).configuration.accountProfile);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const fields={guest:'setAccountGuestLabel',dnd:'setDndLabel',streams:'setStreamsLabel',updates:'setUpdatesLabel',assistants:'setAssistantsLabel'};
const cases=[['é'.repeat(48),true],['🌞'.repeat(24),true],['3 > 2',true],['é'.repeat(48)+'x',false],
 ['🌞'.repeat(25),false],['x\x7fy',false],['x\ny',false],['<',false],['',false]];
for(const key of Object.keys(fields)){
 for(const [value,allowed] of cases.toReversed()){
   const edited=structuredClone(profile);
   edited.editable[key]=value;
   if(allowed)assert.equal(validateAccountProfile(edited),edited);
   else assert.throws(()=>validateAccountProfile(edited),assert.AssertionError);
 }
}
for(const portable of [false,true]){
 const send=await boot(host,wasmBytes,assets,portable);
 const edit=edits=>send({action:'rebuild_workspace',context:{view:'edit',expectedSource:bundle.manifest.sourceBlake3,edits}});
 const ops=Object.values(fields);
 for(const [value,allowed] of cases.toReversed()){
   const edits=ops.map(op=>({op,value}));
   if(allowed){
     const result=await edit(edits);
     assert.ok(!result.isError,result.structuredContent.code);
     assert.deepEqual(result.structuredContent.checkpoint.operations,edits);
   }else{
     for(const bad of edits){
       const result=await edit([bad]);
       assert.ok(result.isError,JSON.stringify(bad));
       assert.equal(result.structuredContent.code,'INVALID_EDIT_TEXT');
     }
   }
   console.log(portable?'portable':'native',ops.length,Buffer.byteLength(value),allowed);
 }
}
