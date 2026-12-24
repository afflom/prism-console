// Dedicated development trust roots for the core assembler only. No release
// path accepts these in place of a published parent or runtime evidence.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
export const corePins={
 catalog:'682cd80c1a38ce90e09ec280eb99103d83b9e15220123deb19771cbde070d872',
 resolver:'fd7cd5dad248639b4ef7f06fa2bec120c15771496270908d58f7962284e068a9',
 api:'23867472ecb0cb678c6d96026a9cdff4a64bf73d8fd14a96a3730c0051e9f352',
 model:'496085c86437ce05d588b781e127a882079eb4333032c8177fee6e10fa34e876'
};
export const binaryLinks={emitBytes:549,emitSection:551,emitSize:552,emitName:553,emitCount:554,emitInteger:558};
export const calls={unsigned:480,contentId:520,assemblyText:561,writeTypes:562,countOperand:564,signedOperand:565,hexOperand:566,
 deniedHost:550,commandModule:555,componentInterfaces:559};
export function corePort(kernel,rules){
 const service='compiler.assembleImage',definition=rules[service];
 assert.equal(digest(definition),corePins.model);
 for(const [name,id] of Object.entries(calls)){
   const f=kernel.functions[id-31];
   assert.equal(f.derive,'projection');
   assert.equal(f.service,'compiler.'+name);
 }
 return {slot:559,type:12,definition,port:{service,kinds:'pvvvvvv',action:'assembleImage',context:[],dependencies:[],layouts:[corePins.model]}};
}

export const evaluatorPins={
 catalog:'08c2bba558ca4dacab4b4b78d4c51ff6646dfc0f3dbb797eaeb9b6c1c57c0091',
 model:'346cf3f85cdbb4a155f66d00acc26337244a2d0accf8203a48a55e2680af1b8c'
};
export const evaluatorCalls={expression:473,emitLiteral:476,emitFields:477,unsigned:480,emitSpan:481,temporary:484,expandPlan:486,
 validKey:498,bindRow:499,auditRules:500,resolveSubjects:514};
export const isCore=profile=>['core-trial','evaluator-trial'].includes(profile);
// The combined image carries the same catalog, except for the plan of the
// interpreter: it can also run named parts. This is its digest with every part
// written out. It stands for the reviewed catalog in the checks of the image.
export const combinedCatalog='2660512b99ffa59fc092b104f2220b31a5f36657733df55ee696ba8209534223';
export const catalogLayout=found=>found===combinedCatalog?evaluatorPins.catalog:found;
export const catalogDigest=rule=>catalogLayout(digest(rule));
export const catalogFor=profile=>profile==='evaluator-trial'?evaluatorPins.catalog:corePins.catalog;
export function evaluatorPort(kernel,rules){
 const service='compiler.expandPlan',definition=rules[service];
 assert.equal(digest(definition),evaluatorPins.model);
 for(const [name,id] of Object.entries(evaluatorCalls)){
   const f=kernel.functions[id-31];
   if(name==='expandPlan'){assert.equal(f.type,4);continue}
   assert.equal(f.derive,'projection');assert.equal(f.service,'compiler.'+name);
 }
 return {slot:455,type:4,definition,port:{service,kinds:'ppvp',action:'expandPlan',context:[],dependencies:[],layouts:[evaluatorPins.model]}};
}
