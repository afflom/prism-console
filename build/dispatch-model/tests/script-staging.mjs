// Inspect the delivered scripts, including interior chunks, before a signed
// transaction rehearsal. This is an offline kernel check with no ledger.
import assert from 'node:assert/strict';
import {partitionLengths} from '../verifier/browser-release.mjs';
import {stagedBytes} from '../verifier/uorc.mjs';

function part(path,asset,bytes,index,total){
 const {chunks}=stagedBytes(path,asset.contentType,bytes,38000,index,total);
 assert.equal(chunks.length,1);
 const statement=JSON.parse(Buffer.from(chunks[0].payloadBase64,'base64'));
 return {path,index,total,statement};
}

export function scriptStatements(bundle){
 const doc=name=>JSON.parse(bundle.assets['/artifacts/'+name+'.json'].bodyText);
 const table=doc('uorc-rule-table-v1');
 const partitions=doc('prism-workspace-source').graph.authoring?.partitions;
 const rows=[];
 for(const [path,asset] of Object.entries(bundle.assets)){
   if(!path.endsWith('.js'))continue;
   assert.equal(typeof asset.bodyText,'string',path);
   const raw=Buffer.from(asset.bodyText);
   const protectNames=path==='/manager-app.js'&&partitions?.files.some(f=>f.path===path);
   const sizes=partitionLengths(path,raw,38000,false,protectNames);
   let offset=0;
   for(const [index,size] of sizes.entries()){
     const bytes=raw.subarray(offset,offset+size);
     rows.push(part(path,asset,bytes,index,sizes.length));
     offset+=size;
   }
   assert.equal(offset,raw.length);
 }
 // A syntactically valid interior chunk can still violate JS admission.
 // Keep this refusal separate from the actual distribution.
 const path='/manager-app.js';
 const control=part(path,bundle.assets[path],Buffer.from('const lookup = new RegExp("x");'),1,3);
 return {table,rows,control};
}

export function checkScriptStatements({table,rows},env,exports){
 const failures=[];
 const base=800000,policy=env.alloc(table);
 for(const {path,index,total,statement} of rows){
   const input=env.alloc(statement);
   new DataView(exports.memory.buffer).setUint32(base,0xffffffff,true);
   exports['admission.stage'](base,input,policy);
   const data=new DataView(exports.memory.buffer);
   const ptr=data.getUint32(base,true),length=data.getUint32(base+4,true);
   if(!ptr)continue;
   assert.ok(length&&ptr+length<=data.byteLength,'Invalid stage diagnostic');
   failures.push({path,index,total,code:Buffer.from(data.buffer,ptr,length).toString()});
 }
 return failures;
}
