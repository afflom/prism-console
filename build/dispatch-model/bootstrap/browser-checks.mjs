import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Each term belongs to the model. Only the fixed summaries port can
// obtain the snapshot. Expressions cannot supply requests or selectors.
export function installBrowserChecks(source,lib){
 const measurements=source.models['/artifacts/console-ui-model.json'].browserMeasurements;
 assert.deepEqual(measurements.versions,['summaries',{clean:['and','ok',['bool','result'],['excludes','body','1.34.0']]}]);
 measurements.versions=JSON.parse(readFileSync(new URL('../models/summary-measurement.json',import.meta.url)));
 const parts=lib.drivers.controller;
 const at=parts.findIndex(x=>typeof x==='string'&&x.includes('function browserSamples('));
 assert.ok(at>=0);
 function change(before,after){
   assert.equal(parts[at].split(before).length,2,before);
   parts[at]=parts[at].replace(before,()=>after.replaceAll('\n',''));
 }
 change('return{ok:r.ok,body,result:r.ok&&JSON.parse(body).result};',
   `const {result,error}=r.ok?JSON.parse(body):{},expected=(await read('/mcp-snapshot.json')).prismSummaries;
return{ok:r.ok,body,result,error,expected};`);
 change('const[op,path,arg]=expr,value=project(data,path);switch(op){',
   `const[op,path,arg]=expr;
if(op==='and'){
if(expr.length<3)throw Error('Missing conjunction operands');
for(let i=1;i<expr.length;i++)if(!project(data,expr[i]))return false;
return true;
}
if(expr.length!==(['text','string','bool','not','digest','list','canonical'].includes(op)?2:3))throw Error('Invalid measurement operands');
const value=project(data,path);
switch(op){`);
 change("case 'and':return !!value&&!!project(data,arg);",
   "case 'list':return Array.isArray(value)&&value.length>0;case 'canonical':return canonJsonStr(value);");
 change("case 'same':return value===project(data,arg);","case 'same':return value!==undefined&&value===project(data,arg);");
}
