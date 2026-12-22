import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
import {namedGuards} from './testnet-browser-guards.mjs';
export const resultInstallation='6e1d65a9fc914be80bc2a2ea57207132cb510288941c07478606ff18201dbb11';
export const resultLayouts={model:'356383f823f42e1840b539796f02cf21d840997cad78930601ab1c40c3f310bd',
 workspace:'f2bed09785dabfd183d21ea44e59af2e82653ce16c35959329d48c072faf4c06'};
export function sharedGuards(){
 const rules=namedGuards(),pair=(a,b)=>['samePresent',['result',...a.split('.')],['result',...b.split('.')]];
 rules.namedBuild.push(pair('successor.parentRevision','compiler.parentRevision'),
   pair('successor.checkpoint.baseSource','compiler.sourceBlake3'),
   pair('successor.checkpoint.resultSource','successor.sourceBlake3'),
   pair('successor.reviewSubject.bundleBlake3','successor.bundleBlake3'),
   pair('successor.kernel.sha256','successor.reviewSubject.kernelSha256'));
 return rules;
}
export function checkResultInstallation(parent,source,oldLibrary,library){
 const expected=structuredClone(parent),expectedLibrary=structuredClone(oldLibrary);
 Object.assign(expected.graph.authoring.browserGuards,sharedGuards());
 for(const [name,slot,layout] of [['compiler.modelInput',490,resultLayouts.model],['agent.workspace',602,resultLayouts.workspace]]){
   assert.equal(digest(source.runtime.services[name]),layout);
   assert.equal(expectedLibrary.kernel.functions[slot].service,name);
   expected.runtime.services[name].output=source.runtime.services[name].output;
   expectedLibrary.kernel.functions[slot].layouts=[layout];
 }
 expected.library=source.library;
 assert.deepEqual(source,expected);assert.deepEqual(library,expectedLibrary);
}
