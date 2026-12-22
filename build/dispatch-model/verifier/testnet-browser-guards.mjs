import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {digest} from './lowering.mjs';
export const guardInstallation='4cafdab46e68c5ccb6e09adadf5ceb56930ff47bd7de0e67f965291f89789aaf';
export const guardController='04b11cefd6360ff37108e9da2627622ea8b14691d21b3abe3b028a1f7e50c580';
const path=field=>field.split('.');
const same=(result,expected)=>['samePresent',path(result),path(expected)];
const fixed=(field,value)=>['equal',path(field),value];
function receipt(type){
 return [fixed('result.type',type),fixed('result.releaseReady',false),
   ...['name','owner'].map(key=>same('result.'+key,key)),
   same('result.head','selected.head'),same('result.reference','selected.selected.reference')];
}
export function namedGuards(){
 return {namedObservation:[...receipt('prism.testnet.instance-observation.v1'),same('result.instance','selected.selected.instance'),
   same('result.subject.bundleBlake3','result.instance')],
 namedBuild:[...receipt('prism.testnet.workspace-build.v1'),same('result.compiler.bundleBlake3','selected.selected.instance'),
   fixed('result.successor.generated',true),fixed('result.successor.releaseReady',false),
   same('result.successor.baseSource','result.compiler.sourceBlake3'),same('result.successor.kernel.sha256','result.successor.bundle.manifest.sha256'),
   same('result.successor.sourceBlake3','result.successor.bundle.manifest.sourceBlake3')]};
}
export function checkGuardInstallation(parent,source,oldLibrary,library){
 const expected=structuredClone(parent),expectedLib=structuredClone(oldLibrary);
 Object.assign(expected.graph.authoring.browserGuards,namedGuards());
 const name='compiler.controller',rule=source.runtime.services[name];
 assert.equal(digest(rule),guardController);
 expected.runtime.services[name].output=rule.output;
 assert.equal(expectedLib.kernel.functions[590].service,name);
 expectedLib.kernel.functions[590].layouts=[guardController];
 const handler=library.drivers.controller[4];
 assert.equal(createHash('sha256').update(handler).digest('hex'),'116ae4652c43b6f7b3f7a786c6d3632a95a9a98f3c9dd9f3e882e11273b6a86c');
 expectedLib.drivers.controller[4]=handler;
 expected.library=source.library;
 assert.deepEqual(source,expected);assert.deepEqual(library,expectedLib);
}
