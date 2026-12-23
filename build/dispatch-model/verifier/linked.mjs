import {partPins} from './relations.mjs';
// The reference assembler still emits explicit reviewed calls. Independently
// require the named contracts in the model to select exactly those functions.
import {isCore,catalogDigest,catalogFor,corePins,binaryLinks} from './core.mjs';
import {writerPin,componentPin} from './assembly-rules.mjs';
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
export const linkedPins={
 valuesInput:'79d4c2b231d6571ea285874dd40b4552cd84b3a1f993b5c5d39b44006e41fe73',
 valuesCatalog:'90f3934b54387dfe35d4614c9184551528aa8247b8ac8eedde3deebcab3aedf1',
 valuesPlans:'0f603993f94b8acdbb918e803f98db2f9c73f88a10b2d61bb3f93089fbe58211',
 diagnosticCatalog:'02bf4a6c155096f91c7cee84d05e3dd15e3e935e221959415e1a78877d17ed0d',
 emitter:'cdc8821db1276bee8d130ca7b65d68abe8217fdf9b67337ed00e10312fdcb804',
 resolver:'ab81f5213f8fe7c0f426fd7e699cf8b7cc2fea5750f8822f48ab1af1057e72f1',
 catalog:'8446a8cf8a06978422dae21949b54cf2274cdb2f5423f10a83a0eb56039f5940',
 plans:'48cc15b8d5031a4df468dc9e70f5fa50941b5944ef1d56fa89474af4deb99bc4',
 api:'7f976e7dd5cbdd1ebb3aa77292cd80743841b51478c544c3c14e7e252f1e27f5'
};
export const targets={digestHex:224,digestBytes:315,writeDecimal:228,sha256Format:276,hex64Format:242,blake3Format:275,
 findAscii:304,containsByte:326,matchesAlternative:43,containsAlternative:39,whitespace:71,nextToken:42,searchText:40,
 skip:110,upsert:162,unsignedCounter:218,hexEncode:301,locate:109,compareText:73,lookupTerm:45,reachableSubset:138};
export const providers={context:495,contracts:524,exports:508};
export function modelProviders(kernel){
 const table={};
 for(const [i,[key,target]] of Object.entries(Object.entries(providers))){
   const f=kernel.functions[target-kernel.imports.length];
   assert.deepEqual([f.service,f.action,f.kinds],['compiler.'+['agentContext','resourceContracts','moduleExports'][i],'result','pv']);
   table[key]={target,signature:'v',result:'checkedParts'};
 }
 return table;
}
export function verifyLinked(kernel,rules,diagnostic=false,values=false,writer=false,parts=false,modelInputLayout){
 if(values)assert.equal(digest(rules['compiler.modelInput']),modelInputLayout??(parts?partPins.modelInput:linkedPins.valuesInput));
 const resolver=rules['compiler.intrinsicBindings'],catalog=rules['compiler.intrinsicCatalog'];
 const core=isCore(writer);
 assert.equal(digest(resolver),core?corePins.resolver:linkedPins.resolver);
 assert.equal(catalogDigest(catalog),core?catalogFor(writer):writer==='components-trial'?componentPin:writer?writerPin:values?linkedPins.valuesCatalog:diagnostic?linkedPins.diagnosticCatalog:linkedPins.catalog);
 const ports=catalog.output.$let[1].$with[0].$data.ports;
 const named=Object.fromEntries(Object.entries(ports).filter(([name])=>name.startsWith('link.')));
 assert.equal(digest(named),core?corePins.api:linkedPins.api);
 assert.deepEqual(resolver.output.bindings[0],['declared',{$data:named}]);
 const resolved={};
 for(const [tag,id] of Object.entries(core?{...targets,...binaryLinks}:targets)){
   const key='link.'+tag;
   const {origin,derive,field,member,signature}=named[key];
   assert.equal(origin,'generated');
   const matches=kernel.functions.flatMap((fn,i)=>fn.derive===derive&&(!field||fn[field]===member)?[i]:[]);
   assert.deepEqual(matches,[id-kernel.imports.length],key);
   const target=kernel.functions[matches[0]];
   assert.deepEqual(kernel.types[target.type],signature);
   assert.ok(!target.body&&!target.fragments);
   resolved[key]=id;
 }
 return resolved;
}
