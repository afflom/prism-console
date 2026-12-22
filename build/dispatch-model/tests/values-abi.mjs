import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {sourcePath} from './runtime.mjs';
import {comparePlans} from './compare-plans.mjs';
const read=n=>JSON.parse(readFileSync('build/'+n+'-child.json'));
const evaluator=process.argv.includes('--evaluator');
const base=read(evaluator?'core':'diagnostics'),child=read(evaluator?'evaluator':'values');
const source=JSON.parse(base.assets[sourcePath].bodyText);
const fixtures=[];
function add(service,arg,error=null,override){
 fixtures.push({service,key:'$model',arg,error,override,real:true});
}
for(const [service,rule] of Object.entries(source.runtime.services)){
 if(service==='compiler.intrinsicCatalog')continue;
 const keys=new Set(Array.from(JSON.stringify(rule).matchAll(/"\$model":"([^"]+)"/g),m=>m[1]));
 for(const key of keys)add(service,key);
}
for(const key of ['appExports','publicContracts','operatingContext']){
 assert.ok(fixtures.some(f=>f.arg===key));
 const service=fixtures.find(f=>f.arg===key).service;
 add('wrong.service',key,'UNKNOWN_PROJECTION_MODEL');
 add(service,key,'ARRAY_REQUIRED',{});
}
add('resource.resolve','operatingContext','INVALID_AGENT_CONTEXT',{models:{...source.models,'/mcp-manifest.json':{machineJourneys:[]}}});
add('resource.resolve','publicContracts','INVALID_RESOURCE_FIELD',{models:source.models,runtime:{resources:{...source.runtime.resources,fields:[...source.runtime.resources.fields,'uri']}}});
add('app.compile','appExports','INVALID_APP_EXPORT',{runtime:{services:{'app.module':{output:{constants:[]}}}}});
add('resource.resolve','constructor','UNKNOWN_PROJECTION_MODEL');
await comparePlans(base,child,fixtures,source);
