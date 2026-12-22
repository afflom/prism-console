// Exercise the same installed compiler with interleaved rule destinations.
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,fixtureDirectory} from './runtime.mjs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const generate=process.argv[2]==='generate';
const bytes=readFileSync(generate?'build/interface-seed.json':0);
const b=JSON.parse(bytes),expectedSource=b.manifest.sourceBlake3;
const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText);
const d=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
if(generate){
 assert.equal(process.permission.has('fs.read','verifier'),false);
 assert.equal(process.permission.has('child'),false);
 const call=await boot(host,d.wasmBytes,d.assets);
 const def=(scope,name,operator,inputs,mode='require')=>({op:'defineProjection',control:'compose',value:{name,operator,inputs,mode,scope}});
 const edits=[
  def('handoff','SummarySize','size',['handoff.summary'],'derive'),
  def('draft','SingleEdit','minimum',['number.one','draft.edits']),
  def('receipt','SmallFile','minimum',['number.sixteen','file.parts']),
  def('handoff','Explain','minimum',['SummarySize','number.eight'])
 ];
 const r=await call({action:'rebuild_workspace',context:{view:'bundle',expectedSource,edits}});
 assert.ok(!r.isError,r.structuredContent.code);
 assert.equal(r.structuredContent.releaseReady,false);
 process.stdout.write(JSON.stringify(r.structuredContent.bundle));
}else{
 assert.equal(process.argv[2],'exercise');
 const review=JSON.parse(readFileSync('build/interface-mixed-review.json'));
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),review.bundle);
 const {capturedPosts}=await import('./fixtures.mjs');
 const {operations}=await import('./replay-inputs.mjs');
 const sub='uor://afflom';
 const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519'),raw=publicKey.export({format:'jwk'}).x;
 const stamp='uor1.'+Buffer.from(JSON.stringify({sub,publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const authorization='Bearer '+stamp+'.'+crypto.sign(null,Buffer.from(stamp),privateKey).toString('base64url');
 const start=()=>boot(host,d.wasmBytes,d.assets,false,fixtureDirectory({subject:sub,publicKey:{raw},role:'maintainer'}));
 const headers={authorization,'x-uor-draft-key':crypto.randomBytes(32).toString('base64url')};
 const call=await start(),request=(args,run=call)=>run(args,'prism_workspace_draft','tools/call',headers);
 function ok(r){assert.ok(!r.isError,r.structuredContent.code);return r.structuredContent}
 function deny(r,code){
  assert.ok(r.isError);assert.equal(r.structuredContent.code,code);
  for(const k of ['uploads','checkpoint','reference','contentBase64','finish'])assert.ok(!r.structuredContent[k],k);
  return code;
 }
 const report={...review,scope:'Offline, one installed graph, simulated directory and ledger'};
 const edits=[{op:'setTitle',value:'Model trial'}];
 const save={action:'save_revision',expectedSource,edits};
 const saved=ok(await request(save));
 assert.ok(saved.sealed&&saved.reference);assert.equal(capturedPosts.length,1);
 const opened=ok(await request({action:'open_revision',expectedSource,reference:saved.reference},await start()));
 assert.deepEqual(opened.checkpoint.operations,edits);
 report.draft=deny(await request({...save,edits:[...edits,{op:'setClientName',value:'Trial client'}]}),'PRIVATE_DRAFT_RULE_FAILED');
 assert.equal(capturedPosts.length,1);
 console.log('Draft reopened after one edit and denied two without writing');
 for(const chunkCount of [16,17]){
  const part={action:'put_artifact',draftId:'release-'+'b'.repeat(64),path:'/manager-app.js',chunkIndex:0,chunkCount,contentType:'text/javascript',contentBase64:'YQ==',visibility:'private'};
  const stored=ok(await request(part));
  const resume={...part,recordUuid:stored.rekorUuid,action:'resume_artifact'};
  const fetchFixture=globalThis.fetch;
  let reads=0;
  globalThis.fetch=async(url,init)=>{if(String(url).endsWith('/log/entries/retrieve'))reads++;return fetchFixture(url,init)};
  const r=await request(resume);
  globalThis.fetch=fetchFixture;
  if(chunkCount===16)assert.equal(ok(r).contentBase64,'YQ==');
  else report.receipt=deny(r,'PRIVATE_RECEIPT_RULE_FAILED');
  assert.equal(reads,Number(chunkCount===16));
 }
 console.log('Receipt accepted 16 parts and denied 17 before reading');
 const handoff=summary=>call({action:'rebuild_workspace',context:{view:'handoff',expectedSource,edits,summary,operations,includeUploads:true}});
 report.handoff=deny(await handoff('1234567'),'PRIVATE_MANIFEST_RULE_FAILED');
 const plan=ok(await handoff('12345678'));
 assert.equal(plan.releaseReady,false);assert.ok(plan.uploads.length>0);
 report.parts=plan.uploads.length;
 assert.equal(capturedPosts.length,3);
 writeFileSync('build/interface-mixed.json',JSON.stringify(report,null,2)+'\n');
 console.log('Handoff refused seven characters and accepted eight',report.parts,'parts');
}
