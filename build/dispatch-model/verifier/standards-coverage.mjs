// Check each model, port, controller change and its protected layout against the parent.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
export const coverageInstallation='bcf1e1ff0f8353c9d023c41e9d3dc90035698a2d86b79f1982ebc7d7f949bd58';
export const coverageLayouts={
 model:'c760d4849e2087d2cd356be1a0370cd874db53a4d1a842d6cf7f6fae512d6221',
 report:'6f35a378e8fe33942a21725e1cff06fce8acaf1036b38d3c7f993a0805bedd53'
};
export const witnessPolicyPort={type:1,derive:'projection',service:'compiler.validWitnessPolicy',kinds:'v',action:'return',context:[],
 dependencies:[],layouts:['e8e114e655b3a50707f607744621042b25fd64dc5bb6ba6314ed037cc0043aa6']};
export function checkCoverageInstallation(parent,source,oldLibrary,library){
 const expected=structuredClone(parent),lib=structuredClone(oldLibrary);
 for(const [slot,name,pin] of [[490,'compiler.modelInput',coverageLayouts.model],[657,'standards.report',coverageLayouts.report]]){
   assert.equal(lib.kernel.functions[slot].service,name);
   assert.equal(digest(source.runtime.services[name]),pin);
   expected.runtime.services[name].output=source.runtime.services[name].output;
   lib.kernel.functions[slot].layouts=[pin];
 }
 const {service,layouts}=witnessPolicyPort,validator=source.runtime.services[service];
 assert.equal(digest(validator),layouts[0]);
 expected.runtime.services[service]={action:'return',inputs:['policy'],output:validator.output};
 lib.kernel.functions[490].dependencies.push(service);
 assert.equal(lib.kernel.functions.length,827);lib.kernel.functions.push(structuredClone(witnessPolicyPort));
 expected.graph.authoring.verification.verification.maximumCount=2147483647;
 const previous='Number.isSafeInteger(row[key])&&row[key]>0';
 assert.equal(lib.drivers.controller[4].split(previous).length,2);
 lib.drivers.controller[4]=lib.drivers.controller[4].replace(previous,previous+'&&row[key]<=contract.maximumCount');
 expected.library=source.library;
 assert.deepEqual(source,expected);assert.deepEqual(library,lib);
}
