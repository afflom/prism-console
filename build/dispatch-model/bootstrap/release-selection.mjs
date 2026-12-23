// Move the edge release rules into the source model: which ledger records
// count, who may sign a release, which version an operator may publish, where
// to look next and how long to keep an answer. Signature, digest and decoding
// functions change only in the names of their locals.
import {parse} from 'acorn';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {field} from '../verifier/release-selection.mjs';
import {compactBrowser} from './compact-browser.mjs';
import {addLimit,changer} from './handoff-review.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const pack=x=>Buffer.from(JSON.stringify(x)),hash=x=>createHash('sha256').update(x).digest('hex');
const input=$input=>({$input});
const tree=text=>JSON.stringify(parse(text,{ecmaVersion:'latest'}),(k,v)=>['start','end'].includes(k)?undefined:v);

// Decoded source and library in, edited in place. Compose it with the other
// #8 transforms before the compiler runs.
export function installReleaseSelection(source,lib,host){
 assert.ok(!source.runtime.releaseSelection);
 const model=JSON.parse(local('models/release-selection.json')),parts=lib.drivers.edgeHost;
 source.runtime.releaseSelection=model;
 // Remove each replaced constant only after its value matches the model.
 let head=parts[0];
 const constants={KERNEL_PREDICATE:model.records.release,KERNEL_HEAD_PREDICATE:model.records.head,CHUNK_PREDICATE:model.records.chunk,
   KERNEL_LEDGER_SUFFIX:model.tags.release,KERNEL_HEAD_LEDGER_SUFFIX:model.tags.head,KERNEL_BLOB_LEDGER_PREFIX:model.tags.package,
   DELEGATION_LEDGER_SUFFIX:model.tags.delegation,REKOR:model.ledger.origin,REKOR_BATCH_SIZE:model.ledger.batch,
   REKOR_RETRIEVE_TIMEOUT_MS:model.ledger.timeoutMs,KERNEL_TTL_MS:model.refreshSeconds*1000};
 for(const [name,value] of Object.entries(constants)){
   const line='const '+name+'='+JSON.stringify(value)+';';
   assert.equal(head.split(line).length,2,name);head=head.replace(line,'');
 }
 const section=(from,to,path)=>{
   const start=head.indexOf(from),end=head.indexOf(to);assert.ok(end>start&&start>0&&head.split(from).length===2);
   const prior=head.slice(start,end),kept=Object.fromEntries(parse(prior,{ecmaVersion:'latest'}).body.map(n=>[n.id?.name,prior.slice(n.start,n.end)]));
   const code=local(path).replace(/@(\w+)@/g,(_,name)=>kept[name].replace('!==KERNEL_PREDICATE)','!==releaseModel.records.release)')),dense=code.replaceAll('\n','');
   assert.equal(tree(dense),tree(code));head=head.slice(0,start)+dense+head.slice(end);
 };
 section('async function rekorPostJson(','function parseSemver(','src/release-ledger.js');
 section('function parseSemver(','function createHostEnv(','src/release-selection.js');
 // Give these functions their short local names now. The final pass then has
 // nothing left to rename in them, and their reviewed digests hold. The
 // shared pass restores the text it started from and compares it.
 const start=head.indexOf('async function rekorPostJson('),end=head.indexOf('function createHostEnv('),group=head.slice(start,end);
 parts[0]=head.slice(0,start)+compactBrowser(group,{0:group},[],[0]).compact+head.slice(end);
 for(const [name,text,count] of [['KERNEL_LEDGER_SUFFIX','releaseModel.tags.release',3],['JSON.stringify(REKOR)','JSON.stringify(releaseModel.ledger.origin)',1]]){
   assert.equal(parts[3].split(name).length-1,count,name);parts[3]=parts[3].replaceAll(name,text);
 }
 const change=changer(source,lib,host);
 addLimit(source,change,{op:'setReleaseRefresh',label:'Keep a verified release for (60–300 seconds)',min:60,max:300,model:'releaseSelection',key:'refreshSeconds',after:'setDraftFrameLimit'});
 // The compiler refuses any other rule set before it emits the translator.
 change('compiler.edgeHost',output=>{
   const rule=input('releaseRules'),seconds={$get:[rule,'refreshSeconds']};
   output.bindings.push(['releaseRules',{$get:[input('runtime'),'releaseSelection']}]);
   output.checks.push({unless:{$all:[{$equal:[{$type:seconds},'integer']},{$equal:[seconds,{$integer:seconds}]},{$atLeast:[seconds,60]},{$atLeast:[300,seconds]},
     {$equal:[{$blake3:{$canonical:{$with:[rule,{refreshSeconds:300}]}}},host.blake3Hex(Buffer.from(canonical(model)))]}]},error:'INVALID_RELEASE_SELECTION'});
   const joined=output.value.at(-1).$join;
   assert.deepEqual(joined.at(-1),{$at:[input('pieces'),3]});
   joined.splice(-1,0,';const releaseModel=',field);
 });
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const raw=readFileSync('build/handoff-review.json');
 assert.equal(hash(raw),'8b7d41de9787745ac0f8750626b16d65a59fad788c3e806ca27d0b0a3340510b');
 const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
 const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
 installReleaseSelection(source,lib,host);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});assets.set(library,{body:pack(lib)});
 const build=async kernel=>{
   const r=await (await boot(host,kernel,assets))({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.ok(!r.isError,r.structuredContent.code);assert.equal(r.structuredContent.releaseReady,false);return r.structuredContent.bundle;
 };
 const first=await build(wasmBytes),bundle=await build(Buffer.from(first.wasmBase64,'base64'));
 assert.ok(first.wasmBase64===bundle.wasmBase64);
 parse(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText,{ecmaVersion:'latest',sourceType:'module'});
 const child=pack(bundle);assert.ok(child.length<8388608);
 writeFileSync('build/release-selection.json',child);
 console.log(hash(child),child.length,child.length-raw.length);
}
