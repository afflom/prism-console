// The assembler and candidate enter Chromium only through authenticated reads.
// Serve reviewer JavaScript separately from the isolated Prism kernel.
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {runPackagedReview} from './packaged-review-process.mjs';
import {chromium} from 'playwright';
import {reviewSession} from './review-session.mjs';
import {capturedPosts} from './fixtures.mjs';
import {storeWorkspaceAssembler} from '../verifier/install-assembler.mjs';
import {assemblerSha256} from '../verifier/portable-assembler.mjs';
import edits from '../models/witness-catalog-authority.json' with {type:'json'};

const load=name=>JSON.parse(readFileSync('build/'+name+'.json'));
const installed=load('onboarding-receipts-seed'),review=load('witness-catalog-revision');
const expectedSource=installed.manifest.sourceBlake3,service=reviewSession(installed);
const stored=await service.session(storeWorkspaceAssembler);
console.log('Stored frozen assembler in private parts',stored.parts);
const saved=await service.session(async(draft,compile)=>{
 const response=await compile({action:'rebuild_workspace',context:{view:'edit',expectedSource,edits}});
 return draft({action:'save_revision',expectedSource,edits,expectedCheckpoint:response.checkpointBlake3});
});
assert.equal(saved.sealed,true);
const connection=await service.connect(),before=capturedPosts.length,calls=[];
if(process.argv.includes('--package')){
 const temporary=mkdtempSync(join(tmpdir(),'prism-frozen-review-'));
 try{
   const pkg=join(temporary,'package'),cwd=join(temporary,'reader');
   mkdirSync(pkg);mkdirSync(cwd);
   execFileSync('tar',['-xzf',resolve('build/remote-assembler-reviewer.tar.gz'),'-C',pkg]);
   assert.equal(existsSync(join(pkg,'verifier/toolchain/wasm-tools.wasm.gz')),false);
   symlinkSync(resolve('node_modules'),join(pkg,'node_modules'),'dir');
   const result=await runPackagedReview(pkg,cwd,{...connection,executablePath:cwd},
     [review.installation,saved.reference,'--assembler',stored.reference],(tool,args)=>{
       assert.ok((tool==='prism_compile'&&args.action==='rebuild_workspace')||
         (tool==='prism_workspace_draft'&&['get_artifact','open_revision'].includes(args.action)));
     });
   const checked=result.review;
   assert.equal(checked.independentAssembler.sha256,assemblerSha256);
   assert.equal(checked.independentAssembler.reference,stored.reference);
   assert.deepEqual([checked.bundleSha256,checked.kernelSha256,checked.functions,checked.assets,checked.admission,checked.releaseReady],
     [review.bundleSha256,review.kernelSha256,review.functions,review.assets,review.admission,false]);
   assert.deepEqual(readdirSync(cwd),[]);assert.equal(before,capturedPosts.length);
   assert.equal(result.calls.filter(([,action])=>action==='get_artifact').length,stored.parts+1);
   writeFileSync('build/portable-assembler-package.json',JSON.stringify({scope:'Independent CLI, empty executable search path and isolated private Prism service',
     independentAssembler:checked.independentAssembler,packagedAssemblerBytes:0,workingDirectoryInputs:0,readOnlyMcpCalls:result.calls.length,
     bundleSha256:checked.bundleSha256,kernelSha256:checked.kernelSha256,functions:checked.functions,assets:checked.assets,
     admission:checked.admission,releaseReady:checked.releaseReady},null,2)+'\n');
   console.log('Independent package',checked.bundleSha256,checked.functions,checked.assets);
 }finally{rmSync(temporary,{force:true,recursive:true});}
}else{
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const scripts=new Set(['portable-assembler','portable-assembler-worker','workspace-assembler','private-part-read','workspace-component','canonical','component-wat',
   ...['wasi','fd','fs_mem','wasi_defs','debug'].map(n=>'toolchain/browser-wasi-shim/'+n)].map(n=>'/verifier/'+n+(n.startsWith('toolchain/')?'.js':'.mjs')));
 await page.context().route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url());
   assert.equal(url.origin,connection.url.origin);
   if(url.pathname==='/review')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Independent reviewer</title>'});
   if(scripts.has(url.pathname))return route.fulfill({contentType:'text/javascript',body:readFileSync('.'+url.pathname)});
   assert.equal(url.pathname,'/mcp');assert.equal(request.method(),'POST');
   const body=request.postDataJSON(),{name,arguments:args}=body.params;
   assert.ok((name==='prism_workspace_draft'&&['get_artifact','open_revision'].includes(args.action))||
     (name==='prism_compile'&&args.action==='rebuild_workspace'&&['bundle','component'].includes(args.context.view)));
   calls.push(args.context?.view??args.action);
   const response=await connection.transport(connection.url,{method:'POST',headers:{'content-type':'application/json',
     accept:'application/json, text/event-stream',authorization:'Bearer '+connection.token,'x-uor-draft-key':connection.draftKey},body:request.postData()});
   await route.fulfill({status:response.status,contentType:'application/json',body:await response.text()});
 });
 await page.goto(connection.url.origin+'/review');
 const result=await page.evaluate(async({archive,revision})=>{
   const {openWorkspaceAssembler}=await import('/verifier/workspace-assembler.mjs');
   const {reviewWorkspaceComponent}=await import('/verifier/workspace-component.mjs');
   const {loadFrozenAssembler}=await import('/verifier/portable-assembler.mjs');
   const call=name=>async args=>{
     const response=await fetch('/mcp',{method:'POST',headers:{'content-type':'application/json'},
       body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
     const body=await response.json();
     if(!response.ok||!body.result||body.result.isError)throw Error(body.result?.structuredContent?.code??'MCP read failed');
     return body.result.structuredContent;
   };
   const draft=call('prism_workspace_draft'),compile=call('prism_compile');
   const assembler=await openWorkspaceAssembler(draft,archive);
   const result=await reviewWorkspaceComponent(draft,compile,assembler,revision);
   const refused=[];
   async function refuses(name,operation,reason){
     try{await operation();}catch(error){if(reason.test(String(error))){refused.push(name);return;}throw error;}
     throw Error('Expected refusal for '+name);
   }
   await refuses('changed assembler',()=>loadFrozenAssembler(new Uint8Array([0])),/Unrecognized independent assembler/);
   await refuses('malformed WAT',()=>assembler.parse('(module'),/wasm-tools parse failed/);
   await refuses('different review pin',()=>reviewWorkspaceComponent(draft,compile,assembler,{...revision,bundleSha256:'0'.repeat(64)}),/differs from the independent review/);
   return {...result,refused};
 },{archive:stored.reference,revision:{reference:saved.reference,expectedSource,bundleSha256:review.bundleSha256}});
 assert.equal(before,capturedPosts.length);
 assert.equal(result.kernelSha256,review.kernelSha256);
 const observations=JSON.parse(readFileSync('build/workspace-probes/'+review.bundleSha256+'/reproduction-provenance.json'));
 assert.equal(result.componentSha256,observations.subject.find(s=>s.name==='machine.wasm').digest.sha256);
 assert.deepEqual(calls,[...Array(stored.parts+1).fill('get_artifact'),'open_revision','bundle','component','open_revision','bundle']);
 writeFileSync('build/portable-workspace-review.json',JSON.stringify({scope:'Chromium, separately supplied reviewer modules and an isolated private Prism service',
   assemblerSha256,assemblerReference:stored.reference,privateParts:stored.parts,readOnlyMcpCalls:calls.length,...result,releaseReady:false},null,2)+'\n');
 console.log('Independent browser component',result.componentSha256,result.componentBytes);
}finally{await browser.close();}
}
