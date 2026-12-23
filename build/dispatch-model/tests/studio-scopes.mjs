// Pass one or more built images. Only the mapped services are compared.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {digest} from '../verifier/lowering.mjs';
import {reviewStudioScopes} from '../verifier/studio-scopes.mjs';

const files=process.argv.slice(2);
assert.ok(files.length,'Pass a Studio image');
for(const file of files){
 const bytes=readFileSync(file),{assets}=JSON.parse(bytes);
 const {services}=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
 const {functions}=JSON.parse(assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
 const service='admission.delta',rule=services[service];
 const original=structuredClone(rule);
 const {restored,declarations,reads}=reviewStudioScopes(services,functions);
 assert.deepEqual([restored.size,declarations,reads],[161,433,2199]);
 assert.deepEqual(rule,original);
 const row=functions.find(entry=>entry.service===service);
 assert.throws(()=>reviewStudioScopes(services,[...functions,row]),/Expected one projection/);
 function refuse(change,expected,update=true){
   const changed=structuredClone(rule);
   change(changed);
   const rows=functions.map(entry=>entry===row&&update?{...row,layouts:[digest(changed)]}:entry);
   assert.throws(()=>reviewStudioScopes({...services,[service]:changed},rows),expected);
 }
 const literal=r=>{r.output.$transition[0].imperativeKeys='operations'};
 refuse(literal,/Wrong layout/,false);
 refuse(literal,/Changed Studio projection/);
 const bindings=r=>r.output.$transition[1].$let;
 refuse(r=>{bindings(r)[0][1]={$input:'l'}},/Unbound local/);
 refuse(r=>{bindings(r).unshift(['l',null])},/Repeated declaration/);
 console.log(createHash('sha256').update(bytes).digest('hex'),restored.size,declarations,reads,'five refusals');
}
