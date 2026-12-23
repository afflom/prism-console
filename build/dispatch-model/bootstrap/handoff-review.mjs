// Move the release handoff decisions out of the browser controller. The model
// holds every comparison, limit, operation name and message. The remaining
// functions measure bytes, call Prism and apply those rules.
import {parse} from 'acorn';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {marker,tables} from '../verifier/handoff-review.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const pack=x=>Buffer.from(JSON.stringify(x)),hash=x=>createHash('sha256').update(x).digest('hex');
const input=$input=>({$input});
const op='setReviewPartLimit',label='Largest review part (1024–38500 bytes)';

// Decoded source and library in, edited in place. Compose it with the other
// #8 transforms before the compiler runs.
export function installHandoffReview(source,lib,host){
 assert.ok(!source.runtime.handoffReview);
 source.runtime.handoffReview=JSON.parse(local('models/handoff-review.json'));
 const parts=lib.drivers.controller,from='function requireMatch(ok,why)',to='async function runCrossOsUserInteropCheck(';
 const at=parts.findIndex(p=>typeof p==='string'&&p.includes(from)),text=parts[at],start=text.indexOf(from),end=text.indexOf(to);
 assert.ok(end>start&&text.split(from).length===2);
 const prior=text.slice(start,end),kept=Object.fromEntries(parse(prior,{ecmaVersion:'latest'}).body.map(n=>[n.id?.name,prior.slice(n.start,n.end)]));
 // The standards comparison and the part splitter already read projected
 // models, so they stay byte for byte.
 const code=local('src/handoff-review.js').replace(/@(\w+)@/g,(_,name)=>kept[name]),dense=code.replaceAll('\n','');
 const slot=dense.indexOf(marker);
 const tree=text=>JSON.stringify(parse(text.replace(marker,'0'),{ecmaVersion:'latest'}),(k,v)=>['start','end'].includes(k)?undefined:v);
 assert.equal(tree(dense),tree(code));
 parts.splice(at,1,text.slice(0,start)+dense.slice(0,slot),marker,dense.slice(slot+marker.length)+text.slice(end));
 const change=(name,apply)=>{
   const service=source.runtime.services[name],fn=lib.kernel.functions.find(f=>f.service===name);
   const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
   assert.deepEqual(fn.layouts,[layout()]);apply(service.output);fn.layouts=[layout()];
 };
 const item=source.graph.contextSchema.properties.edits.items;
 source.graph.authoring.fields[op]={label,type:'integer',edit:{op}};
 item.properties.op.enum.push(op);
 item.allOf.find(x=>x.if?.properties?.op?.const==='defineContract').then.properties.value.items.enum.push(op);
 let inserted=0;
 (function visit(nodes){
   if(!Array.isArray(nodes))return;
   const i=nodes.findIndex(n=>n?.element==='option'&&n.attributes?.value==='setDraftFrameLimit');
   if(i>=0){nodes.splice(i+1,0,{element:'option',attributes:{value:op},children:[label]});inserted++}
   for(const n of nodes)visit(n?.children);
 })(source.models['/artifacts/console-ui-model.json'].document);
 assert.equal(inserted,1);
 // The model reaches the controller through the compiler. The marker is
 // replaced by its JSON and by nothing else.
 const model={$get:[input('root'),'runtime','handoffReview']};let passed=0;
 change('compiler.assetDocuments',output=>(function visit(x){
   if(!x||typeof x!=='object')return;
   if(x.formSelection&&x.partitionPlan){x.handoffReview=model;passed++;return}
   Object.values(x).forEach(visit);
 })(output));
 assert.equal(passed,1);
 change('compiler.controller',output=>{
   // These relations were written out as one JavaScript expression per field.
   // Emit the rows themselves with one function that reads them. This makes
   // room for the review rules.
   const whole=output.value.$map.select.$branch[1].$join,ui=key=>({$json:{$get:[input('ui'),key]}});
   const table=(from,name,to,rows)=>{
     const at=whole.indexOf(from),end=whole.indexOf(to);assert.ok(at>0&&end>at);
     whole.splice(at,end-at,tables[name][0],rows,tables[name][1]);
   };
   const side=n=>['record','field'].map(key=>({$get:[{$item:[input('pair'),n]},key]})),[[a,b],[c,d]]=[0,1].map(side);
   const pairs=whole[whole.indexOf('function checkPrivateRelations(r){\n')+1].$reduce.from;
   table('function checkPrivateRelations(r){\n','relations','const workspaceGuards={',{$json:{$map:{from:pairs,as:'pair',where:true,select:{$join:[a,'.',b,' = ',c,'.',d]}}}});
   table('const workspaceGuards={','guards','const reviewProtocol=',ui('browserGuards'));
   table(whole.find(p=>typeof p==='string'&&p.startsWith('const releaseChecks={')),'checks','const testnetReview=',ui('replayChecks'));
   let branch=output.value.$map.select.$branch;
   while(branch[0].$equal?.[1]!=='@prism:surfaceBindings@')branch=(branch[0].$equal?.[0]?.$type?branch[1]:branch[2]).$branch;
   branch[2]={$branch:[{$equal:[input('piece'),marker]},{$json:{$get:[input('ui'),'handoffReview']}},branch[2]]};
 });
 change('compiler.editDecision',plan=>{
   const match={$equal:[input('input.op'),op]},value=input('input.value');
   plan.bindings.find(([key])=>key==='allowed')[1].$get[0].$data[op]=[];
   plan.checks.find(c=>c.error==='UNSUPPORTED_EDIT').unless.$all.push({$any:[{$not:match},{$all:[input('isUnsigned'),{$atLeast:[value,1024]},{$atLeast:[38500,value]}]}]});
   plan.bindings.find(([key])=>key==='nonTextEdit')[1].$any.push(match);
   const decision=plan.value.$branch;
   decision[0].$any.push(match);
   decision[1]={$branch:[match,{target:{$get:[input('root'),'runtime','handoffReview','limits']},key:'partBytes',value},decision[1]]};
 });
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const raw=readFileSync('build/draft-signing.json');
 assert.equal(hash(raw),'663412174e1e19c1db38825b7628ac9345ee9972c15fc28dc45998503ea5db73');
 const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
 const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
 installHandoffReview(source,lib,host);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});assets.set(library,{body:pack(lib)});
 // The installed compiler emits the new kernel. The new kernel then projects
 // its own distribution, so the intermediate one is never served.
 const build=async kernel=>{
   const r=await (await boot(host,kernel,assets))({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.ok(!r.isError,r.structuredContent.code);assert.equal(r.structuredContent.releaseReady,false);return r.structuredContent.bundle;
 };
 const first=await build(wasmBytes),bundle=await build(Buffer.from(first.wasmBase64,'base64'));
 assert.ok(first.wasmBase64===bundle.wasmBase64);
 parse(bundle.assets['/manager-app.js'].bodyText,{ecmaVersion:'latest',sourceType:'module'});
 const child=pack(bundle);assert.ok(child.length<8388608);
 writeFileSync('build/handoff-review.json',child);
 console.log(hash(child),child.length,child.length-raw.length);
}
