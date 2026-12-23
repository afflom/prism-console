import {reviewProgram} from './browser-release.mjs';
import {browserGuardProgram} from './interfaces.mjs';
// Offline test approval bound to one development installation.
import assert from 'node:assert/strict';
export const installed='9574105c61f5a202128a08f58ca576796c41c69c0922954fc709d68e433e61c1';
export const pins={
 handoff:'80a6e952fcfc7fb97dd14832418c0aa0216021c9d8b73c8bb95d571977ea831f',
 controller:'8db36dfb25e0992537424451418003a46c50c9f99e1c27b8f759dec148e8922e',
 assetDocuments:'b308928161540367a9d582d8db3e0ed2dbba696d345a2a252350525daf997d17',
 editContract:'02180d3ed82da26b885260bb4defb6744abc456647fb753d1665f8a408aa87d7',
 formEdit:'90fb91a429fc3cea3912ff4a11c48ed0187dc64f5bbd204565889402afd7d1a2'
};
const fields=new Map([
 ['path','file','text'],['contentType','file','text'],['chunkCount','file','integer'],
 ['chunkIndex','chunk','integer'],['rawBytes','chunk','integer'],['blake3','chunk','text'],
 ['draftId','header','text'],['targetVersion','header','text']
].map(([field,record,dataType])=>['upload/'+field,{record,field,dataType}]));
export function resolveRecords(edits,prior={}){
 const result=structuredClone(prior);
 assert.ok(Array.isArray(edits)&&edits.length+Object.keys(result).length<=16);
 for(const e of edits){
   const {control,value}=e;
   assert.deepEqual(e,{op:'defineContract',control,value});
   assert.match(control,/^[a-zA-Z]{1,32}$/);
   assert.ok(!['constructor','prototype'].includes(control)&&!Object.hasOwn(result,control));
   assert.ok(Array.isArray(value)&&value.length>0&&value.length<=4&&new Set(value).size===value.length);
   const columns=value.map(k=>{assert.ok(fields.has(k));return {...fields.get(k)}});
   result[control]={type:'record',targets:value,columns,dependencies:[...new Set(columns.map(c=>c.record))]};
 }
 return result;
}
export function reviewRecords(parent,edits,prior){
 assert.equal(parent,installed);
 const approved=[
  {op:'defineContract',control:'PartReceipt',value:['upload/path','upload/chunkIndex','upload/rawBytes','upload/blake3']},
  {op:'defineContract',control:'DraftTarget',value:['upload/contentType','upload/chunkCount','upload/draftId','upload/targetVersion']}
 ];
 assert.deepEqual(edits,approved.slice(0,edits.length),'Unreviewed record');
 return resolveRecords(edits,prior);
}
export function uploadProgram(source){
 const catalog=source.graph.authoring;
 if(!catalog?.uploadChecks&&!catalog?.browserGuards)return '';
 const expected=[['equal','call','prism_workspace_draft'],['equal','arity',8],['same','part','index'],
   ['same','sequence','index'],['equal','assigned',false],['equal','encoding','string'],['maximum','characters',52000]];
 if(!catalog.browserGuards)assert.deepEqual(catalog.uploadChecks,expected);
 for(const [k,col] of fields)
   assert.deepEqual(catalog.fields[k],{type:'record',label:col.record+' / '+col.field,...col});
 const edits=Object.entries(catalog.contracts).filter(([,v])=>v.type==='record')
   .map(([control,v])=>({op:'defineContract',control,value:v.targets}));
 for(const [name,v] of Object.entries(resolveRecords(edits)))assert.deepEqual(catalog.contracts[name],v);
 if(catalog.browserGuards)return browserGuardProgram(catalog,expected,Boolean(source.runtime.handoffReview))+reviewProgram(source);
 return 'const uploadChecks='+JSON.stringify(expected)+';\n';
}
export function expectedRecords(contracts,header,uploads){
 return uploads.map(({arguments:a})=>{
   const file=header.artifactManifest.find(v=>v.path===a.path),chunk=file.chunks[a.chunkIndex];
   const facts={file,chunk,header},row={};
   for(const [name,spec] of Object.entries(contracts)){
     if(spec.type!=='record')continue;
     row[name]={};
     for(const target of spec.targets){
       const {record,field}=fields.get(target);
       row[name][field]=facts[record][field];
     }
   }
   return row;
 });
}
