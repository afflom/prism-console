import {uploadProgram} from './upload-records.mjs';
import {relationProgram} from './relations.mjs';
// Independent development policy. None of these bindings is supplied by
// the private draft or treated as a publisher approval.
import assert from 'node:assert/strict';
export const installed='80160136300795078fd4562a012778100dd6aa18c7778d01440b9555af7619db';
export const pins={
 controller:'748d6e2af0110c9cbc37913ad80d2bc467df46abda77ff012570539499182b06',
 handoff:'70578dac8ab5c71bd04f7bf241feaf3f440d8cb6d934a71a35fae2205be5df93',
 assetDocuments:'86d49312b9962a0b5548a23251cf7a39485ad55197ae75f31ab8c6b6c1aa8a6e',
 formEdit:'fc05f2bd8d592b271f72bf9495042f6900d5ad7679255a667eb5eeed8087fe32'
};
const checks=new Map([
 ['manifest/path',"typeof row?.path==='string'&&row.path.length>0"],
 ['manifest/count','Array.isArray(row.chunks)&&row.chunkCount>0&&row.chunkCount===row.chunks.length'],
 ['manifest/media',"typeof row.contentType==='string'&&row.contentType.length>0"],
 ['manifest/order','row.chunks.every((c,n)=>c?.chunkIndex===n)'],
 ['manifest/size','row.chunks.every(c=>Number.isSafeInteger(c?.rawBytes)&&c.rawBytes>0)'],
 ['manifest/total','Number.isSafeInteger(row.rawBytes)&&row.rawBytes>0&&row.chunks.every(c=>Number.isSafeInteger(c?.rawBytes)&&c.rawBytes>0)&&row.rawBytes===row.chunks.reduce((n,c)=>n+c?.rawBytes,0)'],
 ['manifest/digest',"typeof row.blake3==='string'&&row.blake3.length===71&&row.chunks.every(c=>typeof c?.blake3==='string'&&c.blake3.length===71)"]
]);
export function resolveRules(edits){
 assert.ok(Array.isArray(edits)&&edits.length<=16);
 const rules={};
 for(const edit of edits){
   const {control,value}=edit;
   assert.deepEqual(edit,{op:'defineContract',control,value});
   assert.match(control,/^[A-Za-z]{1,32}$/);
   assert.ok(!['prototype','constructor'].includes(control)&&!Object.hasOwn(rules,control));
   assert.ok(Array.isArray(value)&&value.length>0&&value.length<=4&&value.length===new Set(value).size);
   assert.ok(value.every(id=>checks.has(id)));
   rules[control]={type:'manifest',targets:[...value]};
 }
 return rules;
}
export function fileProgram(source){
 const catalog=source.graph.authoring;
 if(!catalog?.fields?.['manifest/path'])return '';
 const edits=Object.entries(catalog.contracts).filter(([,row])=>row.type==='manifest').map(([control,row])=>({control,value:row.targets,op:'defineContract'}));
 const selected=resolveRules(edits);
 for(const [key,spec] of Object.entries(selected))assert.deepEqual(catalog.contracts[key],spec);
 const deps=['manifest/path','manifest/count','manifest/media',...Object.values(selected).flatMap(rule=>rule.targets)];
 for(const id of deps)assert.equal(catalog.fields[id]?.type,'manifest');
 return ['function draftFiles(manifest){','const entries=new Map();',
   "requireMatch(Array.isArray(manifest)&&manifest.length>0,'Missing revision manifest.');",
   'for(const row of manifest){',
   ...deps.map(id=>'requireMatch('+checks.get(id)+',"Private file check failed · '+id+'");'),
   "requireMatch(!entries.has(row.path),'Repeated or absent file path.');",
   'entries.set(row.path,row);','}','return entries;','}',''].join('\n');
}
export function manifestProgram(source){
 return fileProgram(source)+relationProgram(source)+uploadProgram(source);
}
