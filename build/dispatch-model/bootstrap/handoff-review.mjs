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
const first='setReviewPartLimit',op=first,label='Largest review part (1024–38500 bytes)';

// Change a service and repin its layout.
export const changer=(source,lib,host)=>(name,apply)=>{
 const service=source.runtime.services[name],fn=lib.kernel.functions.find(f=>f.service===name);
 const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
 assert.deepEqual(fn.layouts,[layout()]);apply(service.output);fn.layouts=[layout()];
};
// Offer one bounded whole number in the graphical editor and in Prism edits.
export function addLimit(source,change,{op,label,min,max,model,path=[],key,after}){
 const item=source.graph.contextSchema.properties.edits.items;
 source.graph.authoring.fields[op]={label,type:'integer',edit:{op}};
 item.properties.op.enum.push(op);
 item.allOf.find(x=>x.if?.properties?.op?.const==='defineContract').then.properties.value.items.enum.push(op);
 let inserted=0;
 (function visit(nodes){
   if(!Array.isArray(nodes))return;
   const i=nodes.findIndex(n=>n?.element==='option'&&n.attributes?.value===after);
   if(i>=0){nodes.splice(i+1,0,{element:'option',attributes:{value:op},children:[label]});inserted++}
   for(const n of nodes)visit(n?.children);
 })(source.models['/artifacts/console-ui-model.json'].document);
 assert.equal(inserted,1);
 change('compiler.editDecision',plan=>{
   const match={$equal:[input('input.op'),op]},value=input('input.value');
   plan.bindings.find(([key])=>key==='allowed')[1].$get[0].$data[op]=[];
   const rows=plan.checks.find(c=>c.error==='UNSUPPORTED_EDIT').unless.$all,last=rows.at(-1).$any;
   if(rows.some(r=>r.$let?.[0][0]==='limitRange'))return tableLimit(plan,rows,op,[min,max,[model,...path],key]);
   if(last?.[0].$not?.$equal?.[1]===first){
     // One test reads every range, including the signing limit's. With one
     // test per limit the checks would pass the compiler's size limit.
     const range=input('limitRange'),bounds=tests=>[tests.at(-2).$atLeast[1],tests.at(-1).$atLeast[0]];
     const signing=rows.findIndex(r=>r.$any?.[0].$not?.$equal?.[1]==='setDraftFrameLimit');assert.ok(signing>0);
     const data={[first]:bounds(last[1].$all),setDraftFrameLimit:bounds(rows[signing].$any[1].$all),[op]:[min,max]};
     rows.pop();rows.splice(signing,1,{$let:[['limitRange',{$get:[{$data:data},input('input.op')]}],{$any:[{$not:{$present:range}},{$all:[input('isUnsigned'),{$atLeast:[value,{$item:[range,0]}]},{$atLeast:[{$item:[range,1]},value]}]}]}]});
   }else rows.push({$any:[{$not:match},{$all:[input('isUnsigned'),{$atLeast:[value,min]},{$atLeast:[max,value]}]}]});
   plan.bindings.find(([key])=>key==='nonTextEdit')[1].$any.push(match);
   const decision=plan.value.$branch;
   decision[0].$any.push(match);
   const target={target:{$get:[input('root'),'runtime',model,...path]},key,value},[prior,outcome]=decision[1].$branch;
   // Join a limit added earlier, so the plan does not get one level deeper
   // with every limit.
   decision[1]=prior.$equal?.[1]===first?{$branch:[{$any:[match,prior]},{$branch:[match,target,outcome]},decision[1].$branch[2]]}:
     {$branch:[match,target,decision[1]]};
 });
}

// From the fourth limit on, one table names each limit's range, place and key.
// The compiler limits the size of the edit plan, and a row adds nothing to it.
function tableLimit(plan,rows,op,row){
 const shared=rows.find(r=>r.$let?.[0][0]==='limitRange').$let[0][1].$get[0].$data;
 const named=name=>({$equal:[input('input.op'),name]}),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const row_={$get:[{$data:shared},input('input.op')]},decision=plan.value.$branch;
 if(!Object.values(shared).some(r=>r.length===4)){
   const ops=Object.keys(shared);
   // Read each limit's place out of the branches, then drop those branches.
   const rest=(function read(node){
     const [test,yes,no]=node.$branch,name=test.$equal?.[1];
     if(test.$any){read(yes);return read(no)}
     if(!ops.includes(name))return node;
     const place=(name,{target,key,value})=>{assert.deepEqual([target.$get.slice(0,2),value],[[input('root'),'runtime'],input('input.value')]);shared[name].push(target.$get.slice(2),key)};
     place(name,yes);
     if(no.$branch)return read(no);
     // The last of two joined limits has no test of its own.
     place(ops.find(name=>shared[name].length===2&&no.target.$get.includes({setReviewPartLimit:'handoffReview'}[name])),no);
   })(decision[1]);
   assert.ok(rest&&ops.every(name=>shared[name].length===4));
   for(const list of [decision[0].$any,plan.bindings.find(([key])=>key==='nonTextEdit')[1].$any]){
     const kept=list.filter(x=>!ops.some(name=>same(x,named(name))));assert.equal(kept.length,list.length-ops.length);
     list.splice(0,list.length,...kept,{$present:row_});
   }
   const limit=input('limitRow');
   decision[1]={$let:[['limitRow',row_],{$branch:[{$present:limit},{target:{$reduce:{from:{$item:[limit,2]},as:'step',where:true,initial:{$get:[input('root'),'runtime']},select:{$get:[input('step.current'),input('step')]}}},key:{$item:[limit,3]},value:input('input.value')},rest]}]};
 }
 // Every copy of the table gets the new row.
 let copies=0;
 (function visit(x){
   if(!x||typeof x!=='object')return;
   if(x.$data?.setDraftFrameLimit?.length===4){x.$data={...shared,[op]:row};copies++;return}
   Object.values(x).forEach(visit);
 })(plan);
 assert.equal(copies,4);
}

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
 const change=changer(source,lib,host);
 addLimit(source,change,{op,label,min:1024,max:38500,model:'handoffReview',path:['limits'],key:'partBytes',after:'setDraftFrameLimit'});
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
