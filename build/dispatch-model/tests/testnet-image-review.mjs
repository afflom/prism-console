// Rebuild edited releases of the isolated Testnet image with the independent
// assembler. The image comes from bootstrap/testnet-ledger.mjs on the publisher
// branch. No network or accounts are used.
// node --max-old-space-size=2400 tests/testnet-image-review.mjs IMAGE [CASE...]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {boot,loadHost} from './runtime.mjs';
import {testnetImage,replayPublisherTitle} from '../verifier/testnet-image.mjs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {edits as pages} from './page-authoring-inputs.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const [file,...chosen]=process.argv.slice(2);
assert.ok(file,'Pass the Testnet image');
const seed=readFileSync(file);
assert.equal(sha(seed),testnetImage,'This is not the reviewed Testnet image');
const base=JSON.parse(seed),model=name=>JSON.parse(readFileSync(new URL('../models/'+name+'.json',import.meta.url)));
const title=value=>({op:'setPublisherTitle',value});
const cases={
 unchanged:[],
 title:[title('Publisher "review" & overview ☁')],
 file:[{op:'setHandoffFile',control:'remove',value:'/brand-theme.css'}],
 pages,
 lineage:model('compiler-release-lineage'),
 combined:[...model('compiler-release-lineage'),title('Publisher service overview'),...pages]
};
const refuse=(bytes,operations,subject,pattern)=>assert.throws(()=>verifyFormDistribution(bytes,undefined,operations,subject),pattern);
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
async function build(edits){
 const run=await boot(host,decoded.wasmBytes,new Map(decoded.assets));
 return run({action:'rebuild_workspace',context:{view:'bundle',...(edits.length?{edits,expectedSource:base.manifest.sourceBlake3}:{})}});
}
const report={};
for(const [name,edits] of Object.entries(cases)){
 if(chosen.length&&!chosen.includes(name))continue;
 const reply=await build(edits);
 assert.ok(!reply.isError,name+' '+JSON.stringify(reply.structuredContent).slice(0,300));
 const raw=JSON.stringify(reply.structuredContent.bundle),subject={bundle:sha(raw),kernel:reply.structuredContent.bundle.manifest.sha256};
 if(!edits.length)assert.equal(subject.bundle,testnetImage);
 const {assets,functions}=verifyFormDistribution(seed,undefined,edits,subject);
 report[name]={...subject,assets,functions};
 if(name==='title'){
   assert.equal(subject.kernel,base.manifest.sha256);
   refuse(seed,[title('Another title')],subject,/Independent distribution differs/);
   refuse(seed,[],subject,/Independent distribution differs/);
   refuse(seed,edits,{...subject,bundle:testnetImage},/Independent distribution differs/);
 }
}
if(!chosen.length||chosen.includes('refusals')){
 const subject={bundle:testnetImage,kernel:base.manifest.sha256};
 const changed=Buffer.from(seed);changed[changed.length-2]^=1;
 // An unlisted installation is refused before any of its content is read.
 for(const bytes of [changed,Buffer.from('{}'),Buffer.concat([seed,Buffer.from('\n')])])
   refuse(bytes,[],{...subject,bundle:sha(bytes)},/installation===seedPin/);
 refuse(seed,[{op:'setTitle',value:'Unreviewed'}],subject,/strictly equal/);
 for(const value of ['','<b>','line\nbreak','\x7f','x'.repeat(65),'é'.repeat(33),7,undefined]){
   assert.throws(()=>replayPublisherTitle(structuredClone(JSON.parse(base.assets['/artifacts/prism-workspace-source.json'].bodyText)),title(value)));
   const reply=await build([title(value)]);assert.equal(reply.isError,true,'kernel accepted '+value);
 }
 const page=base.assets['/artifacts/prism-workspace-source.json'].bodyText;
 assert.throws(()=>replayPublisherTitle(JSON.parse(page),{...title('Prism'),control:'extra'}));
 report.refusals=true;
}
console.log(JSON.stringify({image:testnetImage,...report},null,1));
