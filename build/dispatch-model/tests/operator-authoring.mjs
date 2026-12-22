import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {boot,loadHost} from './runtime.mjs';
import {installation,kernel,register,calculation} from './operator-authoring-inputs.mjs';
const read=name=>readFileSync('build/'+name+'-seed.json');
const sha=b=>createHash('sha256').update(b).digest('hex');
const seed=read('operator-authoring'),factor=read('factor'),base=JSON.parse(seed);
assert.equal(sha(seed),installation);
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
async function editor(bundle){
 const d=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const call=await boot(host,d.wasmBytes,d.assets);
 return (view,edits)=>call({action:'rebuild_workspace',context:{expectedSource:bundle.manifest.sourceBlake3,view,...(edits?{edits}:{})}});
}
const body=reply=>{assert.ok(!reply.isError,reply.structuredContent?.code);return reply.structuredContent};
const review=(bundle,edits)=>({...verifyFormDistribution(seed,factor,edits,{bundle:sha(JSON.stringify(bundle)),kernel:bundle.manifest.sha256}),bytes:Buffer.byteLength(JSON.stringify(bundle))});
const asset=(b,name)=>JSON.parse(b.assets['/artifacts/'+name+'.json'].bodyText);
const records=[verifyFormDistribution(seed,factor,[],{bundle:installation,kernel},read('standards-records'))];
console.log('Independent installation matched.');
const start=await editor(base);
for(const bad of [{...register,value:'size'},{...register,control:'unlisted'},{...register,value:'constructor'},
 {...register,value:'Wrong Name'},{...register,token:'$sum'}])assert.equal((await start('edit',[bad])).isError,true,JSON.stringify(bad));
const result=body(await start('bundle',[register])),first=result.bundle;
assert.equal(result.releaseReady,false);
assert.deepEqual(asset(first,'prism-workspace-source').graph.authoring.composition.operators.Plus,
 {label:'Plus',inputs:['integer','integer'],type:'integer',primitive:'add'});
records.push(review(first,[register]));
console.log('Independent first revision matched.');
const child=await editor(first);
assert.equal((await child('edit',[register])).isError,true);
assert.equal((await child('edit',[{...calculation,value:{...calculation.value,inputs:['file.path','number.one']}}])).isError,true);
const second=body(await child('bundle',[calculation])).bundle;
assert.ok(Buffer.byteLength(JSON.stringify(second))<8388608,'generated revision exceeds distribution limit');
records.push(review(second,[register,calculation]));
const cold=body(await (await editor(second))('bundle')).bundle;
assert.equal(sha(JSON.stringify(cold)),records.at(-1).bundle);
async function execute(bundle,service,cases){
 const lib=asset(bundle,'prism-runtime-library').kernel;
 const index=lib.functions.findIndex(f=>f.service===service);assert.ok(index>=0);
 const wasm=Buffer.from(bundle.wasmBase64,'base64');
 const tool=(mode,data)=>execFileSync('wasm-tools',[mode,'-'],{input:data,maxBuffer:24<<20});
 const wat=tool('print',wasm).toString();
 const bytes=tool('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "evaluate" (func '+(index+lib.imports.length)+')))');
 for(const portable of [false,true]){
   const env=host.createHostEnv(),module=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
   const instance=await host.instantiateKernel(module,env.imports);env.attach(instance);
   for(const [args,expected] of cases){
     assert.deepEqual(env.get(instance.exports.evaluate(...args.map(env.alloc))),expected);
   }
 }
}
await execute(second,'compiler.receipt.Next',[[[{chunkCount:7}],8]]);
const join={...register,control:'concatenate',value:'Join'};
const label={...calculation,value:{...calculation.value,name:'Label',operator:'Join',inputs:['file.path','file.media']}};
const text=body(await start('bundle',[join,label])).bundle;
records.push(review(text,[join,label]));
await execute(text,'compiler.receipt.Label',[[[{path:'résumé',contentType:'/text'}],'résumé/text']]);
async function checkPreview(bundle,name,operator,inputs,cases){
 const condition={op:'defineProjection',control:'compose',value:{name,operator,inputs,mode:'require'}};
 const model=body(await (await editor(bundle))('model',[condition]));
 const fields=model.graph.authoring.composition.fields,program=model.runtime.services['compiler.receiptValues'].output;
 assert.equal(program[name].mode,'require');
 await execute(bundle,'compiler.previewReceipt',cases.map(([entry,ok])=>[[program,fields,{scope:'receipt',...entry}],ok]));
}
await checkPreview(second,'Bound','minimum',['number.eight','Next'],[[{chunkCount:7},true],[{chunkCount:8},false]]);
await checkPreview(text,'Matches','same',['Label','file.path'],[
 [{path:'résumé',contentType:''},true],[{path:'résumé',contentType:'/text'},false]]);
writeFileSync('build/operator-authoring-review.json',JSON.stringify({records,cold:true,engines:['native','portable'],
 previewCasesPerEngine:4,rejected:7,numericResult:8,textResult:'résumé/text',releaseReady:false},null,2)+'\n');
