// Project an editable signing limit while pinning the operation and ledger destination.
import {parse} from 'acorn';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
const pack=x=>Buffer.from(JSON.stringify(x));
const hash=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/compact-integration.json');
assert.equal(hash(raw),'49033c87e5c087697456f1127e7c4552bd1c6cab0151caa02c515b2dad27c470');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
import {canonical} from '../verifier/canonical.mjs';
const ui=source.models['/artifacts/console-ui-model.json'];
const policy=JSON.parse(readFileSync('models/draft-signing.json'));
source.runtime.draftSigning=policy;
const pieces=lib.drivers.edgeHost;
const start=pieces[2].indexOf('async function signDraftContent(');
assert.ok(start>0&&pieces[2].endsWith('const INTEROP='));
const helper=pieces[2].slice(start,-'const INTEROP='.length)
 .replace('signDraftContent(effect,complete)','signFrame(effect,complete,policy)')
 .replace("effect?.op!=='draft_anchor'","effect?.op!==policy.operation")
 .replace('framed.length>98304','framed.length>policy.maxBytes')
 .replace("post?.op!=='fetch'||post.url!=='https://rekor.sigstore.dev/api/v1/log/entries'||post.method!=='POST'",
   'post?.op!==policy.destination.op||post.url!==policy.destination.url||post.method!==policy.destination.method');
assert.ok(!helper.includes('rekor')&&!helper.includes('draft_anchor'));
pieces[2]=pieces[2].slice(0,start)+'@prism:draftSigning@'+helper+'const INTEROP=';
function change(name,apply){
 const service=source.runtime.services[name];
 const fn=lib.kernel.functions.find(f=>f.service===name);
 const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
 assert.deepEqual(fn.layouts,[layout()]);
 apply(service.output);
 fn.layouts=[layout()];
}
const input=$input=>({$input});
const rule={$get:[input('runtime'),'draftSigning']};
const limit=key=>({$all:[{$equal:[{$type:key},'integer']},{$equal:[key,{$integer:key}]},{$atLeast:[key,65536]},{$atLeast:[98304,key]}]});
change('compiler.edgeHost',output=>{
 output.bindings.push(['signing',rule],['cap',{$get:[input('signing'),'maxBytes']}]);
 const cap=input('cap');
 const exact={...policy,maxBytes:cap};
 output.checks.push({unless:{$all:[limit(cap),{$equal:[{$canonical:input('signing')},{$canonical:exact}]}]},error:'INVALID_DRAFT_SIGNING_POLICY'});
 const parts=output.value[4].$branch[1].$join;
 output.bindings.push(['afterIssuer',parts.pop()]);
 const suffix=input('afterIssuer');
 parts.push({$split:[suffix,'@prism:draftSigning@',0]},
   'async function signDraftContent(effect,complete){return signFrame(effect,complete,',{$json:input('signing')},')}',
   {$split:[suffix,'@prism:draftSigning@',1]});
});
const op='setDraftFrameLimit',label='Maximum signed draft frame (65536–98304 bytes)',item=source.graph.contextSchema.properties.edits.items;
source.graph.authoring.fields[op]={label,type:'integer',edit:{op}};
item.properties.op.enum.push(op);
item.allOf.find(x=>x.if?.properties?.op?.const==='defineContract').then.properties.value.items.enum.push(op);
let inserted=0;
function visit(nodes){
 if(!Array.isArray(nodes))return;
 const at=nodes.findIndex(n=>n?.element==='option'&&n.attributes?.value==='setSurfaceFormat');
 if(at>=0){nodes.splice(at+1,0,{element:'option',attributes:{value:op},children:[label]});inserted++}
 for(const n of nodes)visit(n?.children);
}
visit(ui.document);
assert.equal(inserted,1);
change('compiler.editDecision',plan=>{
 const match={$equal:[input('input.op'),op]};
 const allowed=plan.bindings.find(([key])=>key==='allowed')[1].$get[0].$data;
 allowed[op]=[];
 plan.checks.find(c=>c.error==='UNSUPPORTED_EDIT').unless.$all.push({$any:[{$not:match},limit(input('input.value'))]});
 // Factor the existing repeated checks to keep the edit projection under its node limit.
 const unsigned=plan.checks.find(c=>c.error==='INVALID_PART_SIZE').unless.$any[1].$all[0];
 const reader={$equal:[input('input.op'),'setReaderLimit']};
 for(const [name,expression] of [['isReaderEdit',reader],['isUnsigned',unsigned]]){
   for(const field of ['checks','value']){
     plan[field]=JSON.parse(JSON.stringify(plan[field]).replaceAll(JSON.stringify(expression),JSON.stringify(input(name))));
   }
   plan.bindings.push([name,expression]);
 }
 const textChecks=plan.checks.filter(c=>["MISSING_TEXT","INVALID_EDIT_TEXT"].includes(c.error));
 const nonText=textChecks[0].unless.$any[0].$not.$not;
 nonText.$any.push(match);
 plan.bindings.push(["nonTextEdit",nonText]);
 for(const c of textChecks)c.unless.$any[0]=input("nonTextEdit");
 const decision=plan.value.$branch;
 decision[0].$any.push(match);
 decision[1]={$branch:[match,{target:{$get:[input('root'),'runtime','draftSigning']},key:'maxBytes',value:input('input.value')},decision[1]]};
});
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const call=await boot(host,wasmBytes,assets);
// The old compiler only emits the new kernel. Never serve its intermediate
// edge module. Reproject the same source with the new compiler.
const request={action:'rebuild_workspace',context:{view:'bundle'}};
const first=await call(request);
assert.ok(!first.isError,first.structuredContent.code);
const wasm=first.structuredContent.bundle.wasmBase64;
const compile=await boot(host,Buffer.from(wasm,'base64'),assets);
const r=await compile(request);
assert.ok(!r.isError,r.structuredContent.code);
assert.equal(r.structuredContent.releaseReady,false);
assert.ok(wasm===r.structuredContent.bundle.wasmBase64);
parse(r.structuredContent.bundle.assets['/artifacts/edge-translator-shim.js'].bodyText,{ecmaVersion:'latest',sourceType:'module'});
const child=pack(r.structuredContent.bundle);
assert.ok(child.length<8388608);
writeFileSync('build/draft-signing.json',child);
console.log(hash(child),child.length);
