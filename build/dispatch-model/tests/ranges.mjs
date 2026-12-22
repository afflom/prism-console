import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {rangeExamples as examples} from '../verifier/ranges.mjs';
import {numericFields,lexicalExamples} from '../verifier/lexemes.mjs';
import {layout,pathExamples,sequenceExamples} from '../verifier/path-layout.mjs';
const services=['compiler.rangePlan','compiler.rangeFields','compiler.rangeLayout','compiler.byteSequence'];
import {loadHost} from './runtime.mjs';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const kernel=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
import {spans} from '../verifier/spans.mjs';
const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
const expected=structuredClone(kernel);
expected.pages+=25;
spans(expected,source);
const links={},scope=new Set(['asciiSpan','byteDifference','difference','joinRange','equalAscii','prefix','copy','locate','skip','tail','equal',
 'contains','includes','searchText','searchBytes','boundedText','boundedBytes','caseFold','textList','abort','findAscii','textSuffix','hexEncode','digestToken','checksum','writeDecimal','formDecode','unsignedCounter','replaceText','patchAdvance','ordinal','compareOrdinal','readFrameLength','readSectionLength']);
for(const [i,f]of kernel.functions.entries()){
 if(f.derive==='span'||f.derive==='lexicon')links[f.name??f.relation]=kernel.imports.length+i;
 if(f.derive==='span'&&source.runtime.spans[f.name].onFailure==='abort')scope.add(f.name);
}
for(const name of ['containsAlternative','matchesAlternative','skipTrivia','skipArguments','dottedOctets','componentName','releaseVersion','readToken','nextToken'])scope.add(name);
for(const name of ['emitName','emitCount','emitInteger','emitBytes','emitSection','emitSize','expectInteger','writeFrameLength','writeConstant','writeSection'])scope.add(name);
for(const name of ['queryBinding','queryVariable','queryText','querySelection','selectionFields','pageLimit','ownerHandle'])scope.add(name);
for(const name of ['operator','markupField','privateAuthority','resourcePath','operatorPath'])scope.add(name);
for(const name of ['portableModule','digestHex','digestBytes','digestBlock'])scope.add(name);
assert.equal(scope.size,79);
assert.deepEqual(scope,new Set(Object.keys(source.runtime.spans)));
const bits=Object.fromEntries(source.runtime.lexicon.classes.map(({id},i)=>[id,1<<i]));
const convert=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:18<<20});
const wat=convert('print',Buffer.from(bundle.wasmBase64,'base64')).toString();
const exports=services.map(name=>{
 const slot=kernel.functions.findIndex(f=>f.service===name);
 assert.ok(slot>=0);return '(export "'+name+'" (func '+(kernel.imports.length+slot)+'))';
});
const inspect=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+exports.join('\n')+')');
for(const portable of [false,true]){
 const env=host.createHostEnv();
 const compiled=portable?{parsed:host.parseWasmPortable(inspect)}:await host.compileKernel(inspect);
 const instance=await host.instantiateKernel(compiled,env.imports);
 env.attach(instance);
 const rows=examples(),frame=880000;
 const scratch=(expected.pages-1)*65536+6*256;
 for(const [i,fn] of kernel.functions.entries()){
   if(fn.derive!=='span')continue;
   const {locals,body}=expected.functions[i];
   const want=scope.has(fn.name)?{locals:locals.length,body:body.trim().replace(/\s+/g,' ')}:{};
   rows.push(['rangePlan',[fn,layout(fn.name,source.runtime.spans[fn.name],bits,source.runtime.spans.operator.literal).parameters??numericFields(fn.name,source.runtime.spans[fn.name],bits),links,scratch],want]);
 }
 assert.equal(rows.length,95);
 const edited=structuredClone(source),reference=structuredClone(kernel);
 const limits={ownerHandle:{maximum:21,capacity:79},pageLimit:{capacity:132000,digits:6},queryVariable:{limit:32},
   querySelection:{capacity:154320},selectionFields:{maxDepth:7},emitName:{maximum:57},caseFold:{maxBytes:73},hexEncode:{maxBytes:157},ordinal:{readLimit:317},unsignedCounter:{capacity:511},
   textSuffix:{capacity:127},replaceText:{capacity:712},boundedBytes:{capacity:312}};
 for(const [name,change]of Object.entries(limits))Object.assign(edited.runtime.spans[name],change);
 reference.pages=expected.pages;
 spans(reference,edited);
 for(const [name]of Object.entries(limits)){
   const index=kernel.functions.findIndex(f=>f.derive==='span'&&f.name===name);
   const {locals,body}=reference.functions[index];
   assert.notEqual(expected.functions[index].body,body);
   rows.push(['rangePlan',[kernel.functions[index],edited.runtime.spans[name],links,scratch],{locals:locals.length,body:body.trim().replace(/\s+/g,' ')}]);
 }
 for(const [name,rule]of Object.entries({formDecode:{escape:'!',space:'+'},hexEncode:{maxBytes:'87'},ordinal:{readLimit:-1},
    unsignedCounter:{capacity:0.5},replaceText:{capacity:[]}}))rows.push(['rangePlan',[{name},rule,links,scratch],name==='formDecode'?'INVALID_FORM_ALPHABET':'EXPECTED_UNSIGNED_INTEGER']);
 assert.equal(rows.length,113);
 rows.push(...lexicalExamples());
 for(const fn of kernel.functions.filter(f=>f.derive==='span')){
   const arg=source.runtime.spans[fn.name];
   rows.push(['rangeFields',[fn.name,arg,bits],numericFields(fn.name,arg,bits)]);
 }
 for(const [name,patch,error]of [['querySelection',{escape:'!'},'INVALID_QUERY_SELECTION'],['selectionFields',{alias:';'},'INVALID_SELECTION_FIELDS'],['ownerHandle',{trim:'@'},'INVALID_OWNER_HANDLE']]){
   rows.push(['rangeFields',[name,{...source.runtime.spans[name],...patch},bits],error]);
 }
 assert.equal(rows.length,225);
 rows.push(...pathExamples());
 for(const fn of kernel.functions.filter(f=>f.derive==='span')){
   const args=[fn.name,source.runtime.spans[fn.name],bits,source.runtime.spans.operator.literal];
   rows.push(['rangeLayout',args,layout(...args)]);
 }
 for(const [key,want]of sequenceExamples())assert.deepEqual(env.get(instance.exports['compiler.byteSequence'](env.alloc(key))),want);
 assert.equal(rows.length,333);
 const {memory}=instance.exports;
 const view=new DataView(memory.buffer),word=i=>view.getUint32(frame+i,true);
 for(const [i,[key,args,want]]of rows.entries()){
   view.setUint32(frame,0xffffffff,true);
   view.setUint32(frame+4,0xffffffff,true);
   instance.exports['compiler.'+key](frame,...args.map(arg=>env.alloc(structuredClone(arg))));
   const got=word(0)?Buffer.from(memory.buffer,word(0),word(4)).toString():env.get(word(4));
   if(i>=16&&got?.body)got.body=got.body.trim().replace(/\s+/g,' ');
   assert.deepEqual(got,want,'range decision '+i);
 }
 console.log(portable?'Portable':'Native',rows.length+sequenceExamples().length,'independent range checks');
}
